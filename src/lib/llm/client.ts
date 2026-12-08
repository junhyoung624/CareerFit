import "server-only";

import {
  ApiError,
  GoogleGenAI,
  type GenerateContentResponseUsageMetadata,
} from "@google/genai";
import { z } from "zod";

/**
 * Gemini 호출 공통 함수 (W3-1).
 *
 * 흐름: 요청 → 답(JSON 모양의 글자) → JSON.parse(파싱) → zod 검사
 *       → 파싱·검사 중 하나라도 실패하면 "무엇이 틀렸는지" 알려주고 1회 재시도 → 또 실패하면 LlmError
 *
 * - API 키는 서버 환경변수에서만 읽습니다 (server-only).
 * - 모델명은 GEMINI_MODEL 환경변수로 바꿀 수 있습니다 (코드 수정 없이 모델 교체).
 */

/** 한 번 호출을 기다리는 최대 시간. Vercel 함수 실행 시간 제한 안에 재시도까지 끝나도록. */
const DEFAULT_TIMEOUT_MS = 60_000;
/** 첫 시도 + 재시도 1회 (CLAUDE.md: 실패 시 1회 재시도) */
const MAX_ATTEMPTS = 2;
/** 서버 일시 오류(5xx) 뒤 재시도 전에 기다리는 시간 */
const RETRY_DELAY_MS = 3_000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type LlmErrorCode =
  | "config" // 환경변수 없음
  | "timeout" // 시간 초과
  | "api" // Gemini 쪽 오류 (요청 한도 초과, 서버 오류 등)
  | "invalid_output"; // 재시도까지 했는데 JSON 모양이 틀림

export class LlmError extends Error {
  constructor(
    message: string,
    readonly code: LlmErrorCode,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "LlmError";
  }
}

export type LlmUsage = {
  /** 보낸 글자(프롬프트)의 토큰 */
  promptTokens: number;
  /** 받은 답의 토큰 */
  outputTokens: number;
  /** 모델이 답하기 전에 "생각"하는 데 쓴 토큰 (답에는 안 보이지만 비용·시간에 포함) */
  thoughtsTokens: number;
  totalTokens: number;
};

export type LlmResult<T> = {
  data: T;
  model: string;
  /** 시도 횟수 (1 = 한 번에 성공, 2 = 재시도해서 성공) */
  attempts: number;
  /** 재시도한 이유 (한 번에 성공하면 빈 배열). 느리거나 이상할 때 원인 확인용 */
  retryReasons: string[];
  /** 재시도 포함 전체 걸린 시간 */
  durationMs: number;
  /** 재시도 포함 전체 토큰 */
  usage: LlmUsage;
};

let cachedClient: GoogleGenAI | null = null;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new LlmError("GEMINI_API_KEY가 설정되지 않았습니다.", "config");
  }
  cachedClient ??= new GoogleGenAI({ apiKey });
  return cachedClient;
}

function getModel() {
  const model = process.env.GEMINI_MODEL?.trim();
  if (!model) {
    throw new LlmError("GEMINI_MODEL이 설정되지 않았습니다.", "config");
  }
  return model;
}

function addUsage(
  total: LlmUsage,
  meta: GenerateContentResponseUsageMetadata | undefined,
) {
  total.promptTokens += meta?.promptTokenCount ?? 0;
  total.outputTokens += meta?.candidatesTokenCount ?? 0;
  total.thoughtsTokens += meta?.thoughtsTokenCount ?? 0;
  total.totalTokens += meta?.totalTokenCount ?? 0;
}

/** 다시 시도하면 나아질 수 있는 API 오류인지: 서버 쪽 일시 오류(5xx)만. 429(한도 초과)는 바로 재시도해도 소용없음 */
function isRetryableApiError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 500;
}

type CheckResult<T> = { ok: true; data: T } | { ok: false; problem: string };

