import { z } from "zod";
import {
  SUPPLEMENT_FIELDS,
  type StrategyResult,
  type SupplementField,
} from "@/lib/llm/schemas";
import type { MatchStatus } from "@/types/match";
import type { CheckedMatchItem } from "./match";

/**
 * 지원 전략 (W4-1): AI 응답 후처리 · 저장 모양 · 복사용 글.
 *
 * 매칭 결과(요구사항별 판정·근거)와 경험을 바탕으로 AI가 만듭니다:
 * 이력서 강조 포인트 · 포트폴리오 우선순위 · 자기소개서 소재·초안 · 예상 면접 질문 + 경험 보충 안내.
 *
 * 완료 기준 "전략 항목마다 어떤 경험에서 나왔는지 표시"를 코드로 보장합니다:
 *   1) 없는 경험 번호·요구사항 번호는 버림
 *   2) 근거 경험이 하나도 남지 않은 항목은 버림
 *      예외) 면접 질문은 "확인 필요"·"정보 부족" 요구사항에 연결되어 있으면 경험 없이도 남김
 *            → 화면에 "관련 경험 없음 · 준비 필요"로 표시 (gap)
 *   2-1) "확인 필요"·"정보 부족" 요구사항만 묻는 면접 질문(보완 질문)의 경험은
 *        매칭에서 그 요구사항의 근거로 나온 경험만 남김
 *        (측정: AI가 "디자인 시스템 경험" 질문에 관계없는 개발 경험을 붙여, 경험이 있는 것처럼 보였음)
 *   2-2) 이력서·포트폴리오·자기소개서 글에 근거 경험에 없는 수준 단어("주도", "전문" 등)가 있으면 경고
 *        (측정: 경험에 없는 "작업을 주도했습니다"가 자기소개서 구성에 들어감. 지우지 않고 사용자가 확인하게 함)
 *   3) 포트폴리오는 같은 경험을 한 번만
 *   4) 영역마다 개수 제한
 *   5) 자기소개서·포트폴리오의 대상 경험과 순서는 서버가 정함 (planStrategyTargets)
 *      AI에게 맡겼더니 같은 경험 3개로도 자기소개서가 1개였다 2개였다 바뀌었음 (사용자 의견)
 *      → 자기소개서: 매칭에 쓴 경험마다 하나씩(최대 5개) · 포트폴리오: 매칭 근거가 있는 경험만, 점수 순
 *
 * DB를 쓰지 않는 순수 함수라 테스트하기 쉽고, 화면에서도 쓰므로 server-only가 아닙니다.
 */

export const STRATEGY_SECTIONS = [
  "resumePoints",
  "portfolio",
  "coverLetterTopics",
  "interviewQuestions",
] as const;
export type StrategySection = (typeof STRATEGY_SECTIONS)[number];

export const STRATEGY_SECTION_LABEL: Record<StrategySection, string> = {
  resumePoints: "이력서 강조 포인트",
  portfolio: "포트폴리오 우선순위",
  coverLetterTopics: "자기소개서",
  interviewQuestions: "예상 면접 질문",
};

/** 지원 전략 안의 탭 이름 (주소 ?section=…에 쓰는 짧은 이름) */
export const STRATEGY_SECTION_SLUG: Record<StrategySection, string> = {
  resumePoints: "resume",
  portfolio: "portfolio",
  coverLetterTopics: "cover-letter",
  interviewQuestions: "interview",
};

/** 탭에 쓰는 짧은 이름 (375px 화면에서 한 줄에 들어가게) */
export const STRATEGY_SECTION_TAB_LABEL: Record<StrategySection, string> = {
  resumePoints: "이력서",
  portfolio: "포트폴리오",
  coverLetterTopics: "자기소개서",
  interviewQuestions: "예상 면접 질문",
};

/** 주소의 section 값 → 영역 (모르는 값이면 첫 탭) */
export function parseStrategySection(value: unknown): StrategySection {
  return (
    STRATEGY_SECTIONS.find((s) => STRATEGY_SECTION_SLUG[s] === value) ??
    STRATEGY_SECTIONS[0]
  );
}

/** 영역마다 남길 최대 개수 (AI가 너무 많이 주면 앞에서부터) */
export const STRATEGY_LIMITS: Record<StrategySection, number> = {
  resumePoints: 5,
  portfolio: 5,
  // 경험마다 하나씩 (COVER_LETTER_MAX와 같음)
  coverLetterTopics: 5,
  interviewQuestions: 8,
};

