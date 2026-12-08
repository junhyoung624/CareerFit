import { z } from "zod";
import type { TablesInsert } from "@/types/database";
import type { JobCategory } from "@/types/job-category";
import { findSimilarExperience, type CheckedDraft } from "./drafts";
import { experienceSchema } from "./schema";

/**
 * 이력서 → AI 초안 → 바로 경험으로 저장 (W3-1b 개편, plan-revisions #14).
 *
 * 예전: 초안 목록에서 하나씩 검토하고 저장 → 단계가 많아서 바꿈.
 * 지금: 초안을 바로 experiences에 저장하고, 경험마다 ai_draft(jsonb)를 남깁니다.
 *   - evidence: 이력서 원문 근거 (수정 화면에서 보여줌)
 *   - warnings: 후처리가 찾은 확인 사항 (이력서에 없는 숫자·도구 등)
 *   - reviewedAt: 사용자가 수정 화면에서 저장한 시각. null이면 "AI 초안 · 확인 전"
 * 직접 등록한 경험은 ai_draft가 null입니다.
 *
 * DB를 쓰지 않는 순수 함수라 테스트하기 쉽고, 화면에서도 쓰므로 server-only가 아닙니다.
 */

export const aiDraftSchema = z.object({
  /** 모양을 바꾸면 숫자를 올려서 옛 모양을 "읽을 수 없음"으로 취급 */
  version: z.literal(1),
  evidence: z.array(z.string()),
  warnings: z.array(z.string()),
  reviewedAt: z.iso.datetime({ offset: true }).nullable(),
});

export type AiDraft = z.infer<typeof aiDraftSchema>;

/** DB의 ai_draft(jsonb) → AiDraft. 직접 등록(null)이거나 모양이 다르면 null */
export function parseAiDraft(value: unknown): AiDraft | null {
  const parsed = aiDraftSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** 사용자가 수정 화면에서 저장함 → 확인한 것으로 표시 (이미 확인했으면 처음 시각 유지) */
export function markReviewed(draft: AiDraft, now: Date): AiDraft {
  return draft.reviewedAt ? draft : { ...draft, reviewedAt: now.toISOString() };
}

export type DraftExperiencePlan = {
  /** experiences에 넣을 행 */
  rows: TablesInsert<"experiences">[];
  /** 이미 비슷한 경험이 있어(또는 같은 초안이 두 번 나와) 건너뛴 초안 제목 */
  skipped: string[];
  /** 경험 폼 검사를 통과하지 못해 버린 초안 제목 (보통 없음) */
  invalid: string[];
};

/**
 * 초안 목록 → 저장할 경험 행.
 * - 제목이 비슷한 경험이 이미 있으면 건너뜀 (이력서를 다시 올렸을 때 중복 방지)
 * - 저장되는 값은 직접 등록과 같은 경험 폼 스키마로 한 번 더 검사
 * - 직무는 AI에게 묻지 않고 온보딩의 내 직군을 씀 (추측 방지)
 */
export function planDraftExperiences(
  drafts: CheckedDraft[],
  existing: { title: string }[],
  jobCategory: JobCategory,
): DraftExperiencePlan {
  const titles = [...existing];
  const plan: DraftExperiencePlan = { rows: [], skipped: [], invalid: [] };

  for (const draft of drafts) {
    if (findSimilarExperience(draft.title, titles)) {
      plan.skipped.push(draft.title);
      continue;
    }
    const parsed = experienceSchema.safeParse({
      title: draft.title,
      jobCategory,
      role: draft.role,
      tools: draft.tools,
      work: draft.work,
      problem: draft.problem,
      solution: draft.solution,
      result: draft.result,
      evidenceUrls: [],
    });
    if (!parsed.success) {
      plan.invalid.push(draft.title);
      continue;
    }

    const aiDraft: AiDraft = {
      version: 1,
      evidence: draft.evidence,
      warnings: draft.warnings,
      reviewedAt: null,
    };
    const input = parsed.data;
    plan.rows.push({
      title: input.title,
      job_category: input.jobCategory,
      role: input.role,
      tools: input.tools,
      work: input.work,
      problem: input.problem,
      solution: input.solution,
      result: input.result,
      evidence_urls: input.evidenceUrls,
      ai_draft: aiDraft,
    });
    titles.push({ title: input.title });
  }

  return plan;
}
