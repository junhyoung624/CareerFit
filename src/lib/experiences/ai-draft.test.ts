import { describe, expect, it } from "vitest";
import {
  markReviewed,
  parseAiDraft,
  planDraftExperiences,
  type AiDraft,
} from "./ai-draft";
import type { CheckedDraft } from "./drafts";

const draft: CheckedDraft = {
  title: "동네 도서관 좌석 예약 웹",
  role: "",
  tools: ["Next.js", "Supabase"],
  work: "Next.js와 Supabase로 좌석 예약 기능 개발",
  problem: "",
  solution: "",
  result: "",
  evidence: ["- Next.js와 Supabase로 좌석 예약 기능 개발"],
  warnings: ["이력서에 없는 숫자가 있어요: 30. 맞는지 확인해 주세요."],
};

describe("planDraftExperiences", () => {
  it("초안을 경험 행으로 바꾸고 원문 근거·경고를 ai_draft에 남긴다 (확인 전)", () => {
    const { rows, skipped, invalid } = planDraftExperiences([draft], [], "dev");
    expect(skipped).toEqual([]);
    expect(invalid).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: draft.title,
      job_category: "dev",
      role: null, // 빈 칸은 직접 등록과 같이 null
      tools: ["Next.js", "Supabase"],
      problem: null,
      evidence_urls: [],
    });
    expect(parseAiDraft(rows[0].ai_draft)).toEqual({
      version: 1,
      evidence: draft.evidence,
      warnings: draft.warnings,
      reviewedAt: null,
    });
  });

  it("제목이 비슷한 경험이 이미 있으면 건너뛴다 (이력서 다시 올림)", () => {
    const { rows, skipped } = planDraftExperiences(
      [draft, { ...draft, title: "사내 위키 검색 개선" }],
      [{ title: "도서관 좌석 예약 웹" }],
      "dev",
    );
    expect(skipped).toEqual([draft.title]);
    expect(rows.map((r) => r.title)).toEqual(["사내 위키 검색 개선"]);
  });

  it("같은 응답 안에서 같은 경험이 두 번 나오면 한 번만 저장한다", () => {
    const { rows, skipped } = planDraftExperiences([draft, draft], [], "dev");
    expect(rows).toHaveLength(1);
    expect(skipped).toEqual([draft.title]);
  });

  it("경험 폼 검사를 통과하지 못한 초안은 버린다", () => {
    const { rows, invalid } = planDraftExperiences(
      [{ ...draft, title: "   " }],
      [],
      "dev",
    );
    expect(rows).toEqual([]);
    expect(invalid).toHaveLength(1);
  });
});

describe("ai_draft 읽기 · 확인 표시", () => {
  const unreviewed: AiDraft = {
    version: 1,
    evidence: ["근거"],
    warnings: [],
    reviewedAt: null,
  };

  it("직접 등록(null)이나 모양이 다른 값은 null", () => {
    expect(parseAiDraft(null)).toBeNull();
    expect(parseAiDraft({ evidence: "문자열" })).toBeNull();
  });

  it("저장하면 확인함으로 바뀌고, 이미 확인했으면 처음 시각을 유지한다", () => {
    const first = markReviewed(unreviewed, new Date("2026-12-08T10:00:00Z"));
    expect(first.reviewedAt).toBe("2026-12-08T10:00:00.000Z");
    expect(
      markReviewed(first, new Date("2026-12-09T10:00:00Z")).reviewedAt,
    ).toBe(first.reviewedAt);
  });
});
