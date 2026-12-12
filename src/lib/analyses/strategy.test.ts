import { describe, expect, it } from "vitest";
import type { StrategyResult } from "@/lib/llm/schemas";
import {
  parseStrategySection,
  checkStrategyResult,
  COVER_LETTER_MAX,
  planStrategyTargets,
  findLevelUpWords,
  isCurrentStrategy,
  isEmptyStrategy,
  parseStoredStrategy,
  STRATEGY_LIMITS,
  STRATEGY_LOGIC_VERSION,
  STRATEGY_NOTES,
  strategyItemToText,
  SUPPLEMENTS_MAX,
  type StoredStrategy,
  type StrategyItem,
} from "./strategy";

// 테스트용 가상 경험 (AI에게 보낸 순서: e1, e2)
const experiences = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "도서관 좌석 예약 웹",
    text: "경험명: 도서관 좌석 예약 웹\n역할: 프론트엔드\n한 일: React로 좌석 배치도 화면을 만들었다.",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "동아리 홍보 페이지",
    text: "경험명: 동아리 홍보 페이지\n역할: 홍보 페이지 제작 주도",
  },
];
/** 저장되는 경험 모양 (id·제목만) */
const ref = (index: number) => ({
  id: experiences[index].id,
  title: experiences[index].title,
});

const matchItems = [
  {
    requirementId: "r1",
    kind: "required" as const,
    status: "confirmed" as const,
    evidence: [{ experienceId: experiences[0].id }],
  },
  {
    requirementId: "r2",
    kind: "preferred" as const,
    status: "needs_check" as const,
    evidence: [{ experienceId: experiences[1].id }],
  },
  {
    requirementId: "r3",
    kind: "required" as const,
    status: "missing" as const,
    evidence: [],
  },
];

/** 자기소개서를 안 만든 테스트에서 붙는 안내 (대상: 경험 2개 모두) */
const coverNote = STRATEGY_NOTES.coverLetterMissing([
  "도서관 좌석 예약 웹",
  "동아리 홍보 페이지",
]);

const empty: StrategyResult = {
  resumePoints: [],
  portfolio: [],
  coverLetterTopics: [],
  interviewQuestions: [],
  supplements: [],
};

function check(result: Partial<StrategyResult>) {
  return checkStrategyResult({
    result: { ...empty, ...result },
    experiences,
    matchItems,
  });
}

const resumePoint = (
  overrides: Partial<StrategyResult["resumePoints"][number]> = {},
) => ({
  point: "React로 예약 화면 구현",
  reason: "공고에서 React 경험을 꼭 필요하다고 해서",
  example: "React로 도서관 좌석 배치도 화면 개발",
  experienceIds: ["e1"],
  requirementIds: ["r1"],
  ...overrides,
});

