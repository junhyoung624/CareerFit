/** 공백·줄바꿈 차이 무시 (AI가 옮긴 근거 문장을 원문과 비교할 때) */
export function normalizeSpaces(text: string) {
  return text.replace(/\s+/g, " ").trim();
}
