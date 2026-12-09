import { z } from "zod";
import { jobAnalysisSchema } from "@/lib/llm/schemas";
import { normalizeSpaces } from "@/lib/text";

/**
 * 공고 분석 결과 저장·확인 (W3-2).
 *
 * 공고 분석은 "이 공고가 무엇을 요구하는가"라서 공고마다 1개 → job_postings.summary(jsonb)에 저장합니다.
 * (analyses 테이블은 W3-3 매칭 결과(공고 × 내 경험)용)
 * 공고 본문을 고치면 이전 분석은 맞지 않으므로 summary를 비웁니다 (jobs/actions.ts updateJobPosting).
 *
 * DB를 쓰지 않는 순수 함수라 테스트하기 쉽고, 화면에서도 쓰므로 server-only가 아닙니다.
 */

/**
 * 공고 분석 방식(프롬프트) 버전. 공고 분석 프롬프트를 고치면 올립니다.
 * 저장된 분석의 번호가 다르면 "다시 분석 필요"로 보고, 매칭 버튼이 분석부터 다시 합니다.
 * (DB의 분석을 직접 지우지 않아도 다음 매칭 때 새 프롬프트가 적용됨)
 *   1: W3-1 · 2: W3-5 (수준 단어·구체적인 행동 유지, 종류 이름은 tools에서 뺌)
 */
export const JOB_ANALYSIS_LOGIC_VERSION = 2;

export const storedJobAnalysisSchema = z.object({
  /** 저장 모양을 나중에 바꾸면 숫자를 올려서 옛 모양을 "분석 없음"으로 취급 */
  version: z.literal(1),
  /** 분석 방식 버전 (JOB_ANALYSIS_LOGIC_VERSION). 이 칸이 생기기 전 분석에는 없음 (= 1) */
  logicVersion: z.number().int().optional(),
  analysis: jobAnalysisSchema,
  /** 분석에 쓴 모델 (나중에 모델별 품질 비교용) */
  model: z.string(),
  analyzedAt: z.iso.datetime({ offset: true }),
});

export type StoredJobAnalysis = z.infer<typeof storedJobAnalysisSchema>;

/**
 * DB의 summary(jsonb) → 저장된 분석. 비어 있거나 모양이 다르면 null (= 아직 분석 안 함).
 * DB 값도 "밖에서 온 값"이라 zod로 확인합니다. 깨진 값이 화면을 망가뜨리지 않게.
 */
export function parseStoredJobAnalysis(
  value: unknown,
): StoredJobAnalysis | null {
  const parsed = storedJobAnalysisSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * 지금 분석 방식으로 만든 분석인지. 아니면 매칭 전에 다시 분석합니다.
 * 옛 분석도 화면에서는 그대로 보여줍니다 (읽을 수는 있으니까). 매칭할 때만 새로 만듦.
 */
export function isCurrentJobAnalysis(
  stored: StoredJobAnalysis | null,
): stored is StoredJobAnalysis {
  return stored?.logicVersion === JOB_ANALYSIS_LOGIC_VERSION;
}

/** AI에 보낼 때 가린 자리 표시 ([이메일] 등, lib/llm/mask.ts의 MASK와 같은 글자) */
const MASK_TOKEN = /\[(?:이메일|전화번호|이름)\]/;

/**
 * 근거 문장이 공고 원문에 실제로 있는지 확인하는 함수를 만듭니다.
 * (원문 정규화를 한 번만 하려고 함수를 돌려줌)
 *
 * - 공백·줄바꿈 차이는 무시합니다 (PDF에서 뽑은 글은 줄바꿈 위치가 제각각).
 * - AI는 개인정보를 가린 본문을 받았으므로 근거에 "[이메일]" 같은 표시가 있을 수 있음
 *   → 표시를 기준으로 나눈 조각들이 각각 원문에 있으면 통과.
 *
 * 프롬프트에서 "원문 그대로 옮겨라"라고 해도 AI가 문장을 다듬는 경우가 있어서,
 * 화면에서 "원문에서 찾지 못함"을 표시해 사용자가 직접 확인할 수 있게 합니다.
 */
export function createEvidenceChecker(rawText: string) {
  const source = normalizeSpaces(rawText);

  return (evidence: string) => {
    const pieces = evidence
      .split(MASK_TOKEN)
      .map(normalizeSpaces)
      .filter(Boolean);
    return pieces.length > 0 && pieces.every((piece) => source.includes(piece));
  };
}
