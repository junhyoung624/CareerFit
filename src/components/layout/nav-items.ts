export type NavItem = { href: string; label: string };

/** 헤더와 모바일 메뉴가 같은 목록을 씁니다. 메뉴를 추가할 때는 여기만 고치면 됩니다. */
export const NAV_ITEMS: NavItem[] = [
  // /jobs(내 공고 목록)는 W2-3에서 만듭니다. 그 전까지는 공고 가져오기로 연결
  { href: "/jobs/new", label: "공고 가져오기" },
  { href: "/experiences", label: "내 경험" },
];
