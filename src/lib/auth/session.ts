import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { needsOnboarding } from "./onboarding";

/**
 * 페이지·Server Action에서 쓰는 "진짜" 로그인 확인.
 * proxy.ts는 빠른 1차 확인일 뿐이라, 데이터를 다루는 곳에서는 여기서 다시 확인합니다.
 *
 * getUser()는 Supabase Auth 서버에 토큰이 유효한지 직접 물어봅니다 (쿠키 값을 그냥 믿지 않음).
 * cache()로 감싸서 한 요청 안에서 헤더·페이지가 여러 번 불러도 실제 호출은 1번입니다.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** 로그인 안 했으면 /login으로 보냅니다. */
export async function requireUser(nextPath?: string) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(
      nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login",
    );
  }
  return user;
}

/** 로그인한 사용자의 profiles 행. RLS 때문에 본인 행만 조회됩니다. */
export const getMyProfile = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, job_category, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error(`프로필을 불러오지 못했습니다: ${error.message}`);
  return data;
});

/** 로그인 + 온보딩(이름·직군)까지 마친 사용자만 통과. 아니면 /onboarding으로. */
export async function requireOnboardedUser(nextPath?: string) {
  const user = await requireUser(nextPath);
  const profile = await getMyProfile();
  if (!profile || needsOnboarding(profile)) redirect("/onboarding");
  return { user, profile };
}
