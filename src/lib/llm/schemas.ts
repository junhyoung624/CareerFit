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

// ─── 3) StrategyResult: 지원 전략 (W4-1) ────────────────────

/**
 * 지원 전략 (AI가 돌려주는 모양).
 *
 * - 경험·요구사항은 매칭과 같은 짧은 번호(e1…, r1…)로만 주고받습니다. 실제 id·제목은 서버가 채움
 * - "근거 경험이 없는 항목"은 여기서 거부하지 않고 후처리(lib/analyses/strategy.ts)에서 버립니다.
 *   (스키마에서 거부하면 응답 전체가 실패 → 재시도. 그보다 그 항목만 버리는 편이 결과를 살림)
 * - 개수 제한(.max)은 넣지 않습니다: Gemini가 "스키마가 너무 복잡하다"(400)고 거부한 적이 있어 후처리에서 자름
 * - 2차(W4-1 보완): "바로 쓸 수 있는 내용"을 받도록 칸을 늘림
 *   이력서 문장 예시 · 포트폴리오에서 보여줄 것 · 자기소개서 초안 · 면접 답변 순서 · 경험 보충 안내
 */
const experienceIdsField = z
  .array(z.string().trim().min(1))
  .describe('근거가 된 경험 id 목록 (<experience id="e1">의 e1)');
const requirementIdsField = z
  .array(z.string().trim().min(1))
  .describe('관련 요구사항 id 목록 (<requirement id="r1">의 r1)');

/** 경험 보충 안내에서 가리키는 경험 칸 (경험 폼의 칸 이름) */
export const SUPPLEMENT_FIELDS = [
  "work",
  "problem",
  "solution",
  "result",
] as const;
export type SupplementField = (typeof SUPPLEMENT_FIELDS)[number];

export const strategyResultSchema = z.object({
  resumePoints: z
    .array(
      z.object({
        point: z
          .string()
          .trim()
          .min(1)
          .describe("이력서에서 내세울 내용 (한 줄)"),
        reason: z
          .string()
          .trim()
          .describe("이 공고에 왜 도움이 되는지 쉬운 말로 한 문장"),
        example: z
          .string()
          .trim()
          .describe("이력서 경력·프로젝트 칸에 그대로 붙여 넣을 수 있는 문장"),
        experienceIds: experienceIdsField,
        requirementIds: requirementIdsField,
      }),
    )
    .describe("이력서 강조 포인트"),
  portfolio: z
    .array(
      z.object({
        experienceId: z
          .string()
          .trim()
          .min(1)
          .describe("포트폴리오에 넣을 경험 id (e1 등)"),
        reason: z
          .string()
          .trim()
          .describe("이 순위인 이유를 쉬운 말로 한 문장"),
        showcase: z
          .array(z.string().trim().min(1))
          .describe(
            "포트폴리오에서 보여주면 좋은 것 2~3가지 (화면, 해결한 문제, 성과 등)",
          ),
        requirementIds: requirementIdsField,
      }),
    )
    .describe("포트폴리오 프로젝트 우선순위 (앞일수록 먼저)"),
  coverLetterTopics: z
    .array(
      z.object({
        topic: z.string().trim().min(1).describe("자기소개서 소재 (한 줄)"),
        // 초안을 한 칸으로 받았더니 400자 안팎으로 짧게만 씀 (측정) → 문단마다 칸을 나눠 분량을 맞춤
        situation: z
          .string()
          .trim()
          .describe("첫 문단: 어떤 상황에서 무엇을 맡았는지 (3~4문장)"),
        action: z
          .string()
          .trim()
          .describe(
            "둘째 문단: 구체적으로 한 일과 어려웠던 점·해결한 방법 (4~5문장)",
          ),
        closing: z
          .string()
          .trim()
          .describe(
            "마지막 문단: 결과와 이 경험을 이 회사 업무에 어떻게 살릴지 (3~4문장)",
          ),
        experienceIds: experienceIdsField,
        requirementIds: requirementIdsField,
      }),
    )
    .describe("자기소개서 소재와 초안"),
  interviewQuestions: z
    .array(
      z.object({
        question: z.string().trim().min(1).describe("예상 면접 질문"),
        intent: z
          .string()
          .trim()
          .describe("면접관이 이 질문으로 알고 싶은 것 (쉬운 말로 한 문장)"),
        answerSteps: z
          .array(z.string().trim().min(1))
          .describe("답변 순서 2~4단계. 단계마다 무엇을 말할지 한 문장"),
        experienceIds: experienceIdsField,
        requirementIds: requirementIdsField,
      }),
    )
    .describe("예상 면접 질문"),
  supplements: z
    .array(
      z.object({
        experienceId: z
          .string()
          .trim()
          .min(1)
          .describe("보충할 경험 id (e1 등)"),
        field: z
          .enum(SUPPLEMENT_FIELDS)
          .describe(
            "보충할 칸: work(한 일) problem(문제) solution(해결 과정) result(성과)",
          ),
        suggestion: z
          .string()
          .trim()
          .min(1)
          .describe(
            "무엇을 적으면 좋은지와, 적으면 어떤 전략이 좋아지는지 (쉬운 말로 한두 문장)",
          ),
      }),
    )
    .describe("경험에서 비어 있거나 짧아서 전략이 약해진 곳"),
});

export type StrategyResult = z.infer<typeof strategyResultSchema>;

// ─── 4) ExperienceDraft: 이력서 → 경험 초안 (W3-1b) ──────────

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
