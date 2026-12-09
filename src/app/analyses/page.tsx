import type { Metadata } from "next";
import Link from "next/link";
import {
  BriefcaseBusiness,
  ChevronRight,
  ClipboardList,
  History,
  Plus,
} from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { STATUS_META } from "@/components/ui/StatusBadge";
import { countByStatus, parseStoredMatch } from "@/lib/analyses/match";
import { requireOnboardedUser } from "@/lib/auth/session";
import {
  isCurrentJobAnalysis,
  parseStoredJobAnalysis,
} from "@/lib/jobs/analysis";
import { createClient } from "@/lib/supabase/server";
import { MATCH_STATUSES } from "@/types/match";
import { formatJobDate } from "../jobs/_components/JobMeta";
import { MatchButton } from "./_components/MatchButton";

export const metadata: Metadata = { title: "매칭하기" };

/** 매칭 기록을 한 번에 보여줄 개수 (전체 목록·삭제는 W4-2) */
const HISTORY_LIMIT = 20;

/**
 * 매칭 탭 (W3-3b).
 * 내 공고 중 하나를 골라 매칭하고(분석이 없으면 분석부터), 지난 매칭 결과를 모아 봅니다.
 * 공고 상세에는 분석·매칭 버튼을 두지 않습니다: 매칭으로 가는 길을 이 탭 하나로 모음.
 */
export default async function AnalysesPage() {
  await requireOnboardedUser("/analyses");

  // RLS 덕분에 조건 없이도 내 데이터만 조회됨
  const supabase = await createClient();
  const [jobsQuery, experiencesQuery, historyQuery] = await Promise.all([
    supabase
      .from("job_postings")
      // 본문(raw_text)은 길어서 빼고, 분석 여부만 보려고 summary를 가져옴
      .select("id, title, company, summary, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("experiences").select("id", { count: "exact", head: true }),
    supabase
      .from("analyses")
      .select(
        "id, status, result, created_at, job_posting_id, job_postings (title, company)",
      )
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT),
  ]);

  const experienceCount = experiencesQuery.count ?? 0;
  const history = historyQuery.data ?? [];

  // 공고마다 가장 최근 매칭 날짜 (기록은 최신순이라 처음 만난 것이 최근)
  const lastMatchedAt = new Map<string, string>();
  for (const record of history) {
    if (record.status === "done" && !lastMatchedAt.has(record.job_posting_id)) {
      lastMatchedAt.set(record.job_posting_id, record.created_at);
    }
  }

  return (
    <Container className="flex flex-col gap-8 py-8 sm:py-12">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">매칭</h1>
        <p className="text-sm text-fg-muted">
          공고의 필수·우대 역량마다 내 경험에서 근거를 찾아 확인됨 · 확인 필요 ·
          정보 부족으로 나눠 드려요.
          {experienceCount > 0 && (
            <> 지금 경험 {experienceCount}개로 비교해요.</>
          )}
        </p>
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="new-match">
        <h2 id="new-match" className="font-semibold text-fg">
          공고 골라서 내 경험과 매칭하기
        </h2>

        {jobsQuery.error || experiencesQuery.error ? (
          <ErrorBox
            title="공고나 경험을 불러오지 못했습니다"
            description="잠시 후 새로고침해 주세요."
          />
        ) : experienceCount === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="먼저 경험을 등록해 주세요"
            description="매칭은 내가 등록한 경험을 근거로 해요. 이력서를 올리면 AI가 경험 초안을 만들어 드려요."
            action={
              <Link href="/experiences" className={buttonStyles()}>
                <Plus className="size-4" aria-hidden />
                경험 등록하러 가기
              </Link>
            }
          />
        ) : jobsQuery.data.length === 0 ? (
          <EmptyState
            icon={BriefcaseBusiness}
            title="매칭할 공고가 없어요"
            description="내 공고에서 지원하고 싶은 공고를 가져오거나 예시 공고를 추가해 주세요."
            action={
              <Link href="/jobs/new" className={buttonStyles()}>
                <Plus className="size-4" aria-hidden />
                공고 가져오기
              </Link>
            }
          />
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
            {jobsQuery.data.map((job) => {
              const matchedAt = lastMatchedAt.get(job.id);
              return (
                <li
                  key={job.id}
                  className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={`/jobs/${job.id}`}
                      className="font-medium break-words text-fg hover:underline"
                    >
                      {job.title}
                    </Link>
                    <p className="text-sm break-words text-fg-muted">
                      {job.company ?? "회사명 없음"}
                      {matchedAt && (
                        <span className="text-fg-subtle">
                          {" "}
                          · {formatJobDate(matchedAt)} 매칭함
                        </span>
                      )}
                    </p>
                  </div>
                  <MatchButton
                    jobPostingId={job.id}
                    analyzed={isCurrentJobAnalysis(
                      parseStoredJobAnalysis(job.summary),
                    )}
                    variant={matchedAt ? "secondary" : "primary"}
                    align="end"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="match-history">
        <h2 id="match-history" className="font-semibold text-fg">
          매칭 기록
        </h2>

        {historyQuery.error ? (
          <ErrorBox
            title="매칭 기록을 불러오지 못했습니다"
            description="잠시 후 새로고침해 주세요."
          />
        ) : history.length === 0 ? (
          <EmptyState
            icon={History}
            title="아직 매칭한 공고가 없어요"
            description="위에서 공고를 골라 매칭하면 결과가 여기에 쌓여요."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {history.map((record) => (
              <li key={record.id}>
                <HistoryCard
                  id={record.id}
                  status={record.status}
                  result={record.result}
                  createdAt={record.created_at}
                  job={record.job_postings}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Container>
  );
}

function HistoryCard({
  id,
  status,
  result,
  createdAt,
  job,
}: {
  id: string;
  status: string;
  result: unknown;
  createdAt: string;
  job: { title: string; company: string | null } | null;
}) {
  const stored = status === "done" ? parseStoredMatch(result) : null;
  const counts = stored ? countByStatus(stored.items) : null;

  return (
    <Link href={`/analyses/${id}`} className="group block">
      <Card className="flex items-center justify-between gap-3 transition-colors group-hover:bg-paper">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium break-words text-fg">
            {job?.title ?? "삭제된 공고"}
          </p>
          <p className="text-sm text-fg-muted">
            {job?.company ?? "회사명 없음"} · {formatJobDate(createdAt)}
          </p>
          <p className="text-sm text-fg">
            {counts
              ? MATCH_STATUSES.map(
                  (s) => `${STATUS_META[s].label} ${counts[s]}`,
                ).join(" · ")
              : status === "failed"
                ? "매칭 실패"
                : status === "pending"
                  ? "매칭 중이거나 중단됨"
                  : "결과를 읽을 수 없음"}
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-fg-subtle" aria-hidden />
      </Card>
    </Link>
  );
}
