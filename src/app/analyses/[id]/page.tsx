import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown, Info } from "lucide-react";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { STATUS_META, StatusBadge } from "@/components/ui/StatusBadge";
import {
  countByStatus,
  isSameMatchInput,
  MATCH_EXPERIENCES_MAX,
  parseStoredMatch,
  REQUIREMENT_KIND_LABEL,
  type CheckedMatchItem,
} from "@/lib/analyses/match";
import { requireOnboardedUser } from "@/lib/auth/session";
import {
  parseStoredJobAnalysis,
  type StoredJobAnalysis,
} from "@/lib/jobs/analysis";
import { createClient } from "@/lib/supabase/server";
import { MATCH_STATUSES } from "@/types/match";
import { formatJobDate } from "../../jobs/_components/JobMeta";
import { OriginalLinkButton } from "../../jobs/_components/OriginalLinkButton";
import { JobAnalysisView } from "../_components/JobAnalysisView";
import { MatchButton } from "../_components/MatchButton";

export const metadata: Metadata = { title: "매칭 결과" };

/**
 * 매칭 결과 (W3-3: 기본 목록, W3-3b: 매칭 탭에서 들어옴 + 공고 분석을 여기서 확인).
 * 색·아이콘 정리, 근거 경험 카드로 이동, "확인 필요" 보충 입력은 W3-4에서 다듬습니다.
 */
