/**
 * 로그인 후 돌아갈 경로(?next=)를 검증합니다.
 * 우리 사이트 내부 경로("/..."로 시작)만 허용해서 오픈 리다이렉트를 막습니다.
 *   허용: "/experiences", "/jobs?page=2"
 *   거부: "https://evil.com", "//evil.com", "/\evil.com"
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}

/** 로그인이 필요한 경로. proxy.ts와 함께 씁니다. */
export const PROTECTED_PREFIXES = [
  "/onboarding",
  "/experiences",
  "/jobs",
  "/analyses",
  "/resume",
] as const;

/** 로그인한 사용자는 볼 필요가 없는 경로. */
export const AUTH_PAGES = ["/login", "/signup"] as const;

export function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
