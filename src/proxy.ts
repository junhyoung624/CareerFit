import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { AUTH_PAGES, isProtectedPath } from "@/lib/auth/redirect";

/**
 * 모든 페이지 요청 앞에서 실행됩니다. (Next.js 16에서 middleware.ts → proxy.ts로 이름 변경)
 * - 로그인 세션 갱신
 * - 로그인 안 한 사용자가 보호된 페이지에 오면 /login으로
 * - 로그인한 사용자가 /login·/signup에 오면 /experiences로
 *
 * ⚠️ 빠른 1차 확인용입니다. 실제 권한 확인은 페이지의 requireUser()와 DB의 RLS가 담당합니다.
 */
export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!userId && isProtectedPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectWithCookies(url, response);
  }

  if (userId && (AUTH_PAGES as readonly string[]).includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/experiences";
    url.search = "";
    return redirectWithCookies(url, response);
  }

  return response;
}

/** 리다이렉트할 때도 방금 갱신된 세션 쿠키를 잃지 않도록 옮겨 담습니다. */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  // 정적 파일·이미지에는 실행하지 않습니다 (불필요한 인증 호출 방지).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