/** 자기소개서 초안을 쓸 경험 최대 개수 (경험마다 하나씩. 많으면 매칭 점수가 높은 순) */
export const COVER_LETTER_MAX = 5;

/** 경험 보충 안내 최대 개수 */
export const SUPPLEMENTS_MAX = 4;

export const SUPPLEMENT_FIELD_LABEL: Record<SupplementField, string> = {
  work: "한 일",
  problem: "문제",
  solution: "해결 과정",
  result: "성과",
};

/** "준비가 필요한" 매칭 상태 (면접 보완 질문을 만들 수 있는 요구사항) */
const GAP_STATUSES: readonly MatchStatus[] = ["needs_check", "missing"];

// ─── 1) 저장 모양 (analyses.result.strategy) ────────────────

export const strategyItemSchema = z.object({
  /** 강조 포인트 · 경험명 · 소재 · 질문 */
  title: z.string(),
  /** 이유 · 질문 의도 (짧은 한 문장) */
  detail: z.string(),
  /** 이력서 문장 예시 · 자기소개서 초안 (복사해서 쓰는 글. 없으면 빈 문자열) */
  body: z.string(),
  /** 포트폴리오에서 보여줄 것 · 면접 답변 순서 */
  steps: z.array(z.string()),
  /** 근거 경험 (저장 당시 id·제목) */
  experiences: z.array(z.object({ id: z.string(), title: z.string() })),
  /** 관련 요구사항 번호 (매칭 결과의 requirementId) */
  requirementIds: z.array(z.string()),
  /** 근거 경험 없이 보완이 필요한 요구사항에만 연결된 면접 질문 */
  gap: z.boolean(),
  /** 확인이 필요한 표현 (예: 근거 경험에 없는 "주도") */
  warnings: z.array(z.string()),
});

export type StrategyItem = z.infer<typeof strategyItemSchema>;

export const strategySupplementSchema = z.object({
  experienceId: z.string(),
  experienceTitle: z.string(),
  field: z.enum(SUPPLEMENT_FIELDS),
  suggestion: z.string(),
});

export type StrategySupplement = z.infer<typeof strategySupplementSchema>;

/**
 * 지원 전략 방식(프롬프트·후처리) 버전. 고치면 올립니다.
 * 저장된 전략의 번호가 다르면 화면에서 "새 방식으로 다시 만들기"를 보여줍니다.
 *   1: W4-1 · 2: W4-1 보완 (쉬운 말, 이력서 문장 예시·자기소개서 초안·답변 순서·경험 보충 안내)
 *   3: 자기소개서는 경험마다 하나씩, 포트폴리오 순서는 서버가 정함
 */
export const STRATEGY_LOGIC_VERSION = 3;

export const storedStrategySchema = z.object({
  /** 저장 모양. 2: 칸 변경(body·steps·supplements). 1(첫 버전)은 읽지 않고 "아직 없음"으로 봄 */
  version: z.literal(2),
  logicVersion: z.number().int(),
  resumePoints: z.array(strategyItemSchema),
  portfolio: z.array(strategyItemSchema),
  coverLetterTopics: z.array(strategyItemSchema),
  interviewQuestions: z.array(strategyItemSchema),
  /** 경험 보충 안내 */
  supplements: z.array(strategySupplementSchema),
  /** 후처리가 고친 내용 (사용자에게 그대로 보여줌) */
  notes: z.array(z.string()),
  model: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
});

export type StoredStrategy = z.infer<typeof storedStrategySchema>;

/** 매칭 결과(analyses.result jsonb) 안의 strategy. 없거나 모양이 다르면 null */
export function parseStoredStrategy(result: unknown): StoredStrategy | null {
  const parsed = z.object({ strategy: storedStrategySchema }).safeParse(result);
  return parsed.success ? parsed.data.strategy : null;
}

export function isCurrentStrategy(strategy: StoredStrategy | null) {
  return strategy?.logicVersion === STRATEGY_LOGIC_VERSION;
}

/** 영역이 모두 비었는지 (저장하지 않고 다시 시도하게 함) */
export function isEmptyStrategy(
  strategy: Pick<StoredStrategy, StrategySection>,
) {
  return STRATEGY_SECTIONS.every((section) => strategy[section].length === 0);
}

// ─── 2) 대상 경험 정하기 ────────────────────────────────────

/** 매칭 결과 중 순위 계산에 쓰는 칸 */
export type StrategyMatchItem = Pick<
  CheckedMatchItem,
  "requirementId" | "kind" | "status"
> & {
  evidence: Pick<CheckedMatchItem["evidence"][number], "experienceId">[];
};

