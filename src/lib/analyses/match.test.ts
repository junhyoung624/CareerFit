import { describe, expect, it } from "vitest";
import type { JobAnalysis, MatchResult } from "@/lib/llm/schemas";
import {
  buildRequirements,
  checkMatchResult,
  containsTool,
  experienceToText,
  findQuote,
  isSameMatchInput,
  MATCH_LOGIC_VERSION,
  MATCH_NOTES,
  parseStoredMatch,
  type MatchExperience,
  type MatchRequirement,
  toolGroupsInRequirement,
  type StoredMatch,
} from "./match";
import { createEvidenceChecker } from "@/lib/jobs/analysis";

// 테스트용 가상 경험 (예시 공고·가상 이력서와 다른 내용)
const experiences: MatchExperience[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "도서관 좌석 예약 웹",
    role: "프론트엔드",
    tools: ["React", "TypeScript"],
    work: "React로 좌석 배치도 화면을 만들고 예약 API를 연동했다.",
    problem: null,
    solution: null,
    result: "예약 취소율 20% 감소",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "동아리 홍보 페이지",
    role: null,
    tools: ["Figma"],
    work: "Figma로 홍보 페이지 시안을 그렸다.",
    problem: null,
    solution: null,
    result: null,
  },
];

const requirements: MatchRequirement[] = [
  {
    id: "r1",
    item: "React 개발 경험",
    kind: "required",
    source: "React 개발 경험",
  },
  {
    id: "r2",
    item: "Vue 사용 경험",
    kind: "preferred",
    source: "Vue 사용 경험자 우대",
  },
];

const toolNames = ["React", "Vue", "TypeScript"];

function check(items: MatchResult["items"]) {
  return checkMatchResult({
    result: { items },
    requirements,
    experiences,
    toolNames,
  });
}

const reactConfirmed: MatchResult["items"][number] = {
  requirementId: "r1",
  status: "confirmed",
  evidence: [
    { experienceId: "e1", quote: "React로 좌석 배치도 화면을 만들고" },
  ],
  comment: "React로 화면을 만든 경험이 있습니다.",
};

