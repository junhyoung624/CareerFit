import "server-only";

import { LlmError } from "./client";

/**
 * LlmError → 사용자에게 보여줄 문구.
 * 경험 초안(W3-1b)과 공고 분석(W3-2)이 함께 씁니다. 상황별 기본 문구만 fallback으로 받습니다.
 */
export function llmErrorMessage(error: unknown, fallback: string) {
  if (error instanceof LlmError) {
    switch (error.code) {
      case "timeout":
        return "AI 응답이 너무 오래 걸렸어요. 잠시 후 다시 시도해 주세요.";
      case "api":
        return "AI 서버가 잠시 혼잡해요. 잠시 후 다시 시도해 주세요.";
      case "invalid_output":
        return "AI 응답을 정리하지 못했어요. 다시 시도해 주세요.";
      case "config":
        return "AI 설정에 문제가 있어요. 관리자에게 알려 주세요.";
    }
  }
  return fallback;
}
