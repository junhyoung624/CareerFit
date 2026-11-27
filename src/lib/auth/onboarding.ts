/**
 * 온보딩(이름·직군 입력)이 필요한지 판단합니다.
 * 로그인 후 이동, 구글 콜백, 페이지 접근 확인이 모두 같은 기준을 쓰도록 한 곳에 둡니다.
 */
export function needsOnboarding(
  profile: { job_category: string | null; display_name: string | null } | null,
) {
  return !profile?.job_category || !profile.display_name;
}