describe("checkMatchResult", () => {
  it("근거가 맞으면 confirmed를 그대로 두고 경험 번호를 실제 id로 바꾼다", () => {
    const [r1] = check([reactConfirmed]);
    expect(r1.status).toBe("confirmed");
    expect(r1.evidence).toEqual([
      {
        experienceId: experiences[0].id,
        experienceTitle: "도서관 좌석 예약 웹",
        quote: "React로 좌석 배치도 화면을 만들고",
      },
    ]);
    expect(r1.notes).toEqual([]);
    // 요구사항 문장은 AI가 아니라 서버 목록에서 채움
    expect(r1.requirement).toBe("React 개발 경험");
    expect(r1.kind).toBe("required");
  });

  it("근거 없는 confirmed는 needs_check로 내린다", () => {
    const [r1] = check([{ ...reactConfirmed, evidence: [] }]);
    expect(r1.status).toBe("needs_check");
    expect(r1.aiStatus).toBe("confirmed");
    expect(r1.notes).toContain(MATCH_NOTES.noEvidence);
  });

  it("없는 경험 id를 근거로 들면 그 근거를 빼고, 남은 근거가 없으면 needs_check로 내린다", () => {
    const [r1] = check([
      {
        ...reactConfirmed,
        evidence: [
          { experienceId: "e9", quote: "React로 좌석 배치도 화면을 만들고" },
          { experienceId: experiences[0].id, quote: "React" }, // 실제 UUID도 번호가 아니면 모르는 id
        ],
      },
    ]);
    expect(r1.evidence).toEqual([]);
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toContain(MATCH_NOTES.unknownExperience);
  });

  it("없는 경험 id가 섞여 있어도 올바른 근거가 남으면 confirmed를 유지한다", () => {
    const [r1] = check([
      {
        ...reactConfirmed,
        evidence: [
          { experienceId: "e9", quote: "React 실무 3년" },
          ...reactConfirmed.evidence,
        ],
      },
    ]);
    expect(r1.status).toBe("confirmed");
    expect(r1.evidence).toHaveLength(1);
    expect(r1.notes).toEqual([MATCH_NOTES.unknownExperience]);
  });

  it("경험 내용에 없는 인용(지어낸 문장)은 빼고 needs_check로 내린다", () => {
    const [r1] = check([
      {
        ...reactConfirmed,
        evidence: [
          { experienceId: "e1", quote: "React로 대규모 서비스를 운영했다" },
        ],
      },
    ]);
    expect(r1.evidence).toEqual([]);
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toEqual([
      MATCH_NOTES.quoteNotFound,
      MATCH_NOTES.noEvidence,
    ]);
  });

  it("인용은 공백·줄바꿈 차이를 무시한다", () => {
    const [r1] = check([
      {
        ...reactConfirmed,
        evidence: [
          { experienceId: "e1", quote: "React로  좌석 배치도\n화면을 만들고" },
        ],
      },
    ]);
    expect(r1.status).toBe("confirmed");
  });

  it("요구사항의 기술이 근거 경험에 없으면 confirmed를 needs_check로 내린다 (내 경험에 없는 기술)", () => {
    // Vue 요구사항에 React 경험을 근거로 든 경우: 인용은 진짜지만 Vue는 없음
    const [, r2] = check([
      reactConfirmed,
      {
        requirementId: "r2",
        status: "confirmed",
        evidence: [
          { experienceId: "e1", quote: "React로 좌석 배치도 화면을 만들고" },
        ],
        comment: "비슷한 프레임워크 경험이 있습니다.",
      },
    ]);
    expect(r2.status).toBe("needs_check");
    expect(r2.notes).toContain(MATCH_NOTES.toolNotFound(["Vue"]));
  });

  it('요구사항의 기술 중 하나라도 없으면 needs_check로 내린다 ("HTML, CSS, JavaScript" 중 JavaScript 없음)', () => {
    const [r1] = checkMatchResult({
      result: { items: [{ ...reactConfirmed, requirementId: "r1" }] },
      requirements: [
        {
          id: "r1",
          item: "React, Vue 사용 경험",
          kind: "required",
          source: "React, Vue 사용 경험",
        },
      ],
      experiences,
      toolNames,
    });
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toEqual([MATCH_NOTES.toolNotFound(["Vue"])]);
  });

  it("기술은 근거로 든 경험의 다른 칸(기술·도구)에 있어도 인정한다", () => {
    const [r1] = checkMatchResult({
      result: {
        items: [
          {
            requirementId: "r1",
            status: "confirmed",
            evidence: [{ experienceId: "e1", quote: "예약 API를 연동했다" }],
            comment: "",
          },
        ],
      },
      requirements: [
        {
          id: "r1",
          item: "TypeScript 사용 경험",
          kind: "required",
          source: "TypeScript",
        },
      ],
      experiences,
      toolNames,
    });
    expect(r1.status).toBe("confirmed");
  });

  it("AI가 빠뜨린 요구사항은 missing으로 채우고, 목록에 없는 번호는 버린다", () => {
    const result = check([
      reactConfirmed,
      {
        requirementId: "r99",
        status: "confirmed",
        evidence: [],
        comment: "지어낸 요구사항",
      },
    ]);
    expect(result.map((item) => item.requirementId)).toEqual(["r1", "r2"]);
    expect(result[1]).toMatchObject({
      status: "missing",
      aiStatus: null,
      notes: [MATCH_NOTES.aiSkipped],
    });
  });

  it("같은 요구사항이 두 번 오면 처음 것만 쓴다", () => {
    const [r1] = check([
      reactConfirmed,
      { ...reactConfirmed, status: "missing" },
    ]);
    expect(r1.status).toBe("confirmed");
  });

  it("missing·needs_check는 그대로 둔다", () => {
    const [r1, r2] = check([
      { ...reactConfirmed, status: "needs_check" },
      { requirementId: "r2", status: "missing", evidence: [], comment: "" },
    ]);
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toEqual([]);
    expect(r2.status).toBe("missing");
  });
});

