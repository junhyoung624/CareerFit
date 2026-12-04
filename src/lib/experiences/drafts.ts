import { z } from "zod";
import { experienceDraftSchema, type ExperienceDraft } from "@/lib/llm/schemas";
import { TOOL_MAX_LENGTH, TOOLS_MAX } from "./schema";

/** 경험 폼(experienceSchema)과 같은 길이 제한 */
const TITLE_MAX = 100;
const ROLE_MAX = 100;
const TEXT_MAX = 2000;

/**
 * 경험 초안 후처리 (W3-1b).
 *
 * AI에게 "이력서에 없는 건 쓰지 마"라고 해도 100% 지키지는 않습니다.
 * 그래서 결과를 이력서 원문과 코드로 한 번 더 대조합니다. (스키마 = 모양, 후처리 = 내용)
 *   1) 근거 문장: 원문에 없으면 버림
 *   2) 기술·도구: 원문에 이름이 없으면 뺌
 *   3) 숫자: 원문에 없는 숫자가 문제·해결·성과에 있으면 "확인 필요" 경고
 *
 * DB를 쓰지 않는 순수 함수라 테스트하기 쉽고, 화면(타입)에서도 쓰므로 server-only가 아닙니다.
 */

// ─── 대조용 정규화 ──────────────────────────────────────────

