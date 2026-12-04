import { describe, expect, it } from "vitest";
import type { ExperienceDraft } from "@/lib/llm/schemas";
import {
  checkDraftAgainstResume,
  effectiveDraftStatus,
  findSavedExperience,
  findSimilarExperience,
  parseStoredDrafts,
} from "./drafts";

const RESUME = `[프로젝트] 동네 도서관 좌석 예약 웹
- Next.js와 Supabase로 좌석 예약 기능 개발
- 예약 충돌 문제를 DB unique 제약으로 해결
- 월 이용자 1,200명, 예약 실패 문의 40% 감소

[기술 스택]
React, TypeScript, Figma, Docker`;

const baseDraft: ExperienceDraft = {
  title: "동네 도서관 좌석 예약 웹",
  role: "",
  tools: ["Next.js", "Supabase"],
  work: "Next.js와 Supabase로 좌석 예약 기능 개발",
  problem: "예약 충돌 문제",
  solution: "DB unique 제약으로 해결",
  result: "월 이용자 1,200명, 예약 실패 문의 40% 감소",
  evidence: ["- 예약 충돌 문제를 DB unique 제약으로 해결"],
};

describe("checkDraftAgainstResume", () => {
  it("이력서와 맞는 초안은 경고 없이 그대로 둔다", () => {
    const checked = checkDraftAgainstResume(baseDraft, RESUME);
    expect(checked.warnings).toEqual([]);
    expect(checked.tools).toEqual(["Next.js", "Supabase"]);
    expect(checked.evidence).toHaveLength(1);
  });

  it("이력서에 없는 도구는 빼고 경고한다", () => {
    const checked = checkDraftAgainstResume(
      { ...baseDraft, tools: ["Next.js", "Redis"] },
      RESUME,
    );
    expect(checked.tools).toEqual(["Next.js"]);
    expect(checked.warnings.join()).toContain("Redis");
  });

  it("표기가 조금 달라도 같은 도구로 본다 (nextjs, NEXT JS)", () => {
    const checked = checkDraftAgainstResume(
      { ...baseDraft, tools: ["nextjs", "SUPA BASE"] },
      RESUME,
    );
    expect(checked.tools).toEqual(["nextjs", "SUPA BASE"]);
  });

  it("이력서에 없는 숫자가 성과에 있으면 경고한다 (지어낸 성과)", () => {
    const checked = checkDraftAgainstResume(
      { ...baseDraft, result: "로딩 속도 30% 개선, 이용자 1,200명" },
      RESUME,
    );
    expect(checked.warnings.join()).toContain("30");
    expect(checked.warnings.join()).not.toContain("1200");
  });

  it("쉼표 유무는 같은 숫자로 본다 (1,200 = 1200)", () => {
    const checked = checkDraftAgainstResume(
      { ...baseDraft, result: "월 이용자 1200명" },
      RESUME,
    );
    expect(checked.warnings).toEqual([]);
  });

  it("원문에 없는 근거 문장은 버리고, 하나도 안 남으면 경고한다", () => {
    const checked = checkDraftAgainstResume(
      { ...baseDraft, evidence: ["사용자 만족도를 크게 높였다"] },
      RESUME,
    );
    expect(checked.evidence).toEqual([]);
    expect(checked.warnings.join()).toContain("근거 문장");
  });

  it("근거 문장의 줄바꿈·공백 차이는 무시한다", () => {
    const checked = checkDraftAgainstResume(
      {
        ...baseDraft,
        evidence: ["예약 충돌 문제를   DB unique\n제약으로 해결"],
      },
      RESUME,
    );
    expect(checked.evidence).toHaveLength(1);
  });
});

describe("findSimilarExperience", () => {
  const saved = [
    { id: "1", title: "도서관 좌석 예약 웹" },
    { id: "2", title: "앱" },
  ];

  it("제목이 같거나 포함 관계면 비슷한 경험으로 찾는다", () => {
    expect(findSimilarExperience("동네 도서관 좌석 예약 웹", saved)?.id).toBe(
      "1",
    );
    expect(findSimilarExperience("도서관 좌석예약웹", saved)?.id).toBe("1");
  });

  it("너무 짧은 제목은 포함 관계로 엮지 않는다", () => {
    expect(findSimilarExperience("쇼핑 앱 리뉴얼", saved)).toBeUndefined();
  });
});

describe("parseStoredDrafts", () => {
  it("모양이 다른 jsonb는 빈 목록으로 본다", () => {
    expect(parseStoredDrafts(null)).toEqual([]);
    expect(parseStoredDrafts([{ title: "제목만" }])).toEqual([]);
  });

  it("정상 저장값은 그대로 읽는다", () => {
    const stored = [{ ...baseDraft, warnings: [], status: "pending" }];
    expect(parseStoredDrafts(stored)).toHaveLength(1);
  });
});

describe("findSavedExperience · effectiveDraftStatus", () => {
  const stored = {
    ...baseDraft,
    warnings: [],
    status: "saved" as const,
    experienceId: "exp-1",
  };
  const experiences = [{ id: "exp-1", title: "도서관 좌석 예약 웹" }];

  it("저장한 경험이 남아 있으면 저장함", () => {
    const saved = findSavedExperience(stored, experiences);
    expect(saved?.id).toBe("exp-1");
    expect(effectiveDraftStatus(stored, saved)).toBe("saved");
  });

  it("저장한 경험을 내 경험에서 지웠으면 다시 검토 전", () => {
    const saved = findSavedExperience(stored, []);
    expect(saved).toBeUndefined();
    expect(effectiveDraftStatus(stored, saved)).toBe("pending");
  });

  it("경험 id 없이 저장한 옛 초안은 제목이 비슷한 경험으로 판단", () => {
    const old = { ...stored, experienceId: undefined };
    expect(findSavedExperience(old, experiences)?.id).toBe("exp-1");
    expect(findSavedExperience(old, [])).toBeUndefined();
  });

  it("건너뛴 초안은 그대로 건너뜀", () => {
    const skipped = { ...stored, status: "skipped" as const };
    expect(effectiveDraftStatus(skipped, undefined)).toBe("skipped");
  });
});
