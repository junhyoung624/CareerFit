import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { needsOnboarding } from "@/lib/auth/onboarding";
import { safeNextPath } from "@/lib/auth/redirect";

/**
 * 구글 로그인 / 이메일 인증 링크가 돌아오는 곳.
 * URL의 ?code=를 로그인 세션(쿠키)으로 바꿉니다. (PKCE 방식)
 * 이 주소는 Supabase 대시보드 > URL Configuration > Redirect URLs에 등록돼 있어야 합니다.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  // 처음 로그인한 사용자(직군 미선택)는 온보딩으로
  const { data: profile } = await supabase
    .from("profiles")
    .select("job_category, display_name")
    .eq("id", data.user.id)
    .maybeSingle();

  const destination = needsOnboarding(profile)
    ? "/onboarding"
    : (next ?? "/experiences");

  return NextResponse.redirect(new URL(destination, origin));
}