describe("checkMatchResult · W3-5 실제 공고 점검에서 나온 사례", () => {
  const exp: MatchExperience = {
    id: "33333333-3333-4333-8333-333333333333",
    title: "영화 리뷰 사이트",
    role: "프론트엔드",
    tools: ["React", "TypeScript", "Zustand", "OMDb API"],
    work: "영화 목록과 리뷰 작성 화면을 만들었다.",
    problem: "AI가 만든 장르 데이터 일부가 실제 영화와 맞지 않았다.",
    solution: "화면에서 직접 대조해 틀린 장르를 찾아 규칙을 고쳤다.",
    result: null,
  };
  const run = (
    requirement: Omit<MatchRequirement, "id" | "kind">,
    evidence: MatchResult["items"][number]["evidence"],
    names: string[] = ["React", "Vue", "TypeScript", "Zustand", "OMDb API"],
  ) =>
    checkMatchResult({
      result: {
        items: [
          { requirementId: "r1", status: "confirmed", evidence, comment: "" },
        ],
      },
      requirements: [{ id: "r1", kind: "required", ...requirement }],
      experiences: [exp],
      toolNames: names,
    })[0];

  it("문제·해결 과정 칸을 이어 붙인 인용도 문장마다 경험에 있으면 인정한다", () => {
    const r1 = run(
      {
        item: "AI의 부정확한 결과를 발견하고 개선한 경험",
        source: "AI의 부정확한 결과를 발견하고 개선한 경험",
      },
      [
        {
          experienceId: "e1",
          quote:
            "AI가 만든 장르 데이터 일부가 실제 영화와 맞지 않았다. 화면에서 직접 대조해 틀린 장르를 찾아 규칙을 고쳤다.",
        },
      ],
    );
    expect(r1.status).toBe("confirmed");
    expect(r1.notes).toEqual([]);
    expect(r1.evidence[0].quote).toBe(
      "AI가 만든 장르 데이터 일부가 실제 영화와 맞지 않았다. … 화면에서 직접 대조해 틀린 장르를 찾아 규칙을 고쳤다.",
    );
  });

  it('"Vue 또는 React"는 React만 있어도 confirmed를 유지한다', () => {
    const r1 = run(
      {
        item: "Vue 또는 React와 TypeScript 활용 경험",
        source: "Vue 또는 React와 TypeScript로 웹 기능을 구현한 경험",
      },
      [{ experienceId: "e1", quote: "영화 목록과 리뷰 작성 화면을 만들었다." }],
    );
    expect(r1.status).toBe("confirmed");
  });

  it('"Vue/React 및 TypeScript"에서 TypeScript가 없으면 여전히 내린다', () => {
    const r1 = checkMatchResult({
      result: {
        items: [
          {
            requirementId: "r1",
            status: "confirmed",
            evidence: [
              {
                experienceId: "e1",
                quote: "React로 좌석 배치도 화면을 만들고",
              },
            ],
            comment: "",
          },
        ],
      },
      requirements: [
        {
          id: "r1",
          kind: "required",
          item: "Vue/React 및 TypeScript 활용",
          source: "",
        },
      ],
      experiences: [{ ...experiences[0], tools: ["React"] }],
      toolNames,
    })[0];
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toEqual([MATCH_NOTES.toolNotFound(["TypeScript"])]);
  });

  it("기술 이름이 없는 요구사항에 근거가 기술·도구 목록뿐이면 needs_check로 내린다", () => {
    const r1 = run(
      {
        item: "API 연동·상태 관리 방식 이해·설명",
        source: "API 연동, 상태 관리 방식을 이해하고 설명할 수 있는 분",
      },
      [{ experienceId: "e1", quote: "Zustand, OMDb API" }],
    );
    expect(r1.status).toBe("needs_check");
    expect(r1.notes).toEqual([MATCH_NOTES.toolListOnly]);
  });

  it("기술 요구사항이면 기술·도구 목록 근거로도 confirmed를 유지한다", () => {
    const r1 = run({ item: "Zustand 사용 경험", source: "Zustand 사용 경험" }, [
      { experienceId: "e1", quote: "Zustand, OMDb API" },
    ]);
    expect(r1.status).toBe("confirmed");
  });

  it('"AI 코딩 도구"처럼 종류를 가리키는 말은 기술 검사에서 뺀다', () => {
    const r1 = run(
      {
        item: "AI 코딩 도구로 문제 해결",
        source: "AI 코딩 도구로 문제를 해결한 경험",
      },
      [
        {
          experienceId: "e1",
          quote: "화면에서 직접 대조해 틀린 장르를 찾아 규칙을 고쳤다.",
        },
      ],
      ["AI 코딩 도구"],
    );
    expect(r1.status).toBe("confirmed");
  });
});

