import { z } from "zod";
import { MATCH_STATUSES } from "@/types/match";

/**
 * LLM 출력 스키마 (W3-1).
 *
 * - Gemini에 "이 모양으로 답해" 하고 보내는 설명서(JSON Schema)도 이 zod 스키마에서 만듭니다.
 *   → 요청할 때 쓰는 모양과 검사할 때 쓰는 모양이 항상 같음 (한쪽만 고쳐서 어긋나는 일이 없음)
 * - `.describe()` 문구는 JSON Schema의 description으로 들어가 Gemini가 각 칸의 뜻을 이해하는 데 쓰입니다.
 * - 화면(클라이언트 컴포넌트)에서도 타입을 쓰므로 server-only가 아닙니다.
 *   비밀값이 없는 순수 스키마라 브라우저에 들어가도 괜찮습니다. (lib/jobs/schema.ts와 같은 이유)
 */

// ─── 1) JobAnalysis: 공고 분석 ───────────────────────────────

/** 요구사항 하나 + 공고 원문 근거. 근거가 있어야 사람이 "AI가 지어냈는지" 확인할 수 있습니다. */
export const jobRequirementSchema = z.object({
  item: z.string().trim().min(1).describe("요구사항을 짧게 요약한 문구"),
  evidence: z
    .string()
    .trim()
    .min(1)
    .describe(
      "이 항목의 근거가 되는 공고 원문 문장. 고치지 말고 그대로 옮긴다.",
    ),
});

export const EXPERIENCE_LEVELS = [
  "entry", // 신입
  "experienced", // 경력
  "any", // 신입·경력 무관
  "unspecified", // 공고에 언급 없음
] as const;

export const jobAnalysisSchema = z.object({
  mainTasks: z.array(jobRequirementSchema).describe("주요 업무"),
  requiredSkills: z.array(jobRequirementSchema).describe("필수 역량·자격 요건"),
  preferredSkills: z
    .array(jobRequirementSchema)
    .describe("우대 역량·우대 사항"),
  tools: z
    .array(jobRequirementSchema)
    .describe("공고에 이름이 나온 기술·도구 (예: React, Figma, GA4)"),
  experience: z
    .object({
      level: z.enum(EXPERIENCE_LEVELS),
      minYears: z
        .number()
        .int()
        .min(0)
        .nullable()
        .describe("최소 경력 연차. 공고에 숫자가 없으면 null"),
      evidence: z
        .string()
        .trim()
        .min(1)
        .nullable()
        .describe("경력 조건의 공고 원문 문장. 언급이 없으면 null"),
    })
    .describe("경력 조건"),
});

export type JobRequirement = z.infer<typeof jobRequirementSchema>;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;

// ─── 2) MatchResult: 경험 매칭 (W3-3) ───────────────────────

export const matchEvidenceSchema = z.object({
  experienceId: z
    .string()
    .trim()
    .min(1)
    .describe('근거가 된 경험의 id (<experience id="e1">의 e1)'),
  quote: z
    .string()
    .trim()
    .min(1)
    .describe("그 경험 내용에서 고치지 않고 그대로 옮긴 부분"),
});

/**
 * 요구사항 하나에 대한 매칭 결과 (AI가 돌려주는 모양).
 *
 * - 요구사항 문장·필수/우대는 AI에게 받지 않고 번호(requirementId: r1, r2…)만 받습니다.
 *   문장은 서버가 공고 분석 결과에서 채움 → AI가 요구사항을 지어내거나 바꿔 쓸 수 없음 (lib/analyses/match.ts)
 * - "confirmed인데 근거가 없음", "없는 경험 id를 근거로 듦"은 여기서 거부하지 않습니다.
 *   스키마에서 거부하면 응답 전체가 실패 → 재시도가 되는데, 그보다 서버 후처리에서
 *   해당 항목만 needs_check로 내리는 편이 결과를 살릴 수 있기 때문입니다.
 *   (스키마 = 모양 검사, 후처리 = 내용 검사로 역할을 나눔)
 */
export const matchItemSchema = z.object({
  requirementId: z
    .string()
    .trim()
    .min(1)
    .describe('요구사항 번호 (<requirement id="r1">의 r1)'),
  status: z.enum(MATCH_STATUSES),
  evidence: z
    .array(matchEvidenceSchema)
    .describe("confirmed일 때 반드시 1개 이상. 근거가 없으면 빈 배열"),
  comment: z.string().trim().describe("판단 이유나 보완 방법을 한두 문장으로"),
});

export const matchResultSchema = z.object({
  items: z.array(matchItemSchema),
});

export type MatchEvidence = z.infer<typeof matchEvidenceSchema>;
export type MatchItem = z.infer<typeof matchItemSchema>;
export type MatchResult = z.infer<typeof matchResultSchema>;

// ─── 3) ExperienceDraft: 이력서 → 경험 초안 (W3-1b) ──────────

/**
 * 경험 초안 하나. 칸 이름은 경험 폼(ExperienceFormValues)과 같게 맞춰
 * 그대로 경험 행으로 저장됩니다 (lib/experiences/ai-draft.ts).
 *
 * - 이력서에 없는 칸은 null이 아니라 빈 문자열("")로 받습니다 → 폼의 빈 입력칸과 같은 값
 * - 직무(jobCategory)는 AI에게 묻지 않습니다: 추측이 들어갈 수 있어 온보딩의 내 직군을 기본값으로 씀
 * - evidence(이력서 원문 근거)는 experiences.ai_draft에 저장해 수정 화면에서 원문과 대조하는 용도
 * - 길이·개수 제한(.max)은 일부러 넣지 않습니다: Gemini가 "스키마가 너무 복잡하다"(400)고 거부함.
 *   제한은 후처리(lib/experiences/drafts.ts)에서 자르고, 저장할 때 경험 폼 스키마가 한 번 더 검사합니다.
 */
export const experienceDraftSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .describe("경험명: 프로젝트·업무·활동 이름. 이력서에 적힌 이름을 그대로"),
  role: z.string().trim().describe("맡은 역할. 이력서에 없으면 빈 문자열"),
  tools: z
    .array(z.string().trim().min(1))
    .describe("이 경험에 대해 이력서가 직접 적은 기술·도구 이름만"),
  work: z
    .string()
    .trim()
    .describe("한 일: 무엇을 만들고 어떤 기술로 무엇을 구현했는지"),
  problem: z
    .string()
    .trim()
    .describe("이력서가 직접 적은 문제·어려움. 없으면 빈 문자열"),
  solution: z
    .string()
    .trim()
    .describe("그 문제를 해결한 방법. problem이 비어 있으면 빈 문자열"),
  result: z
    .string()
    .trim()
    .describe("성과. 이력서에 적힌 성과만, 없으면 빈 문자열"),
  evidence: z
    .array(z.string().trim().min(1))
    .min(1)
    .describe(
      "이 경험의 근거가 되는 이력서 원문 문장(또는 줄). 고치지 말고 그대로",
    ),
});

export const experienceDraftsResultSchema = z.object({
  drafts: z.array(experienceDraftSchema),
});

export type ExperienceDraft = z.infer<typeof experienceDraftSchema>;
export type ExperienceDraftsResult = z.infer<
  typeof experienceDraftsResultSchema
>;