/** 요구사항 하나의 근거가 될 때 경험이 받는 점수 */
function evidenceScore(item: Pick<StrategyMatchItem, "kind" | "status">) {
  if (item.status === "confirmed") return item.kind === "required" ? 3 : 2;
  if (item.status === "needs_check") return 1;
  return 0;
}

/**
 * 자기소개서·포트폴리오를 만들 경험과 순서 (코드로 계산 → 같은 입력이면 항상 같음).
 *
 * 점수 = 그 경험이 근거인 요구사항마다 (필수 확인됨 3 · 우대 확인됨 2 · 확인 필요 1)
 * 점수가 같으면 experiences 순서(최근 수정 순)대로.
 * - 자기소개서: 모든 경험(최대 COVER_LETTER_MAX개). 공고와 관련이 약한 경험도 사용자가 쓸 수 있게 보여줌
 * - 포트폴리오: 점수가 있는 경험만 (최대 STRATEGY_LIMITS.portfolio개)
 */
export function planStrategyTargets(
  experienceIds: string[],
  matchItems: StrategyMatchItem[],
) {
  const scores = new Map(experienceIds.map((id) => [id, 0]));
  for (const item of matchItems) {
    const score = evidenceScore(item);
    // 한 요구사항에 같은 경험 인용이 여러 개여도 한 번만 셈
    for (const id of new Set(item.evidence.map((e) => e.experienceId))) {
      const current = scores.get(id);
      if (current !== undefined) scores.set(id, current + score);
    }
  }
  const ranked = experienceIds
    .map((id, index) => ({ id, index, score: scores.get(id) ?? 0 }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  return {
    coverLetter: ranked.slice(0, COVER_LETTER_MAX).map((e) => e.id),
    portfolio: ranked
      .filter((e) => e.score > 0)
      .slice(0, STRATEGY_LIMITS.portfolio)
      .map((e) => e.id),
  };
}

// ─── 3) 후처리 ──────────────────────────────────────────────

export type CheckStrategyInput = {
  /** AI 응답 (zod 검사 통과한 것) */
  result: StrategyResult;
  /** AI에게 보낸 순서 그대로 (index → e1, e2…). text = AI에게 보낸 경험 글 (수준 단어 확인용) */
  experiences: { id: string; title: string; text: string }[];
  /** 매칭 결과 (요구사항 번호 · 필수/우대 · 상태 · 근거 경험) */
  matchItems: StrategyMatchItem[];
};

export type CheckedStrategy = Pick<
  StoredStrategy,
  StrategySection | "supplements" | "notes"
>;

export const STRATEGY_NOTES = {
  dropped: (count: number) =>
    `근거 경험을 확인할 수 없는 항목 ${count}개를 뺐어요.`,
  gapLinkRemoved: (count: number) =>
    `확인이 더 필요한 요구사항을 묻는 질문에서, 매칭 근거가 아닌 경험 연결 ${count}개를 뺐어요.`,
  coverLetterMissing: (titles: string[]) =>
    `${titles.map((t) => `"${t}"`).join(", ")} 경험으로는 자기소개서 초안을 만들지 못했어요. 다시 만들어 보거나 경험 내용을 보충해 주세요.`,
  levelWord: (words: string[]) =>
    `근거 경험에 없는 표현(${words.map((w) => `"${w}"`).join(", ")})이 있어요. 경험 내용과 맞는지 확인해 주세요.`,
} as const;

/**
 * 경험의 수준을 높여 말하는 단어. 근거 경험 글에 없는데 전략 글에 있으면 경고합니다.
 * (프롬프트 규칙 "참여 → 주도로 바꾸지 않음"을 코드로 한 번 더 확인)
 */
export const LEVEL_UP_WORDS = [
  "주도",
  "총괄",
  "리드",
  "전문",
  "숙련",
  "능숙",
  "전담",
] as const;

/** [대괄호 빈칸]은 사용자가 채울 자리라 검사에서 뺌 (예: "[주도한 부분이 있다면 적기]") */
const PLACEHOLDER = /\[[^\]]*\]/gu;

/** 글에 있지만 근거 경험 글에는 없는 수준 단어 */
export function findLevelUpWords(text: string, experienceTexts: string[]) {
  const checked = text.replace(PLACEHOLDER, "");
  const source = experienceTexts.join("\n");
  return LEVEL_UP_WORDS.filter(
    (word) => checked.includes(word) && !source.includes(word),
  );
}

export function checkStrategyResult({
  result,
  experiences,
  matchItems,
}: CheckStrategyInput): CheckedStrategy {
  const byKey = new Map(
    experiences.map((experience, index) => [`e${index + 1}`, experience]),
  );
  const textById = new Map(experiences.map((e) => [e.id, e.text]));
  const statusById = new Map(
    matchItems.map((item) => [item.requirementId, item.status]),
  );
  const evidenceById = new Map(
    matchItems.map((item) => [
      item.requirementId,
      new Set(item.evidence.map((e) => e.experienceId)),
    ]),
  );
  const isGapRequirement = (id: string) => {
    const status = statusById.get(id);
    return status !== undefined && GAP_STATUSES.includes(status);
  };
  let dropped = 0;
  let gapLinksRemoved = 0;
  const targets = planStrategyTargets(
    experiences.map((e) => e.id),
    matchItems,
  );
  const titleById = new Map(experiences.map((e) => [e.id, e.title]));
  /** 대상 순서대로 정렬 (자기소개서·포트폴리오) */
  const byTargetOrder =
    (order: string[]) => (a: StrategyItem, b: StrategyItem) =>
      order.indexOf(a.experiences[0].id) - order.indexOf(b.experiences[0].id);

  /** 번호 → 실제 경험 (없는 번호는 버리고, 같은 경험은 한 번만) */
  const toExperiences = (keys: string[]) => {
    const found = new Map<string, { id: string; title: string }>();
    for (const key of keys) {
      const experience = byKey.get(key);
      if (experience) {
        found.set(experience.id, {
          id: experience.id,
          title: experience.title,
        });
      }
    }
    return [...found.values()];
  };
  /** 매칭 결과에 있는 요구사항 번호만 (중복 없이) */
  const toRequirementIds = (ids: string[]) => [
    ...new Set(ids.filter((id) => statusById.has(id))),
  ];

  /** 수준 단어 경고 (근거 경험 글 기준) */
  const levelWarnings = (
    texts: string[],
    itemExperiences: { id: string }[],
  ) => {
    const words = findLevelUpWords(
      texts.join("\n"),
      itemExperiences.map((e) => textById.get(e.id) ?? ""),
    );
    return words.length > 0 ? [STRATEGY_NOTES.levelWord(words)] : [];
  };

  /** 근거 경험이 없는 항목을 버리고 개수 제한 */
  const keep = (section: StrategySection, items: StrategyItem[]) => {
    const kept = items.filter(
      (item) => item.experiences.length > 0 || item.gap,
    );
    dropped += items.length - kept.length;
    return kept.slice(0, STRATEGY_LIMITS[section]);
  };

  const resumePoints = keep(
    "resumePoints",
    result.resumePoints.map((item) => {
      const itemExperiences = toExperiences(item.experienceIds);
      return {
        title: item.point,
        detail: item.reason,
        body: item.example,
        steps: [],
        experiences: itemExperiences,
        requirementIds: toRequirementIds(item.requirementIds),
        gap: false,
        warnings: levelWarnings([item.point, item.example], itemExperiences),
      };
    }),
  );

  // 포트폴리오: 대상 경험만, 같은 경험은 한 번만, 순서는 서버가 정한 순위대로
  const portfolioSeen = new Set<string>();
  const portfolio = keep(
    "portfolio",
    result.portfolio.flatMap((item) => {
      const [experience] = toExperiences([item.experienceId]);
      // 대상이 아닌 경험·이미 나온 경험은 조용히 뺌 (없는 경험만 "확인할 수 없는 항목"으로 셈)
      if (experience && !targets.portfolio.includes(experience.id)) return [];
      if (experience && portfolioSeen.has(experience.id)) return [];
      if (experience) portfolioSeen.add(experience.id);
      return [
        {
          title: experience?.title ?? "",
          detail: item.reason,
          body: "",
          steps: item.showcase,
          experiences: experience ? [experience] : [],
          requirementIds: toRequirementIds(item.requirementIds),
          gap: false,
          warnings: experience
            ? levelWarnings([item.reason, ...item.showcase], [experience])
            : [],
        },
      ];
    }),
  ).sort(byTargetOrder(targets.portfolio));

  // 자기소개서: 대상 경험마다 하나씩. 초안의 첫 대상 경험을 그 초안의 경험으로 봄
  const coverSeen = new Set<string>();
  const coverLetterTopics = keep(
    "coverLetterTopics",
    result.coverLetterTopics.flatMap((item) => {
      const cited = toExperiences(item.experienceIds);
      const primary = cited.find(
        (e) => targets.coverLetter.includes(e.id) && !coverSeen.has(e.id),
      );
      // 같은 경험으로 두 번 쓴 초안은 조용히 뺌 (없는 경험만 "확인할 수 없는 항목"으로 셈)
      if (cited.length > 0 && !primary) return [];
      if (primary) coverSeen.add(primary.id);
      const itemExperiences = primary ? [primary] : [];
      // 세 문단을 빈 줄로 이어 한 초안으로 (화면·복사에서 문단 유지)
      const draft = [item.situation, item.action, item.closing]
        .filter(Boolean)
        .join("\n\n");
      return [
        {
          title: item.topic,
          detail: "",
          body: draft,
          steps: [],
          experiences: itemExperiences,
          requirementIds: toRequirementIds(item.requirementIds),
          gap: false,
          warnings: levelWarnings([item.topic, draft], itemExperiences),
        },
      ];
    }),
  ).sort(byTargetOrder(targets.coverLetter));
  const coverMissing = targets.coverLetter
    .filter((id) => !coverSeen.has(id))
    .map((id) => titleById.get(id) ?? "");

  const interviewQuestions = keep(
    "interviewQuestions",
    result.interviewQuestions.map((item) => {
      const requirementIds = toRequirementIds(item.requirementIds);
      let itemExperiences = toExperiences(item.experienceIds);
      // 보완 질문(연결된 요구사항이 모두 확인 필요·정보 부족)이면 매칭 근거 경험만
      if (requirementIds.length > 0 && requirementIds.every(isGapRequirement)) {
        const allowed = new Set(
          requirementIds.flatMap((id) => [...(evidenceById.get(id) ?? [])]),
        );
        const before = itemExperiences.length;
        itemExperiences = itemExperiences.filter((e) => allowed.has(e.id));
        gapLinksRemoved += before - itemExperiences.length;
      }
      return {
        title: item.question,
        detail: item.intent,
        body: "",
        // AI가 "1. …"처럼 번호를 붙여 줄 때가 있어 뗌 (화면·복사에서 번호를 다시 붙임)
        steps: item.answerSteps.map((step) => step.replace(/^\d+[.)]\s*/u, "")),
        experiences: itemExperiences,
        requirementIds,
        gap:
          itemExperiences.length === 0 && requirementIds.some(isGapRequirement),
        // 면접 질문은 지원자의 주장이 아니라 질문이라 수준 단어를 확인하지 않음
        warnings: [],
      };
    }),
  );

  // 경험 보충 안내: 없는 경험은 버리고, 같은 경험·같은 칸은 한 번만
  const supplementSeen = new Set<string>();
  const supplements = result.supplements
    .flatMap((item) => {
      const [experience] = toExperiences([item.experienceId]);
      if (!experience) return [];
      const key = `${experience.id}\n${item.field}`;
      if (supplementSeen.has(key)) return [];
      supplementSeen.add(key);
      return [
        {
          experienceId: experience.id,
          experienceTitle: experience.title,
          field: item.field,
          suggestion: item.suggestion,
        },
      ];
    })
    .slice(0, SUPPLEMENTS_MAX);

  return {
    resumePoints,
    portfolio,
    coverLetterTopics,
    interviewQuestions,
    supplements,
    notes: [
      ...(coverMissing.length > 0
        ? [STRATEGY_NOTES.coverLetterMissing(coverMissing)]
        : []),
      ...(dropped > 0 ? [STRATEGY_NOTES.dropped(dropped)] : []),
      ...(gapLinksRemoved > 0
        ? [STRATEGY_NOTES.gapLinkRemoved(gapLinksRemoved)]
        : []),
    ],
  };
}

// ─── 3) 복사용 글 ───────────────────────────────────────────

/**
 * 복사 버튼에 넣을 글: 붙여 넣어서 바로 쓰는 부분만.
 *   이력서 → 문장 예시 · 자기소개서 → 소재 + 초안 · 포트폴리오 → 경험명 + 보여줄 것 · 면접 → 질문 + 답변 순서
 */
export function strategyItemToText(
  section: StrategySection,
  item: StrategyItem,
) {
  switch (section) {
    case "resumePoints":
      return item.body || item.title;
    case "coverLetterTopics":
      return item.body ? `${item.title}\n\n${item.body}` : item.title;
    case "portfolio":
      return [item.title, ...item.steps.map((step) => `- ${step}`)].join("\n");
    case "interviewQuestions":
      return [
        `Q. ${item.title}`,
        ...item.steps.map((step, index) => `${index + 1}. ${step}`),
      ].join("\n");
  }
}
