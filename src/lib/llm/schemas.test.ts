import { describe, expect, it } from "vitest";
import { jobAnalysisSchema, matchResultSchema } from "./schemas";

const validJobAnalysis = {
  mainTasks: [
    {
      item: "웹 프론트엔드 개발",
      evidence: "React 기반 웹 서비스 프론트엔드 개발",
    },
  ],
  requiredSkills: [
    {
      item: "React 실무 2년 이상",
      evidence: "React 실무 경력 2년 이상",
    },
  ],
  preferredSkills: [],
  tools: [{ item: "TypeScript", evidence: "TypeScript 사용 경험" }],
  experience: {
    level: "experienced",
    minYears: 2,
    evidence: "React 실무 경력 2년 이상",
  },
};

const validMatchResult = {
  items: [
    {
      requirement: "React 실무 2년 이상",
      kind: "required",
      status: "confirmed",
      evidence: [{ experienceId: "exp-1", quote: "React로 관리자 화면 개발" }],
      comment: "React 경험이 확인됩니다.",
    },
    {
      requirement: "GraphQL 경험",
      kind: "preferred",
      status: "missing",
      evidence: [],
      comment: "등록된 경험에서 찾지 못했습니다.",
    },
  ],
};

describe("jobAnalysisSchema", () => {
  it("정상 JSON은 통과한다", () => {
    expect(jobAnalysisSchema.safeParse(validJobAnalysis).success).toBe(true);
  });

  it("경력 언급이 없는 공고(unspecified + null)도 통과한다", () => {
    const data = {
      ...validJobAnalysis,
      experience: { level: "unspecified", minYears: null, evidence: null },
    };
    expect(jobAnalysisSchema.safeParse(data).success).toBe(true);
  });

  it("필드가 빠지면 거부한다", () => {
    const withoutTools: Partial<typeof validJobAnalysis> = {
      ...validJobAnalysis,
    };
    delete withoutTools.tools;
    expect(jobAnalysisSchema.safeParse(withoutTools).success).toBe(false);
  });

  it("근거 문장(evidence)이 빠지거나 비어 있으면 거부한다", () => {
    const noEvidence = {
      ...validJobAnalysis,
      requiredSkills: [{ item: "React 실무 2년 이상" }],
    };
    const emptyEvidence = {
      ...validJobAnalysis,
      requiredSkills: [{ item: "React 실무 2년 이상", evidence: "   " }],
    };
    expect(jobAnalysisSchema.safeParse(noEvidence).success).toBe(false);
    expect(jobAnalysisSchema.safeParse(emptyEvidence).success).toBe(false);
  });

  it("정해지지 않은 경력 level과 음수 연차는 거부한다", () => {
    const wrongLevel = {
      ...validJobAnalysis,
      experience: { ...validJobAnalysis.experience, level: "senior" },
    };
    const negativeYears = {
      ...validJobAnalysis,
      experience: { ...validJobAnalysis.experience, minYears: -1 },
    };
    expect(jobAnalysisSchema.safeParse(wrongLevel).success).toBe(false);
    expect(jobAnalysisSchema.safeParse(negativeYears).success).toBe(false);
  });
});

describe("matchResultSchema", () => {
  it("정상 JSON은 통과한다", () => {
    expect(matchResultSchema.safeParse(validMatchResult).success).toBe(true);
  });

  it("잘못된 status는 거부한다", () => {
    const data = {
      items: [{ ...validMatchResult.items[0], status: "maybe" }],
    };
    expect(matchResultSchema.safeParse(data).success).toBe(false);
  });

  it("필드가 빠지면 거부한다", () => {
    const withoutComment: Partial<(typeof validMatchResult.items)[number]> = {
      ...validMatchResult.items[0],
    };
    delete withoutComment.comment;
    expect(
      matchResultSchema.safeParse({ items: [withoutComment] }).success,
    ).toBe(false);
  });

  it("근거 없는 confirmed는 스키마에서 통과시킨다 (W3-3 후처리에서 needs_check로 내림)", () => {
    const data = {
      items: [{ ...validMatchResult.items[0], evidence: [] }],
    };
    expect(matchResultSchema.safeParse(data).success).toBe(true);
  });
});