/** 공백·줄바꿈 차이 무시 (근거 문장 비교용) */
function normalizeSpaces(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

/** 글자·숫자만 남기고 소문자로: "Next.js" = "nextjs" = "Next JS" (도구 이름·제목 비교용) */
export function looseKey(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** 숫자 목록. "1,234" → "1234", "3.5" 그대로. 한 자리 숫자는 순서·기간 표현이 많아 제외 */
function extractNumbers(text: string) {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((n) => n.replace(/,/g, ""))
    .filter((n) => n.replace(".", "").length >= 2);
}

// ─── 1) 후처리 ──────────────────────────────────────────────

export type CheckedDraft = ExperienceDraft & {
  /** 사용자에게 보여줄 확인 사항 (비어 있으면 문제 없음) */
  warnings: string[];
};

export function checkDraftAgainstResume(
  draft: ExperienceDraft,
  resumeText: string,
): CheckedDraft {
  const warnings: string[] = [];

  // 1) 근거 문장
  const source = normalizeSpaces(resumeText);
  const evidence = draft.evidence.filter((quote) =>
    source.includes(normalizeSpaces(quote)),
  );
  if (evidence.length === 0) {
    warnings.push(
      "이력서 원문에서 근거 문장을 찾지 못했어요. 내용이 이력서와 맞는지 확인해 주세요.",
    );
  }

  // 2) 기술·도구 (+ 경험 폼 제한: 태그 30자 이하 · 20개까지)
  const resumeKey = looseKey(resumeText);
  const removedTools: string[] = [];
  const tools = draft.tools
    .filter((tool) => {
      const key = looseKey(tool);
      const found = key.length > 0 && resumeKey.includes(key);
      if (!found) removedTools.push(tool);
      return found;
    })
    .filter((tool) => tool.length <= TOOL_MAX_LENGTH)
    .slice(0, TOOLS_MAX);
  if (removedTools.length > 0) {
    warnings.push(
      `이력서에서 찾지 못해 뺀 기술·도구: ${removedTools.join(", ")}`,
    );
  }

  // 3) 숫자 (성과를 지어내는 가장 흔한 형태: "30% 개선", "1,000명")
  const resumeNumbers = new Set(extractNumbers(resumeText));
  const unknownNumbers = [
    ...new Set(
      [draft.work, draft.problem, draft.solution, draft.result]
        .flatMap(extractNumbers)
        .filter((n) => !resumeNumbers.has(n)),
    ),
  ];
  if (unknownNumbers.length > 0) {
    warnings.push(
      `이력서에 없는 숫자가 있어요: ${unknownNumbers.join(", ")}. 맞는지 확인해 주세요.`,
    );
  }

  // 경험 폼 길이 제한에 맞춰 자름 (Gemini 스키마에는 제한을 못 넣어서 여기서 처리)
  return {
    title: draft.title.slice(0, TITLE_MAX),
    role: draft.role.slice(0, ROLE_MAX),
    tools,
    work: draft.work.slice(0, TEXT_MAX),
    problem: draft.problem.slice(0, TEXT_MAX),
    solution: draft.solution.slice(0, TEXT_MAX),
    result: draft.result.slice(0, TEXT_MAX),
    evidence,
    warnings,
  };
}

/** 한 번에 보여줄 초안 최대 개수 (이력서가 아주 길 때 화면이 끝없이 길어지지 않게) */
export const DRAFTS_MAX = 15;

// ─── 2) 비슷한 경험 찾기 ────────────────────────────────────

/**
 * 이미 저장한 경험 중 제목이 같거나 한쪽이 다른 쪽을 포함하면 "비슷한 경험"으로 봅니다.
 * 너무 짧은 제목("앱")은 아무 데나 포함되므로 4글자 이상일 때만 포함 관계를 봅니다.
 */
export function findSimilarExperience<T extends { title: string }>(
  draftTitle: string,
  experiences: T[],
): T | undefined {
  const draftKey = looseKey(draftTitle);
  if (!draftKey) return undefined;
  return experiences.find((experience) => {
    const key = looseKey(experience.title);
    if (!key) return false;
    if (key === draftKey) return true;
    const [shorter, longer] =
      key.length < draftKey.length ? [key, draftKey] : [draftKey, key];
    return shorter.length >= 4 && longer.includes(shorter);
  });
}

// ─── 3) DB(resumes.drafts jsonb)에 저장하는 모양 ────────────

export const DRAFT_STATUSES = ["pending", "saved", "skipped"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

/** 초안 1개 + 확인 사항 + 사용자가 처리했는지 */
export const storedDraftSchema = experienceDraftSchema.extend({
  evidence: z.array(z.string()), // 후처리로 0개가 될 수 있음
  warnings: z.array(z.string()),
  status: z.enum(DRAFT_STATUSES),
  /** 저장으로 만들어진 경험의 id. 이게 있어야 "그 경험이 아직 있는지"를 알 수 있음 */
  experienceId: z.string().optional(),
});

export const storedDraftsSchema = z.array(storedDraftSchema);

export type StoredDraft = z.infer<typeof storedDraftSchema>;

/**
 * 저장한 초안이 가리키는 경험을 찾습니다. 없으면 undefined = "저장 안 된 초안"으로 봄.
 *
 * DB의 status="saved"는 "저장 버튼을 눌렀다"는 기록일 뿐이라, 그 뒤 내 경험에서 삭제했을 수 있습니다.
 * 그래서 화면을 그릴 때마다 지금 실제로 남아 있는 경험과 맞춰 봅니다.
 * (DB를 따로 고치지 않아도 삭제하면 자동으로 "검토 전"으로 돌아옴)
 */
export function findSavedExperience<T extends { id: string; title: string }>(
  draft: StoredDraft,
  experiences: T[],
): T | undefined {
  if (draft.status !== "saved") return undefined;
  if (draft.experienceId) {
    return experiences.find((e) => e.id === draft.experienceId);
  }
  // 경험 id를 기억하기 전에 저장한 옛 초안: 제목이 비슷한 경험으로 판단
  return findSimilarExperience(draft.title, experiences);
}

/** 화면에 보여줄 실제 상태: 저장했지만 경험이 지워졌으면 다시 "검토 전" */
export function effectiveDraftStatus(
  draft: StoredDraft,
  savedExperience: unknown,
): DraftStatus {
  if (draft.status === "saved" && !savedExperience) return "pending";
  return draft.status;
}

/**
 * DB에서 읽은 jsonb → 초안 목록. 모양이 다르면(옛 형식 등) 빈 목록.
 * jsonb는 DB 타입이 Json이라 내용이 보장되지 않으므로 외부 데이터처럼 검증합니다.
 */
export function parseStoredDrafts(value: unknown): StoredDraft[] {
  const parsed = storedDraftsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}
