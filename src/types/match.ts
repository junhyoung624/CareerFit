/**
 * 매칭 결과 3단계.
 * W3-1에서 MatchResult zod 스키마를 만들면 그 스키마에서 추론한 타입으로 교체합니다.
 */
export const MATCH_STATUSES = ["confirmed", "needs_check", "missing"] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];