describe("toolGroupsInRequirement", () => {
  const names = [
    "HTML5",
    "CSS3",
    "JavaScript",
    "TypeScript",
    "Vue",
    "React",
    "Next.js",
  ];

  it("쉼표 나열은 모두 필요, 또는·/는 하나만 있으면 되는 묶음", () => {
    expect(
      toolGroupsInRequirement(
        "HTML5, CSS3, JavaScript/TypeScript 활용 웹 UI 개발",
        names,
      ),
    ).toEqual([["HTML5"], ["CSS3"], ["JavaScript", "TypeScript"]]);
    expect(
      toolGroupsInRequirement("Vue 또는 React와 TypeScript", names),
    ).toEqual([["Vue", "React"], ["TypeScript"]]);
  });

  it('"등"이 붙은 나열은 하나만 있으면 된다', () => {
    expect(
      toolGroupsInRequirement(
        "Vue, React 등 프론트엔드 프레임워크 기본 이해",
        names,
      ),
    ).toEqual([["Vue", "React"]]);
    expect(
      toolGroupsInRequirement("React, Next.js 등 활용 프로젝트 경험", names),
    ).toEqual([["React", "Next.js"]]);
  });
});

describe("findQuote", () => {
  const hasQuote = createEvidenceChecker(
    "문제: 첫 문장입니다.\n해결 과정: 둘째 문장입니다.",
  );

  it("그대로 있으면 그대로 돌려준다", () => {
    expect(findQuote(hasQuote, "첫 문장입니다.")).toBe("첫 문장입니다.");
  });

  it("한 문장이라도 없으면 null (지어낸 문장이 섞이지 않게)", () => {
    expect(findQuote(hasQuote, "첫 문장입니다. 지어낸 문장입니다.")).toBeNull();
  });

  it("너무 짧은 조각이 있으면 null", () => {
    expect(findQuote(hasQuote, "첫 문장입니다. 둘.")).toBeNull();
  });
});

describe("containsTool", () => {
  it("표기 차이는 무시한다", () => {
    expect(containsTool("NextJS로 개발", "Next.js")).toBe(true);
    expect(containsTool("next js 사용", "Next.js")).toBe(true);
    expect(containsTool("Google  Analytics 4 설정", "Google Analytics")).toBe(
      true,
    );
  });

  it("영문은 단어 경계를 본다 (Java ≠ JavaScript)", () => {
    expect(containsTool("JavaScript 개발", "Java")).toBe(false);
    expect(containsTool("Java, Spring 개발", "Java")).toBe(true);
  });

  it("한글 이름은 조사가 붙어도 찾는다", () => {
    expect(containsTool("피그마를 사용해", "피그마")).toBe(true);
  });

  it("1글자 이름은 판단하지 않는다", () => {
    expect(containsTool("C 언어", "C")).toBeNull();
  });
});