describe("checkStrategyResult", () => {
  it("경험 번호를 실제 경험으로 바꾸고, 없는 번호·요구사항은 버린다", () => {
    const checked = check({
      resumePoints: [
        resumePoint({
          experienceIds: ["e1", "e9", "e1"],
          requirementIds: ["r1", "r99", "r1"],
        }),
      ],
    });
    expect(checked.resumePoints).toEqual([
      {
        title: "React로 예약 화면 구현",
        detail: "공고에서 React 경험을 꼭 필요하다고 해서",
        body: "React로 도서관 좌석 배치도 화면 개발",
        steps: [],
        experiences: [ref(0)],
        requirementIds: ["r1"],
        gap: false,
        warnings: [],
      },
    ]);
    expect(checked.notes).toEqual([coverNote]);
  });

  it("근거 경험이 남지 않은 항목은 버리고 개수를 알린다", () => {
    const checked = check({
      resumePoints: [resumePoint({ experienceIds: ["e9"] })],
      coverLetterTopics: [
        {
          topic: "근거 없는 소재",
          situation: "상황",
          action: "",
          closing: "",
          experienceIds: [],
          requirementIds: [],
        },
      ],
    });
    expect(checked.resumePoints).toEqual([]);
    expect(checked.coverLetterTopics).toEqual([]);
    expect(checked.notes).toEqual([coverNote, STRATEGY_NOTES.dropped(2)]);
  });

  it("포트폴리오는 같은 경험을 한 번만 (앞 순위 유지), 보여줄 것은 steps로", () => {
    const portfolioItem = (experienceId: string, reason: string) => ({
      experienceId,
      reason,
      showcase: [`${reason} 화면`],
      requirementIds: [],
    });
    const checked = check({
      portfolio: [
        portfolioItem("e2", "첫째"),
        portfolioItem("e1", "둘째"),
        portfolioItem("e2", "중복"),
        portfolioItem("e7", "없는 경험"),
      ],
    });
    // 순서는 AI가 준 순서가 아니라 서버 순위 (e1: 필수 확인됨 3점 > e2: 확인 필요 1점)
    expect(checked.portfolio.map((p) => [p.title, p.detail, p.steps])).toEqual([
      ["도서관 좌석 예약 웹", "둘째", ["둘째 화면"]],
      ["동아리 홍보 페이지", "첫째", ["첫째 화면"]],
    ]);
    // 중복은 버린 개수에 세지 않고, 없는 경험만 셈
    expect(checked.notes).toEqual([coverNote, STRATEGY_NOTES.dropped(1)]);
  });

  it("자기소개서 세 문단을 이어 body로", () => {
    const checked = check({
      coverLetterTopics: [
        {
          topic: "좌석 예약 화면",
          situation: "첫 문단",
          action: "",
          closing: "마지막 문단 [결과를 적어 주세요]",
          experienceIds: ["e1"],
          requirementIds: ["r1"],
        },
      ],
    });
    // 빈 문단은 빼고 빈 줄로 이음
    expect(checked.coverLetterTopics[0].body).toBe(
      "첫 문단\n\n마지막 문단 [결과를 적어 주세요]",
    );
  });

  describe("면접 질문", () => {
    const question = {
      question: "Vue를 써 본 경험이 있다면 말씀해 주세요.",
      intent: "Vue를 써 봤는지",
      answerSteps: ["써 본 적이 있는지 말하기", "배울 계획 말하기"],
    };

    it("경험 없는 질문은 확인 필요·정보 부족 요구사항에 연결되면 gap으로 남긴다", () => {
      const checked = check({
        interviewQuestions: [
          { ...question, experienceIds: [], requirementIds: ["r2"] },
          { ...question, experienceIds: [], requirementIds: ["r3"] },
        ],
      });
      expect(checked.interviewQuestions).toHaveLength(2);
      expect(checked.interviewQuestions.every((q) => q.gap)).toBe(true);
      expect(checked.interviewQuestions[0].steps).toEqual(question.answerSteps);
    });

    it("답변 순서 앞의 번호는 뗀다", () => {
      const checked = check({
        interviewQuestions: [
          {
            ...question,
            answerSteps: ["1. 맡은 일 말하기", "2) 만든 방법 말하기"],
            experienceIds: ["e1"],
            requirementIds: [],
          },
        ],
      });
      expect(checked.interviewQuestions[0].steps).toEqual([
        "맡은 일 말하기",
        "만든 방법 말하기",
      ]);
    });

    it("경험도 없고 보완 요구사항에도 연결되지 않은 질문은 버린다", () => {
      const checked = check({
        interviewQuestions: [
          // 확인됨 요구사항만 연결
          { ...question, experienceIds: [], requirementIds: ["r1"] },
          // 없는 요구사항
          { ...question, experienceIds: [], requirementIds: ["r99"] },
          // 아무것도 없음
          { ...question, experienceIds: ["e9"], requirementIds: [] },
        ],
      });
      expect(checked.interviewQuestions).toEqual([]);
      expect(checked.notes).toEqual([coverNote, STRATEGY_NOTES.dropped(3)]);
    });

    it("보완 질문의 경험은 매칭 근거 경험만 남긴다", () => {
      const checked = check({
        interviewQuestions: [
          // r2의 매칭 근거는 e2뿐 → e1 연결은 뺌
          { ...question, experienceIds: ["e1", "e2"], requirementIds: ["r2"] },
          // r3(정보 부족)은 근거가 없음 → 경험 연결을 모두 빼고 gap
          { ...question, experienceIds: ["e1"], requirementIds: ["r3"] },
          // 확인됨 요구사항이 섞이면 경험 질문으로 보고 그대로
          {
            ...question,
            experienceIds: ["e1"],
            requirementIds: ["r1", "r3"],
          },
        ],
      });
      expect(checked.interviewQuestions.map((q) => q.experiences)).toEqual([
        [ref(1)],
        [],
        [ref(0)],
      ]);
      expect(checked.interviewQuestions.map((q) => q.gap)).toEqual([
        false,
        true,
        false,
      ]);
      expect(checked.notes).toEqual([
        coverNote,
        STRATEGY_NOTES.gapLinkRemoved(2),
      ]);
    });
  });

  it("근거 경험에 없는 수준 단어는 경고한다 (근거 경험에 있으면 그대로)", () => {
    const checked = check({
      coverLetterTopics: [
        {
          topic: "좌석 예약 화면",
          situation: "좌석 배치도 개발을 주도했습니다.",
          action: "",
          closing: "전문성을 키웠습니다.",
          experienceIds: ["e1"],
          requirementIds: [],
        },
        {
          topic: "홍보 페이지",
          situation: "홍보 페이지 제작을 주도했습니다.",
          action: "",
          closing: "",
          experienceIds: ["e2"],
          requirementIds: [],
        },
      ],
    });
    expect(checked.coverLetterTopics.map((t) => t.warnings)).toEqual([
      [STRATEGY_NOTES.levelWord(["주도", "전문"])],
      [],
    ]);
  });

  it("[대괄호 빈칸] 안의 수준 단어는 경고하지 않는다", () => {
    expect(
      findLevelUpWords("화면을 만들었습니다. [주도한 부분이 있다면 적기]", [
        "화면을 만들었다",
      ]),
    ).toEqual([]);
  });

  it("경험 보충 안내: 없는 경험·중복은 버리고 개수를 제한한다", () => {
    const supplement = (
      experienceId: string,
      field: "work" | "problem" | "solution" | "result",
    ) => ({ experienceId, field, suggestion: `${field}를 적어 주세요` });
    const checked = check({
      supplements: [
        supplement("e1", "result"),
        supplement("e1", "result"),
        supplement("e9", "problem"),
        supplement("e2", "problem"),
        supplement("e1", "problem"),
        supplement("e2", "solution"),
        supplement("e2", "result"),
      ],
    });
    expect(checked.supplements).toHaveLength(SUPPLEMENTS_MAX);
    expect(checked.supplements[0]).toEqual({
      experienceId: experiences[0].id,
      experienceTitle: "도서관 좌석 예약 웹",
      field: "result",
      suggestion: "result를 적어 주세요",
    });
    expect(checked.supplements.map((s) => s.field)).toEqual([
      "result",
      "problem",
      "problem",
      "solution",
    ]);
  });

  describe("자기소개서는 경험마다 하나씩", () => {
    const cover = (experienceIds: string[], topic: string) => ({
      topic,
      situation: `${topic} 상황`,
      action: "",
      closing: "",
      experienceIds,
      requirementIds: [],
    });

    it("서버 순위대로, 같은 경험으로 두 번 쓴 초안은 하나만", () => {
      const checked = check({
        coverLetterTopics: [
          cover(["e2"], "홍보"),
          cover(["e1"], "좌석"),
          cover(["e1"], "좌석 두 번째"),
        ],
      });
      expect(checked.coverLetterTopics.map((t) => t.title)).toEqual([
        "좌석",
        "홍보",
      ]);
      expect(checked.notes).toEqual([]);
    });

    it("빠진 경험은 안내하고, 여러 경험을 든 초안은 첫 대상 경험의 초안으로 본다", () => {
      const checked = check({
        coverLetterTopics: [cover(["e9", "e2", "e1"], "홍보와 좌석")],
      });
      expect(checked.coverLetterTopics[0].experiences).toEqual([ref(1)]);
      expect(checked.notes).toEqual([
        STRATEGY_NOTES.coverLetterMissing(["도서관 좌석 예약 웹"]),
      ]);
    });
  });

  it("영역마다 개수를 제한한다", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      resumePoint({ point: `강조 ${i}` }),
    );
    const checked = check({ resumePoints: many });
    expect(checked.resumePoints).toHaveLength(STRATEGY_LIMITS.resumePoints);
    expect(checked.resumePoints[0].title).toBe("강조 0");
  });
});

