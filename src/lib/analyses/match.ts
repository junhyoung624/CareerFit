import { z } from "zod";
import { createEvidenceChecker } from "@/lib/jobs/analysis";
import type { JobAnalysis, MatchResult } from "@/lib/llm/schemas";
import { MATCH_STATUSES, type MatchStatus } from "@/types/match";

/**
 * 경험 매칭 (W3-3): 요구사항 목록 만들기 · AI 응답 후처리 · 저장 모양.
 *
 * AI에게 "근거 없이 confirmed 하지 마"라고 해도 100% 지키지는 않습니다.
 * 그래서 AI 응답을 코드로 한 번 더 검사합니다. (스키마 = 모양, 후처리 = 내용)
 *   1) 요구사항: 서버가 만든 목록(r1, r2…) 기준. AI가 빠뜨린 것은 missing으로 채우고, 모르는 번호는 버림
 *   2) 근거: 없는 경험 id, 경험 내용에 없는 인용은 버림
 *   3) 근거가 남지 않은 confirmed → needs_check
 *   4) 요구사항에 나온 기술·도구가 근거 경험에 하나도 없는 confirmed → needs_check
 *
 * DB를 쓰지 않는 순수 함수라 테스트하기 쉽고, 화면에서도 쓰므로 server-only가 아닙니다.
 */

// ─── 1) 입력: 요구사항 · 경험 ───────────────────────────────

export const REQUIREMENT_KINDS = ["required", "preferred"] as const;
export type RequirementKind = (typeof REQUIREMENT_KINDS)[number];

export const REQUIREMENT_KIND_LABEL: Record<RequirementKind, string> = {
  required: "필수",
  preferred: "우대",
};

/** 매칭할 요구사항 하나. id는 AI와 주고받는 짧은 번호 (r1, r2…) */
export type MatchRequirement = {
  id: string;
  item: string;
  kind: RequirementKind;
  /** 공고 원문 근거 문장 */
  source: string;
};

/**
 * 공고 분석 → 매칭할 요구사항 목록 (필수 먼저, 그다음 우대).
 * 주요 업무(mainTasks)는 "회사가 시킬 일"이라 지원자 역량 판정 대상이 아니어서 넣지 않습니다.
 * 기술·도구(tools)는 필수·우대 문장에 이미 들어 있어 따로 넣지 않고, 후처리 4)에서 씁니다.
 */
export function buildRequirements(analysis: JobAnalysis): MatchRequirement[] {
  const items = [
    ...analysis.requiredSkills.map((r) => ({
      ...r,
      kind: "required" as const,
    })),
    ...analysis.preferredSkills.map((r) => ({
      ...r,
      kind: "preferred" as const,
    })),
  ];
  return items.map((r, index) => ({
    id: `r${index + 1}`,
    item: r.item,
    kind: r.kind,
    source: r.evidence,
  }));
}

/** 매칭에 쓰는 경험 칸 (experiences 테이블의 일부) */
export type MatchExperience = {
  id: string;
  title: string;
  role: string | null;
  tools: string[];
  work: string | null;
  problem: string | null;
  solution: string | null;
  result: string | null;
};

/** 한 번에 보낼 경험 최대 개수 (최근 수정 순). 너무 많으면 응답이 느려지고 판단도 흐려짐 */
export const MATCH_EXPERIENCES_MAX = 30;

/** AI와 주고받는 경험 번호. 실제 id(UUID 36자)를 AI가 옮겨 적다 틀리는 일을 막고 토큰도 줄임 */
export function experienceKey(index: number) {
  return `e${index + 1}`;
}

/** 경험 → AI에게 보내는 글. 인용(quote) 검사도 이 글 기준이라 한곳에서 만듭니다. */
export function experienceToText(experience: MatchExperience) {
  const lines: [string, string | null][] = [
    ["경험명", experience.title],
    ["역할", experience.role],
    ["기술·도구", experience.tools.join(", ")],
    ["한 일", experience.work],
    ["문제", experience.problem],
    ["해결 과정", experience.solution],
    ["성과", experience.result],
  ];
  return lines
    .filter(([, value]) => value?.trim())
    .map(([label, value]) => `${label}: ${value?.trim()}`)
    .join("\n");
}

// ─── 2) 기술·도구 이름 찾기 ─────────────────────────────────

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 글 안에 기술·도구 이름이 있는지.
 * - 대소문자·구두점·띄어쓰기 차이 무시: "Next.js" = "NextJS" = "next js"
 * - 영문은 단어 경계 확인: "Java"가 "JavaScript"에 걸리지 않게
 * - 한글은 조사가 붙으므로("피그마를") 경계를 보지 않음
 * - "C", "R"처럼 1글자 이름은 아무 데나 걸려서 판단하지 않음 (null)
 */