/** ③ 파싱 → ④ zod 검사. 실패하면 재시도 때 모델에게 알려줄 문제 설명을 돌려줌 */
function parseAndValidate<S extends z.ZodType>(
  schema: S,
  text: string | undefined,
): CheckResult<z.output<S>> {
  if (!text) return { ok: false, problem: "응답이 비어 있습니다." };

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, problem: "응답이 올바른 JSON이 아닙니다." };
  }

  const result = schema.safeParse(json);
  if (!result.success) {
    return {
      ok: false,
      problem: `스키마와 맞지 않습니다.\n${z.prettifyError(result.error).slice(0, 1500)}`,
    };
  }
  return { ok: true, data: result.data };
}

export type GenerateJsonOptions<S extends z.ZodType> = {
  schema: S;
  /** 역할·규칙 (시스템 지시문) */
  systemInstruction: string;
  /** 이번 요청의 내용 (공고 본문 등) */
  prompt: string;
  timeoutMs?: number;
};

export async function generateJson<S extends z.ZodType>({
  schema,
  systemInstruction,
  prompt,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: GenerateJsonOptions<S>): Promise<LlmResult<z.output<S>>> {
  const ai = getClient();
  const model = getModel();
  // zod 스키마 → JSON Schema: Gemini가 이 모양대로만 답하도록 강제 (structured output)
  const responseJsonSchema = z.toJSONSchema(schema);

  const usage: LlmUsage = {
    promptTokens: 0,
    outputTokens: 0,
    thoughtsTokens: 0,
    totalTokens: 0,
  };
  const startedAt = performance.now();
  const retryReasons: string[] = [];
  /** 직전 응답의 내용 문제 (서버 오류로 응답 자체가 없었으면 빈 문자열) */
  let lastProblem = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // 답 모양이 틀려서 재시도할 때만 무엇이 틀렸는지 덧붙여 같은 실수를 줄임
    const contents = lastProblem
      ? `${prompt}\n\n[이전 응답의 문제]\n${lastProblem}\n스키마에 맞는 JSON만 다시 출력하세요.`
      : prompt;

    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    let text: string | undefined;

    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema,
          // temperature는 일부러 지정하지 않음 (Gemini 3 기본값 1.0).
          // Google이 Gemini 3 모델은 1.0 유지를 강하게 권장하고, 낮추면 반복(looping)·품질 저하가 생길 수 있다고 경고함.
          // 같은 입력에 같은 결과가 필요한 매칭은 "입력이 같으면 AI를 다시 부르지 않음"으로 해결 (analyses/actions.ts)
          // 경위: docs/llm-measurements.md "W3-3 보완"
          abortSignal: timeoutSignal,
        },
      });
      addUsage(usage, response.usageMetadata);
      text = response.text;
    } catch (error) {
      if (timeoutSignal.aborted) {
        // 시간 초과는 재시도하지 않음: 또 기다리면 전체 시간이 2배가 되어 함수 제한에 걸릴 수 있음
        throw new LlmError(
          `AI 응답이 ${timeoutMs / 1000}초 안에 오지 않았습니다.`,
          "timeout",
          { cause: error },
        );
      }
      if (attempt < MAX_ATTEMPTS && isRetryableApiError(error)) {
        // 503(요청 몰림)은 바로 다시 보내면 또 실패하기 쉬움 → 잠깐 쉬었다가 재시도
        retryReasons.push(
          `${attempt}회차: Gemini 서버 오류 (${error.status}) → ${RETRY_DELAY_MS / 1000}초 후 재시도`,
        );
        lastProblem = "";
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      const status = error instanceof ApiError ? ` (${error.status})` : "";
      throw new LlmError(`AI 호출에 실패했습니다${status}.`, "api", {
        cause: error,
      });
    }

    const checked = parseAndValidate(schema, text);
    if (checked.ok) {
      return {
        data: checked.data,
        model,
        attempts: attempt,
        retryReasons,
        durationMs: Math.round(performance.now() - startedAt),
        usage,
      };
    }
    lastProblem = checked.problem;
    if (attempt < MAX_ATTEMPTS) {
      retryReasons.push(
        `${attempt}회차: 응답 형식 오류 (${checked.problem.split("\n")[0]}) → 바로 재시도`,
      );
    }
  }

  throw new LlmError(
    `AI 응답 형식이 올바르지 않습니다. ${lastProblem}`,
    "invalid_output",
  );
}