describe("planStrategyTargets", () => {
  const ids = ["a", "b", "c", "d"];
  const item = (
    kind: "required" | "preferred",
    status: "confirmed" | "needs_check" | "missing",
    experienceIds: string[],
  ) => ({
    requirementId: `${kind}-${status}-${experienceIds.join()}`,
    kind,
    status,
    evidence: experienceIds.map((experienceId) => ({ experienceId })),
  });

  it("점수 순(필수 확인됨 3 · 우대 확인됨 2 · 확인 필요 1), 같으면 원래 순서", () => {
    const targets = planStrategyTargets(ids, [
      item("preferred", "confirmed", ["c"]), // c: 2
      item("required", "confirmed", ["d", "d"]), // d: 3 (같은 요구사항의 인용은 한 번만)
      item("required", "needs_check", ["b", "c"]), // b: 1, c: 3
      item("required", "missing", ["a"]), // a: 0
    ]);
    // c(3)와 d(3)는 점수가 같아 원래 순서(c가 앞)
    expect(targets.coverLetter).toEqual(["c", "d", "b", "a"]);
    // 포트폴리오는 점수 있는 경험만
    expect(targets.portfolio).toEqual(["c", "d", "b"]);
  });

  it("자기소개서는 최대 COVER_LETTER_MAX개", () => {
    const many = Array.from({ length: 8 }, (_, i) => `x${i}`);
    expect(planStrategyTargets(many, []).coverLetter).toHaveLength(
      COVER_LETTER_MAX,
    );
    expect(planStrategyTargets(many, []).portfolio).toEqual([]);
  });
});

