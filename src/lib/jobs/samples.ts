import "server-only";

import { z } from "zod";
import type { JobCategory } from "@/types/job-category";

/**
 * 예시 공고 (W2-4): 공고를 아직 안 가져온 사용자가 바로 분석 흐름을 체험하도록.
 *
 * - 모두 가상의 회사·공고입니다. 실제 공고를 넣으면 로켓펀치 API 반려 사유
 *   ("실제 공고 노출 시 법적 분쟁 소지")와 같은 문제가 생기므로 지어낸 내용만 씁니다.
 * - 버튼은 예시 id만 서버로 보내고, 제목·본문은 서버가 이 파일에서 꺼내 저장합니다.
 *   (브라우저가 보낸 내용을 "예시 공고"로 저장하지 않기 위해 server-only)
 * - W3 매칭에서 확인됨 / 확인 필요 / 정보 부족이 골고루 나오도록
 *   흔한 요구사항과 드문 요구사항을 섞었습니다.
 */

export const SAMPLE_JOB_IDS = [
  "sample-dev",
  "sample-design",
  "sample-marketing",
] as const;
export type SampleJobId = (typeof SAMPLE_JOB_IDS)[number];
export const sampleJobIdSchema = z.enum(SAMPLE_JOB_IDS, "잘못된 요청입니다.");

export type SampleJob = {
  id: SampleJobId;
  category: JobCategory;
  title: string;
  company: string;
  rawText: string;
};

const NOTICE =
  "※ CareerFit 체험용 가상 공고입니다. 실제 회사·채용공고가 아닙니다.";

