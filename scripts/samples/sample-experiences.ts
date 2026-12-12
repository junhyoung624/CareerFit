import type { MatchExperience } from "@/lib/analyses/match";

/**
 * 확인용 스크립트(llm:match, llm:strategy)가 함께 쓰는 가상 경험.
 * scripts/samples/sample-resume.txt(가상 이력서)를 사람이 정리한 것입니다. (W3-1b 초안을 저장했다고 가정)
 */
export const SAMPLE_EXPERIENCES: MatchExperience[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    title: "초록마켓 프론트엔드 개발 인턴",
    role: "프론트엔드 개발 인턴",
    tools: ["React", "TypeScript"],
    work: "판매자용 정산 대시보드 화면 개발 (React, TypeScript). 정산 내역 표의 필터·정렬 기능 구현. 주문 목록 페이지 무한 스크롤 적용.",
    problem: null,
    solution: null,
    result: "첫 화면 로딩 시간 3.2초 → 1.1초 단축",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    title: "우리동네 분리수거 알림 앱",
    role: "프론트엔드 리드, 알림 설정 화면 담당 (팀 프로젝트, 4명)",
    tools: ["Next.js", "Tailwind CSS", "Firebase Cloud Messaging"],
    work: "지역별 분리수거 요일을 알려주는 모바일 웹. 알림 설정 화면 개발.",
    problem: "요일 데이터가 구청마다 형식이 달랐다.",
    solution: "정규화 스크립트 작성",
    result: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    title: "개인 블로그 리뉴얼",
    role: null,
    tools: ["Astro"],
    work: "기존 블로그를 Astro로 옮김",
    problem: null,
    solution: null,
    result: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    title: "멋쟁이 코딩 동아리 운영진",
    role: "운영진",
    tools: ["HTML", "CSS"],
    work: "신입 부원 대상 HTML/CSS 스터디 진행",
    problem: null,
    solution: null,
    result: null,
  },
];