describe("buildRequirements", () => {
  it("필수 → 우대 순서로 r1, r2… 번호를 붙인다", () => {
    const analysis: JobAnalysis = {
      mainTasks: [{ item: "웹 개발", evidence: "웹 개발" }],
      requiredSkills: [{ item: "React 경험", evidence: "React 경험 필수" }],
      preferredSkills: [{ item: "Vue 경험", evidence: "Vue 경험 우대" }],
      tools: [],
      experience: { level: "any", minYears: null, evidence: null },
    };
    expect(buildRequirements(analysis)).toEqual([
      {
        id: "r1",
        item: "React 경험",
        kind: "required",
        source: "React 경험 필수",
      },
      {
        id: "r2",
        item: "Vue 경험",
        kind: "preferred",
        source: "Vue 경험 우대",
      },
    ]);
  });
});

describe("experienceToText", () => {
  it("빈 칸은 빼고 라벨을 붙인다", () => {
    expect(experienceToText(experiences[1])).toBe(
      "경험명: 동아리 홍보 페이지\n기술·도구: Figma\n한 일: Figma로 홍보 페이지 시안을 그렸다.",
    );
  });
});

describe("parseStoredMatch", () => {
  it("모양이 다르면 null", () => {
    expect(parseStoredMatch(null)).toBeNull();
    expect(parseStoredMatch({ version: 2 })).toBeNull();
  });
});

describe("isSameMatchInput", () => {
  const previous: StoredMatch = {
    version: 1,
    logicVersion: MATCH_LOGIC_VERSION,
    items: [],
    experiences: [
      { id: "a", title: "경험 A", updatedAt: "2026-12-08T01:00:00+00:00" },
      { id: "b", title: "경험 B", updatedAt: "2026-12-08T02:00:00+00:00" },
    ],
    model: "test-model",
    jobAnalyzedAt: "2026-12-08T00:00:00.000Z",
    matchedAt: "2026-12-08T03:00:00.000Z",
  };
  const current = {
    jobAnalyzedAt: "2026-12-08T00:00:00.000Z",
    // 순서가 달라도 같은 입력
    experiences: [
      { id: "b", updatedAt: "2026-12-08T02:00:00+00:00" },
      { id: "a", updatedAt: "2026-12-08T01:00:00+00:00" },
    ],
  };

  it("공고 분석·경험이 그대로면 같다", () => {
    expect(isSameMatchInput(previous, current)).toBe(true);
  });

  it("공고를 다시 분석했으면 다르다", () => {
    expect(
      isSameMatchInput(previous, {
        ...current,
        jobAnalyzedAt: "2026-12-09T00:00:00.000Z",
      }),
    ).toBe(false);
  });

  it("경험을 수정했으면 다르다", () => {
    expect(
      isSameMatchInput(previous, {
        ...current,
        experiences: [
          { id: "a", updatedAt: "2026-12-09T00:00:00+00:00" },
          { id: "b", updatedAt: "2026-12-08T02:00:00+00:00" },
        ],
      }),
    ).toBe(false);
  });

  it("경험을 추가하거나 지웠으면 다르다", () => {
    expect(
      isSameMatchInput(previous, {
        ...current,
        experiences: [...current.experiences, { id: "c", updatedAt: "x" }],
      }),
    ).toBe(false);
    expect(
      isSameMatchInput(previous, {
        ...current,
        experiences: [current.experiences[0]],
      }),
    ).toBe(false);
  });

  it("매칭 방식 버전이 다르거나 수정 시각이 없는 옛 결과면 다르다 (새로 매칭)", () => {
    expect(
      isSameMatchInput({ ...previous, logicVersion: undefined }, current),
    ).toBe(false);
    expect(
      isSameMatchInput(
        {
          ...previous,
          experiences: previous.experiences.map(({ id, title }) => ({
            id,
            title,
          })),
        },
        current,
      ),
    ).toBe(false);
  });
});