export function containsTool(text: string, tool: string): boolean | null {
  const chunks = tool.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (chunks.join("").length < 2) return null;
  const pattern = new RegExp(
    `(?<![a-z0-9])${chunks.map(escapeRegExp).join("[^\\p{L}\\p{N}]*")}(?![a-z0-9])`,
    "u",
  );
  return pattern.test(text.toLowerCase());
}

/** 요구사항 문구에 이름이 나온 기술·도구 (공고 분석의 tools 목록 중에서) */
export function toolsInRequirement(item: string, toolNames: string[]) {
  return [
    ...new Set(toolNames.filter((tool) => containsTool(item, tool) === true)),
  ];
}

// ─── 3) 후처리 ──────────────────────────────────────────────

export const checkedMatchItemSchema = z.object({
  requirementId: z.string(),
  requirement: z.string(),
  kind: z.enum(REQUIREMENT_KINDS),
  /** 공고 원문 근거 문장 */
  source: z.string(),
  /** 후처리 후 최종 상태 */
  status: z.enum(MATCH_STATUSES),
  /** AI가 처음 준 상태 (빠진 항목은 null). 후처리가 얼마나 고쳤는지 보는 용도 (W3-5) */
  aiStatus: z.enum(MATCH_STATUSES).nullable(),
  evidence: z.array(
    z.object({
      /** 실제 experiences.id */
      experienceId: z.string(),
      /** 저장 당시 경험명 (나중에 경험이 지워져도 보이게) */
      experienceTitle: z.string(),
      quote: z.string(),
    }),
  ),
  comment: z.string(),
  /** 후처리가 고친 내용 (사용자에게 그대로 보여줌) */
  notes: z.array(z.string()),
});

export type CheckedMatchItem = z.infer<typeof checkedMatchItemSchema>;

export type CheckMatchInput = {
  /** AI 응답 (zod 검사 통과한 것) */
  result: MatchResult;
  requirements: MatchRequirement[];
  /** AI에게 보낸 순서 그대로 (index → e1, e2…) */
  experiences: MatchExperience[];
  /** 공고 분석의 기술·도구 이름 */
  toolNames: string[];
};

export const MATCH_NOTES = {
  aiSkipped: "AI 응답에 이 요구사항이 빠져 있어 '정보 부족'으로 표시했어요.",
  unknownExperience: "없는 경험을 근거로 든 부분을 뺐어요.",
  quoteNotFound: "경험 내용에서 찾지 못한 인용을 뺐어요.",
  noEvidence: "확인된 근거가 없어 '확인 필요'로 바꿨어요.",
  toolNotFound: (tools: string[]) =>
    `요구사항의 ${tools.join(", ")}을(를) 근거 경험에서 찾지 못해 '확인 필요'로 바꿨어요.`,
} as const;

export function checkMatchResult({
  result,
  requirements,
  experiences,
  toolNames,
}: CheckMatchInput): CheckedMatchItem[] {
  // 경험 번호(e1…) → 경험 + 인용 검사기 (경험 글은 한 번만 만듦)
  const byKey = new Map(
    experiences.map((experience, index) => {
      const text = experienceToText(experience);
      return [
        experienceKey(index),
        { experience, text, hasQuote: createEvidenceChecker(text) },
      ] as const;
    }),
  );
  const textById = new Map(
    [...byKey.values()].map(({ experience, text }) => [experience.id, text]),
  );

  // 같은 번호가 여러 번 오면 처음 것만 씀. 목록에 없는 번호(r99 등)는 자연히 버려짐
  const aiItems = new Map<string, MatchResult["items"][number]>();
  for (const item of result.items) {
    if (!aiItems.has(item.requirementId)) aiItems.set(item.requirementId, item);
  }

  return requirements.map((requirement) => {
    const base = {
      requirementId: requirement.id,
      requirement: requirement.item,
      kind: requirement.kind,
      source: requirement.source,
    };

    const ai = aiItems.get(requirement.id);
    if (!ai) {
      return {
        ...base,
        status: "missing",
        aiStatus: null,
        evidence: [],
        comment: "",
        notes: [MATCH_NOTES.aiSkipped],
      };
    }

    const notes: string[] = [];
    let unknownExperience = false;
    let quoteNotFound = false;
    const seen = new Set<string>();
    const evidence: CheckedMatchItem["evidence"] = [];

    for (const { experienceId, quote } of ai.evidence) {
      const found = byKey.get(experienceId);
      if (!found) {
        unknownExperience = true;
        continue;
      }
      if (!found.hasQuote(quote)) {
        quoteNotFound = true;
        continue;
      }
      const key = `${experienceId}\n${quote}`;
      if (seen.has(key)) continue;
      seen.add(key);
      evidence.push({
        experienceId: found.experience.id,
        experienceTitle: found.experience.title,
        quote,
      });
    }
    if (unknownExperience) notes.push(MATCH_NOTES.unknownExperience);
    if (quoteNotFound) notes.push(MATCH_NOTES.quoteNotFound);

    let status: MatchStatus = ai.status;

    if (status === "confirmed" && evidence.length === 0) {
      status = "needs_check";
      notes.push(MATCH_NOTES.noEvidence);
    }

    if (status === "confirmed") {
      // 근거로 든 경험 전체 글에서 찾음 (인용 부분이 아니라도 같은 경험의 "기술·도구"에 있으면 인정)
      const citedText = [...new Set(evidence.map((e) => e.experienceId))]
        .map((id) => textById.get(id))
        .join("\n");
      const tools = toolsInRequirement(requirement.item, toolNames);
      const missingTools = tools.filter(
        (tool) => containsTool(citedText, tool) === false,
      );
      // 하나라도 없으면 내림. "React 또는 Vue"처럼 하나만 있어도 되는 요구사항도 내려가지만,
      // 처음엔 "일부만 있으면 메모만"으로 했다가 실제 측정에서 "HTML, CSS, JavaScript 이해"가
      // JavaScript 없이 confirmed로 남았음 → 확인됨을 과하게 주는 쪽보다 사용자가 확인하는 쪽이 안전
      if (missingTools.length > 0) {
        status = "needs_check";
        notes.push(MATCH_NOTES.toolNotFound(missingTools));
      }
    }

    return {
      ...base,
      status,
      aiStatus: ai.status,
      evidence,
      comment: ai.comment,
      notes,
    };
  });
}

