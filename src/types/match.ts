/**
 * 매칭 결과 3단계.
 * 상태 목록은 화면(StatusBadge 등)에서도 쓰므로 여기 두고,
 * MatchResult 스키마(src/lib/llm/schemas.ts)가 이 목록을 가져다 씁니다.
 */
export const MATCH_STATUSES = ["confirmed", "needs_check", "missing"] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];

/** AI가 돌려주는 모양 (후처리 전) */
export type { MatchEvidence, MatchItem, MatchResult } from "@/lib/llm/schemas";
/** 후처리 후 analyses.result에 저장하는 모양 */
export type { CheckedMatchItem, StoredMatch } from "@/lib/analyses/match";