describe("저장 모양", () => {
  const strategy: StoredStrategy = {
    version: 2,
    logicVersion: STRATEGY_LOGIC_VERSION,
    resumePoints: [],
    portfolio: [],
    coverLetterTopics: [],
    interviewQuestions: [
      {
        title: "질문",
        detail: "의도",
        body: "",
        steps: ["준비"],
        experiences: [],
        requirementIds: ["r2"],
        gap: true,
        warnings: [],
      },
    ],
    supplements: [],
    notes: [],
    model: "test-model",
    createdAt: "2026-12-11T00:00:00.000Z",
  };

  it("매칭 결과 안의 strategy를 꺼낸다 (없거나 모양이 다르면 null)", () => {
    expect(parseStoredStrategy({ items: [], strategy })).toEqual(strategy);
    expect(parseStoredStrategy({ items: [] })).toBeNull();
    expect(parseStoredStrategy(null)).toBeNull();
    // 첫 버전(version 1) 전략은 읽지 않음 → "아직 없음"으로 보고 다시 만들기
    expect(
      parseStoredStrategy({ strategy: { ...strategy, version: 1 } }),
    ).toBeNull();
  });

  it("방식 버전이 다르면 지금 전략이 아니다", () => {
    expect(isCurrentStrategy(strategy)).toBe(true);
    expect(isCurrentStrategy({ ...strategy, logicVersion: 1 })).toBe(false);
    expect(isCurrentStrategy(null)).toBe(false);
  });

  it("모든 영역이 비었는지", () => {
    expect(isEmptyStrategy(strategy)).toBe(false);
    expect(isEmptyStrategy({ ...strategy, interviewQuestions: [] })).toBe(true);
  });
});

describe("strategyItemToText (복사용: 바로 붙여 넣는 부분만)", () => {
  const item = (overrides: Partial<StrategyItem>): StrategyItem => ({
    title: "제목",
    detail: "이유",
    body: "",
    steps: [],
    experiences: [ref(0)],
    requirementIds: [],
    gap: false,
    warnings: [],
    ...overrides,
  });

  it("이력서는 문장 예시만", () => {
    expect(
      strategyItemToText(
        "resumePoints",
        item({ body: "React로 좌석 배치도 화면 개발" }),
      ),
    ).toBe("React로 좌석 배치도 화면 개발");
  });

  it("자기소개서는 소재 + 초안", () => {
    expect(
      strategyItemToText(
        "coverLetterTopics",
        item({ title: "좌석 예약", body: "첫 문단\n\n둘째 문단" }),
      ),
    ).toBe("좌석 예약\n\n첫 문단\n\n둘째 문단");
  });

  it("포트폴리오는 경험명 + 보여줄 것", () => {
    expect(
      strategyItemToText(
        "portfolio",
        item({
          title: "도서관 좌석 예약 웹",
          steps: ["배치도 화면", "예약 흐름"],
        }),
      ),
    ).toBe("도서관 좌석 예약 웹\n- 배치도 화면\n- 예약 흐름");
  });

  it("면접은 질문 + 답변 순서", () => {
    expect(
      strategyItemToText(
        "interviewQuestions",
        item({ title: "어떻게 만들었나요?", steps: ["맡은 일", "만든 방법"] }),
      ),
    ).toBe("Q. 어떻게 만들었나요?\n1. 맡은 일\n2. 만든 방법");
  });
});

describe("parseStrategySection (지원 전략 안의 탭 주소)", () => {
  it("주소 이름 → 영역, 모르는 값·여러 값이면 첫 탭(이력서)", () => {
    expect(parseStrategySection("cover-letter")).toBe("coverLetterTopics");
    expect(parseStrategySection("interview")).toBe("interviewQuestions");
    expect(parseStrategySection(undefined)).toBe("resumePoints");
    expect(parseStrategySection("nope")).toBe("resumePoints");
    expect(parseStrategySection(["portfolio", "resume"])).toBe("resumePoints");
  });
});
