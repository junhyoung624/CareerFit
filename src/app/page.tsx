import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getCurrentUser } from "@/lib/auth/session";
import type { MatchStatus } from "@/types/match";

type SampleRow = {
  status: MatchStatus;
  requirement: string;
  quote?: { text: string; source: string };
  comment?: string;
};

const SAMPLE_ROWS: SampleRow[] = [
  {
    status: "confirmed",
    requirement: "React로 웹 서비스를 개발한 경험",
    quote: {
      text: "React Query로 작품 목록을 캐싱해 재방문 시 로딩 시간을 줄였다.",
      source: "애니메이션 스트리밍 클론 프로젝트의 해결 과정",
    },
  },
  {
    status: "needs_check",
    requirement: "테스트 코드 작성 경험",
    comment:
      "Jest를 사용했다는 기록은 있지만, 어떤 테스트를 작성했는지는 적혀 있지 않아요.",
  },
  {
    status: "missing",
    requirement: "AWS 배포·운영 경험",
    comment: "등록한 경험에서 관련 내용을 찾지 못했어요.",
  },
];

const STEPS = [
  {
    title: "경험 정리하기",
    body: "프로젝트와 업무를 문제, 해결 과정, 성과로 나눠 적어 둡니다. 이력서 PDF도 함께 올릴 수 있어요.",
  },
  {
    title: "공고 고르기",
    body: "공고를 검색하거나 본문을 붙여넣으면 주요 업무와 필수·우대 역량을 정리합니다.",
  },
  {
    title: "근거로 비교하기",
    body: "요구사항마다 어떤 경험이 근거가 되는지, 무엇을 더 보완하면 좋을지 보여줍니다.",
  },
];

const STATUS_GUIDE: { status: MatchStatus; body: string }[] = [
  {
    status: "confirmed",
    body: "등록한 경험에서 요구사항을 뒷받침하는 내용을 찾았어요. 어떤 경험의 어느 부분인지 함께 보여드립니다.",
  },
  {
    status: "needs_check",
    body: "관련은 있어 보이지만 근거가 충분하지 않아요. 경험 내용을 보충하면 더 정확하게 비교할 수 있습니다.",
  },
  {
    status: "missing",
    body: "등록한 경험에서 관련 내용을 찾지 못했어요. 경험을 추가하거나 지원 전략을 세울 때 참고하세요.",
  },
];

export default async function Home() {
  // 헤더와 같은 요청 안에서 cache()로 공유되므로 Supabase 호출이 늘어나지 않습니다.
  const isLoggedIn = Boolean(await getCurrentUser());

  return (
    <>
      <section className="py-12 sm:py-20">
        <Container className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16">
          <div className="flex flex-col gap-6 lg:pt-6">
            <h1 className="max-w-xl text-title font-semibold tracking-tight text-fg sm:text-display">
              내 경험이 공고의 어떤 요구사항을 채우는지, 근거로 확인하세요
            </h1>
            <p className="max-w-lg text-base text-fg-muted sm:text-lg">
              경험을 정리해 두고 채용공고를 고르면, 요구사항마다 확인된 근거와
              더 확인할 부분을 나눠서 보여드립니다.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {isLoggedIn ? (
                // 공고 탐색(/jobs)은 W2에서 페이지가 생기면 버튼을 추가합니다.
                <Link href="/experiences" className={buttonStyles()}>
                  내 경험 정리하기
                </Link>
              ) : (
                <>
                  <Link href="/signup" className={buttonStyles()}>
                    시작하기
                  </Link>
                  <Link
                    href="/login"
                    className={buttonStyles({ variant: "ghost" })}
                  >
                    이미 계정이 있어요
                  </Link>
                </>
              )}
            </div>
          </div>

          <SampleResult />
        </Container>
      </section>

      <section aria-labelledby="steps-heading" className="pb-16 sm:pb-24">
        <Container>
          <h2 id="steps-heading" className="text-xl font-semibold text-fg">
            이렇게 사용해요
          </h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-2 border-t border-line pt-5"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-full border border-ink text-sm font-semibold text-ink">
                  {index + 1}
                </span>
                <h3 className="mt-1 text-base font-semibold text-fg">
                  {step.title}
                </h3>
                <p className="text-[15px] text-fg-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section
        aria-labelledby="principle-heading"
        className="border-t border-line bg-surface py-16 sm:py-24"
      >
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
          <div className="flex flex-col gap-3">
            <h2
              id="principle-heading"
              className="text-xl font-semibold text-fg"
            >
              점수 대신 근거를 보여드립니다
            </h2>
            <p className="text-[15px] text-fg-muted">
              합격 가능성을 숫자로 매기지 않습니다. 확인된 내용, 더 확인할 내용,
              정보가 없는 내용을 나눠서 보여드리고, 판단은 직접 하실 수 있게
              돕습니다.
            </p>
          </div>
          <dl className="flex flex-col divide-y divide-line border-y border-line">
            {STATUS_GUIDE.map((item) => (
              <div
                key={item.status}
                className="flex flex-col gap-2 py-5 sm:flex-row sm:items-start sm:gap-6"
              >
                <dt className="sm:w-28 sm:pt-0.5">
                  <StatusBadge status={item.status} />
                </dt>
                <dd className="text-[15px] text-fg-muted">{item.body}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    </>
  );
}

function SampleResult() {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex flex-col">
          <p className="text-sm text-fg-muted">공고와 내 경험 비교</p>
          <p className="font-semibold text-fg">프론트엔드 개발자 (신입)</p>
        </div>
        <span className="shrink-0 rounded-tag border border-line px-2 py-0.5 text-sm text-fg-muted">
          예시
        </span>
      </div>
      <ul className="divide-y divide-line">
        {SAMPLE_ROWS.map((row) => (
          <li
            key={row.requirement}
            className="flex flex-col gap-3 px-5 py-5 sm:px-6"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <StatusBadge status={row.status} />
              <span className="font-medium text-fg">{row.requirement}</span>
            </div>
            {row.quote && (
              <EvidenceQuote source={row.quote.source}>
                {row.quote.text}
              </EvidenceQuote>
            )}
            {row.comment && (
              <p className="text-[15px] text-fg-muted">{row.comment}</p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
