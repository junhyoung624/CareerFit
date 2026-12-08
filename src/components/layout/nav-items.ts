export type NavItem = { href: string; label: string };

/** 헤더와 모바일 메뉴가 같은 목록을 씁니다. 메뉴를 추가할 때는 여기만 고치면 됩니다. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/jobs", label: "내 공고" },
  { href: "/experiences", label: "내 경험" },
  { href: "/analyses", label: "매칭" },
];