// ─── 4) DB(analyses.result jsonb)에 저장하는 모양 ───────────

/**
 * 매칭 방식(프롬프트·후처리) 버전. 프롬프트나 후처리를 고치면 올립니다 (W3-5 등).
 * 올리면 입력이 같아도 지난 결과를 재사용하지 않고 새로 매칭합니다.
 */
export const MATCH_LOGIC_VERSION = 1;

export const storedMatchSchema = z.object({
  /** 저장 모양을 나중에 바꾸면 숫자를 올려서 옛 모양을 "읽을 수 없음"으로 취급 */
  version: z.literal(1),
  /** 매칭 방식 버전 (MATCH_LOGIC_VERSION). 이 칸이 생기기 전 결과에는 없음 */
  logicVersion: z.number().int().optional(),
  items: z.array(checkedMatchItemSchema),
  /**
   * 매칭에 쓴 경험 (저장 당시 id·제목·수정 시각).
   * updatedAt은 "경험이 바뀌었는지" 비교용. 이 칸이 생기기 전 결과에는 없음
   */
  experiences: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      updatedAt: z.string().optional(),
    }),
  ),
  model: z.string(),
  /** 기준이 된 공고 분석 시각. 공고를 다시 분석하면 달라짐 → "다시 매칭" 안내 */
  jobAnalyzedAt: z.iso.datetime({ offset: true }),
  matchedAt: z.iso.datetime({ offset: true }),
});

export type StoredMatch = z.infer<typeof storedMatchSchema>;

/** DB의 result(jsonb) → 저장된 매칭. 비어 있거나 모양이 다르면 null */
export function parseStoredMatch(value: unknown): StoredMatch | null {
  const parsed = storedMatchSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * 지난 매칭과 입력이 같은지 (W3-3 보완).
 * 같으면 AI를 다시 부르지 않고 지난 결과를 보여줍니다. AI는 같은 입력에도 답이 조금씩 달라서
 * (temperature 기본값 1.0), 다시 누를 때마다 판정이 바뀌면 결과를 믿기 어렵기 때문.
 *
 * 같다 = 매칭 방식 버전 + 공고 분석 시각 + 경험 목록(id) + 경험마다 수정 시각이 모두 같음.
 * 수정 시각·버전이 저장되기 전의 옛 결과는 비교할 수 없으니 "다름"으로 보고 새로 매칭합니다.
 */
export function isSameMatchInput(
  previous: StoredMatch,
  current: {
    jobAnalyzedAt: string;
    experiences: { id: string; updatedAt: string }[];
  },
) {
  if (previous.logicVersion !== MATCH_LOGIC_VERSION) return false;
  if (previous.jobAnalyzedAt !== current.jobAnalyzedAt) return false;
  if (previous.experiences.length !== current.experiences.length) return false;

  const previousUpdatedAt = new Map(
    previous.experiences.map((e) => [e.id, e.updatedAt]),
  );
  return current.experiences.every(
    (e) => previousUpdatedAt.get(e.id) === e.updatedAt,
  );
}

/** 상태별 개수 (화면 요약용) */
export function countByStatus(items: CheckedMatchItem[]) {
  const counts: Record<MatchStatus, number> = {
    confirmed: 0,
    needs_check: 0,
    missing: 0,
  };
  for (const item of items) counts[item.status] += 1;
  return counts;
}