export default async function AnalysisPage(props: PageProps<"/analyses/[id]">) {
  const { id } = await props.params;
  const { reused } = await props.searchParams;
  await requireOnboardedUser(`/analyses/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: analysis, error } = await supabase
    .from("analyses")
    .select(
      "id, status, result, error, created_at, job_postings (id, title, company, summary, raw_text, url)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error)
    throw new Error(`매칭 결과를 불러오지 못했습니다: ${error.message}`);
  // 없는 id이거나 남의 결과(RLS가 숨김)
  if (!analysis) notFound();

  const job = analysis.job_postings;
  const stored = parseStoredMatch(analysis.result);
  // 공고의 "지금" 분석 (본문을 고치면 비워짐 → null)
  const jobAnalysis = parseStoredJobAnalysis(job?.summary);

  // 이 결과 이후 공고 분석이나 경험이 바뀌었는지 (바뀌었으면 "다시 매칭" 안내)
  let changedSince = false;
  if (stored) {
    const { data: experiences } = await supabase
      .from("experiences")
      .select("id, updated_at")
      .order("updated_at", { ascending: false })
      .limit(MATCH_EXPERIENCES_MAX);
    changedSince =
      !jobAnalysis ||
      (experiences
        ? !isSameMatchInput(stored, {
            jobAnalyzedAt: jobAnalysis.analyzedAt,
            experiences: experiences.map((e) => ({
              id: e.id,
              updatedAt: e.updated_at,
            })),
          })
        : // 경험 조회 실패면 공고 분석만 비교 (안내를 못 할 뿐 결과는 그대로 보여줌)
          jobAnalysis.analyzedAt !== stored.jobAnalyzedAt);
  }

  /** 이 공고로 다시 매칭하는 버튼 (공고가 지워졌으면 없음) */
  const retryButton = job && (
    <MatchButton
      jobPostingId={job.id}
      analyzed={jobAnalysis !== null}
      variant="secondary"
    />
  );

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/analyses"
        className="inline-flex items-center gap-1 self-start text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />
        매칭
      </Link>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words text-fg">
          {job?.title ?? "삭제된 공고"} 매칭 결과
        </h1>
        <p className="text-sm text-fg-muted">
          {job?.company ?? "회사명 없음"} · {formatJobDate(analysis.created_at)}{" "}
          매칭
          {job && (
            <>
              {" · "}
              <Link
                href={`/jobs/${job.id}`}
                className="underline underline-offset-2 hover:text-fg"
              >
                공고 보기
              </Link>
            </>
          )}
        </p>
      </div>

      {analysis.status === "pending" ? (
        <EmptyState
          title="아직 매칭하고 있거나 중간에 멈췄어요"
          description="잠시 후 새로고침해 주세요. 몇 분이 지나도 그대로라면 다시 매칭해 주세요."
          action={retryButton}
        />
      ) : analysis.status === "failed" ? (
        <ErrorBox
          title="매칭하지 못했어요"
          description={analysis.error ?? "다시 시도해 주세요."}
          action={retryButton}
        />
      ) : !stored ? (
        <ErrorBox
          title="매칭 결과를 읽을 수 없어요"
          description="저장된 결과의 형식이 맞지 않아요. 다시 매칭해 주세요."
          action={retryButton}
        />
      ) : (
        <MatchResultList
          items={stored.items}
          reused={reused === "1" && !changedSince}
          staleNotice={changedSince && retryButton}
        />
      )}

      {job && (
        <JobAnalysisSection
          jobPostingId={job.id}
          jobAnalysis={jobAnalysis}
          rawText={job.raw_text ?? ""}
          url={job.url}
        />
      )}
    </Container>
  );
}

/**
 * 매칭의 요구사항은 전부 공고 분석에서 옵니다. 분석이 틀리면 매칭도 틀리므로
 * 결과 아래에서 바로 확인하고, 이상하면 다시 분석하고 매칭할 수 있게 합니다. (기본은 접어 둠)
 */
function JobAnalysisSection({
  jobPostingId,
  jobAnalysis,
  rawText,
  url,
}: {
  jobPostingId: string;
  jobAnalysis: StoredJobAnalysis | null;
  rawText: string;
  url: string | null;
}) {
  return (
    <details className="group rounded-card border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 select-none marker:hidden hover:bg-paper sm:px-6">
        <span className="flex flex-col gap-0.5">
          <span className="font-semibold text-fg">AI 공고 분석 보기</span>
          <span className="text-sm text-fg-subtle">
            요구사항은 이 분석에서 뽑았어요. 빠지거나 다르게 읽은 게 있는지
            확인해 보세요.
          </span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-fg-subtle transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="flex flex-col gap-5 border-t border-line px-5 py-5 sm:px-6">
        {jobAnalysis ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-sm text-fg-subtle">
                {formatJobDate(jobAnalysis.analyzedAt)} 분석 · 항목을 누르면
                공고 원문 근거가 보여요
              </p>
              <div className="flex flex-wrap items-start gap-2">
                {url && <OriginalLinkButton url={url} />}
                <MatchButton
                  jobPostingId={jobPostingId}
                  analyzed
                  reanalyze
                  align="end"
                />
              </div>
            </div>
            <JobAnalysisView stored={jobAnalysis} rawText={rawText} />
          </>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-fg">
              공고 본문이 바뀌어 분석이 비워졌어요. 다시 매칭하면 새 본문으로
              분석부터 해요.
            </p>
            <MatchButton jobPostingId={jobPostingId} analyzed={false} />
          </div>
        )}
      </div>
    </details>
  );
}

function MatchResultList({
  items,
  reused,
  staleNotice,
}: {
  items: CheckedMatchItem[];
  /** 입력이 같아 AI를 다시 부르지 않고 이 결과로 왔는지 */
  reused: boolean;
  /** 매칭 뒤에 공고 분석이 바뀌었으면 다시 매칭 버튼 (아니면 false) */
  staleNotice: ReactNode;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="매칭할 요구사항이 없어요"
        description="공고 분석에서 필수·우대 역량을 찾지 못했어요."
      />
    );
  }

  const counts = countByStatus(items);

  return (
    <div className="flex flex-col gap-4">
      {reused && (
        <p
          role="status"
          className="flex gap-2 rounded-card border border-line bg-paper p-3 text-sm text-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden />
          공고와 경험이 지난 매칭 때와 같아서 지난 결과를 보여드려요. 경험을
          수정하거나 추가하면 새로 매칭해요.
        </p>
      )}

      {staleNotice && (
        <div className="flex flex-col gap-3 rounded-card border border-line bg-paper p-4 text-sm text-fg">
          <p className="flex gap-2">
            <Info
              className="mt-0.5 size-4 shrink-0 text-fg-muted"
              aria-hidden
            />
            이 결과 이후 공고 분석이나 경험이 바뀌었어요. 다시 매칭하면 바뀐
            내용으로 비교해요.
          </p>
          {staleNotice}
        </div>
      )}

      <p className="text-sm text-fg-muted">
        요구사항 {items.length}개 ·{" "}
        {MATCH_STATUSES.map(
          (status) => `${STATUS_META[status].label} ${counts[status]}`,
        ).join(" · ")}
      </p>

      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.requirementId}>
            <MatchItemCard item={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MatchItemCard({ item }: { item: CheckedMatchItem }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={item.status} />
        <span className="text-sm text-fg-subtle">
          {REQUIREMENT_KIND_LABEL[item.kind]}
        </span>
      </div>
      <h2 className="font-semibold break-words text-fg">{item.requirement}</h2>
      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm text-fg-muted select-none marker:hidden hover:text-fg">
          공고 원문
          <ChevronDown
            className="size-4 transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <EvidenceQuote className="mt-2">{item.source}</EvidenceQuote>
      </details>
      {item.comment && (
        <p className="text-[15px] leading-relaxed text-fg">{item.comment}</p>
      )}

      {item.evidence.map((evidence) => (
        <EvidenceQuote
          key={`${evidence.experienceId}-${evidence.quote}`}
          source={
            <Link
              href={`/experiences/${evidence.experienceId}/edit`}
              className="underline underline-offset-2 hover:text-fg"
            >
              {evidence.experienceTitle}
            </Link>
          }
        >
          {evidence.quote}
        </EvidenceQuote>
      ))}

      {item.notes.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-fg-muted">
          {item.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