export const SAMPLE_JOBS: Record<SampleJobId, SampleJob> = {
  "sample-dev": {
    id: "sample-dev",
    category: "dev",
    title: "프론트엔드 개발자 (React · TypeScript)",
    company: "루미노랩 (가상)",
    rawText: `${NOTICE}

[루미노랩 소개]
루미노랩은 소규모 온라인 쇼핑몰을 위한 매장 관리 SaaS를 만드는 팀입니다.
사장님이 주문·재고·정산을 한 화면에서 관리할 수 있는 웹 서비스를 운영하고 있습니다.

[주요 업무]
- React · TypeScript 기반 관리자 웹 서비스의 신규 기능 개발
- 디자이너와 협업하여 공통 UI 컴포넌트(디자인 시스템) 구축 및 관리
- REST API 연동 및 서버 상태 관리
- 화면 로딩 속도 등 웹 성능 개선
- 코드 리뷰 참여 및 프론트엔드 개발 환경 개선

[자격 요건]
- React와 TypeScript를 사용한 웹 서비스 개발 경험
- HTML, CSS, JavaScript(ES6+)에 대한 이해
- REST API를 연동해 본 경험
- Git을 이용한 협업 경험
- 경력 0~3년 (신입 지원 가능)

[우대 사항]
- Next.js로 서비스를 개발하거나 배포해 본 경험
- Jest, Testing Library 등으로 테스트 코드를 작성해 본 경험
- 웹 접근성을 고려해 화면을 개발해 본 경험
- GitHub Actions 등 CI/CD 구성 경험
- Lighthouse 등으로 성능을 측정하고 개선한 경험
- 사용자 피드백을 바탕으로 기능을 개선해 본 경험

[기술 스택]
React, TypeScript, Next.js, Tailwind CSS, TanStack Query, Jest, GitHub Actions

[근무 조건]
- 정규직 (수습 3개월)
- 근무지: 서울 (주 2회 재택)

[전형 절차]
서류 전형 → 과제 전형 → 기술 면접 → 최종 면접`,
  },

  "sample-design": {
    id: "sample-design",
    category: "design",
    title: "프로덕트 디자이너 (UI/UX)",
    company: "온결스튜디오 (가상)",
    rawText: `${NOTICE}

[온결스튜디오 소개]
온결스튜디오는 직장인을 위한 습관 관리 앱을 만드는 팀입니다.
누적 사용자 경험을 바탕으로 더 쉽게 습관을 이어갈 수 있는 서비스를 고민하고 있습니다.

[주요 업무]
- 모바일 앱과 웹 서비스의 UI/UX 설계
- 사용자 흐름(User Flow), 와이어프레임, 프로토타입 제작
- 디자인 시스템 구축 및 컴포넌트 관리
- 사용자 인터뷰·사용성 테스트를 통한 문제 정의와 개선
- 개발자·기획자와 협업하여 디자인 결과물이 그대로 구현되도록 검수

[자격 요건]
- Figma를 활용한 UI 디자인 및 프로토타이핑 경험
- 사용자 관점에서 문제를 정의하고 해결 과정을 설명할 수 있는 분
- 모바일 앱 또는 웹 서비스 디자인 경험
- 경력 1~4년
- 포트폴리오 제출 필수

[우대 사항]
- 디자인 시스템을 처음부터 만들거나 개선해 본 경험
- ProtoPie, After Effects 등으로 인터랙션·모션을 설계해 본 경험
- A/B 테스트나 데이터 분석으로 디자인을 개선해 본 경험
- HTML, CSS에 대한 기본 이해
- 브랜딩 또는 일러스트 작업 경험

[사용 도구]
Figma, FigJam, ProtoPie, Notion, Jira

[근무 조건]
- 정규직
- 근무지: 경기 성남 (유연 근무제)

[전형 절차]
서류·포트폴리오 전형 → 디자인 과제 → 실무 면접 → 최종 면접`,
  },

  "sample-marketing": {
    id: "sample-marketing",
    category: "marketing",
    title: "퍼포먼스 마케터",
    company: "새봄커머스 (가상)",
    rawText: `${NOTICE}

[새봄커머스 소개]
새봄커머스는 친환경 생활용품을 판매하는 D2C(자사몰) 브랜드입니다.
자사몰과 SNS 채널을 중심으로 고객과 직접 소통하며 성장하고 있습니다.

[주요 업무]
- 메타(페이스북·인스타그램), 구글 광고 캠페인 기획 및 운영
- 광고 성과 분석 및 예산 운영 최적화 (ROAS, CPA 관리)
- GA4를 활용한 유입·전환 데이터 분석과 리포트 작성
- 광고 소재(이미지·영상·문구) 기획 및 A/B 테스트
- 신제품 출시 프로모션 기획

[자격 요건]
- 디지털 광고(메타, 구글 등)를 직접 운영해 본 경험
- GA4 등 웹 분석 도구 사용 경험
- 엑셀(피벗, VLOOKUP 등)을 활용한 데이터 정리 능력
- 숫자를 바탕으로 원인을 찾고 개선 방향을 제안할 수 있는 분
- 경력 1~3년

[우대 사항]
- SQL로 데이터를 직접 조회해 본 경험
- Amplitude, Mixpanel 등 제품 분석 도구 사용 경험
- CRM 마케팅(앱 푸시, 카카오 알림톡, 이메일) 운영 경험
- 커머스 또는 D2C 브랜드 마케팅 경험
- Figma, 캔바 등으로 간단한 광고 소재를 직접 제작할 수 있는 분

[사용 도구]
Meta 광고 관리자, Google Ads, GA4, Google Sheets, Amplitude

[근무 조건]
- 정규직
- 근무지: 서울 (주 5일 출근)

[전형 절차]
서류 전형 → 실무 면접(사전 과제 포함) → 최종 면접`,
  },
};

/** 내 직군과 같은 예시를 맨 앞에 (기획·영업·사무 등 맞는 예시가 없으면 기본 순서) */
export function orderedSampleJobs(category: string | null): SampleJob[] {
  const all = SAMPLE_JOB_IDS.map((id) => SAMPLE_JOBS[id]);
  return [
    ...all.filter((job) => job.category === category),
    ...all.filter((job) => job.category !== category),
  ];
}
