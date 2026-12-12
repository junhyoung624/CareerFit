/**
 * 매칭 결과 3단계.
 * 상태 목록은 화면(StatusBadge 등)에서도 쓰므로 여기 두고,
 * MatchResult 스키마(src/lib/llm/schemas.ts)가 이 목록을 가져다 씁니다.
 */
export const MATCH_STATUSES = ["confirmed", "needs_check", "missing"] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];

/** 상태 이름 (화면 배지 · 지원 전략 프롬프트에서 같은 말을 쓰도록 한곳에) */
export const STATUS_LABEL: Record<MatchStatus, string> = {
  confirmed: "확인됨",
  needs_check: "확인 필요",
  missing: "정보 부족",
};

/** AI가 돌려주는 모양 (후처리 전) */
export type { MatchEvidence, MatchItem, MatchResult } from "@/lib/llm/schemas";
/** 후처리 후 analyses.result에 저장하는 모양 */
export type { CheckedMatchItem, StoredMatch } from "@/lib/analyses/match";
