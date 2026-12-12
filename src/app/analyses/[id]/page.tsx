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
import {
  isCurrentStrategy,
  parseStoredStrategy,
  parseStrategySection,
  type StrategySection,
} from "@/lib/analyses/strategy";
import { requireOnboardedUser } from "@/lib/auth/session";
import { experienceAnchor } from "@/lib/experiences/anchor";
import {
  isCurrentJobAnalysis,
  parseStoredJobAnalysis,
  type StoredJobAnalysis,
} from "@/lib/jobs/analysis";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/server";
import { MATCH_STATUSES } from "@/types/match";
import { formatJobDate } from "../../jobs/_components/JobMeta";
import { OriginalLinkButton } from "../../jobs/_components/OriginalLinkButton";
import { JobAnalysisView } from "../_components/JobAnalysisView";
import { MatchButton } from "../_components/MatchButton";
import { StrategyButton } from "../_components/StrategyButton";
import { StrategyView } from "../_components/StrategyView";
import { SupplementForm } from "../_components/SupplementForm";

export const metadata: Metadata = { title: "매칭 결과" };

/**
 * 매칭 결과 (W3-3: 기본 목록, W3-3b: 매칭 탭에서 들어옴 + 공고 분석을 여기서 확인,
 * W3-4: 상태별 색 띠·요약 배지, 근거 경험 카드로 이동, "확인 필요"·"정보 부족" 보충 입력,
 * W4-1: "매칭 결과 | 지원 전략" 탭. 탭은 주소(?tab=strategy)로 바꿔 서버에서 그림 → 새로고침·뒤로 가기에도 유지).
 */
export default async function AnalysisPage(props: PageProps<"/analyses/[id]">) {
  const { id } = await props.params;
  const { reused, tab, section } = await props.searchParams;
  const activeTab: ResultTab = tab === "strategy" ? "strategy" : "match";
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

  // 지금 있는 내 경험 (보충할 경험 고르기 · 근거 경험이 아직 있는지 · 바뀌었는지 비교)
  // 조회 실패면 null: 보충 입력만 숨기고 결과는 그대로 보여줌
  const { data: experiences } = stored
    ? await supabase
        .from("experiences")
        .select("id, title, updated_at")
        .order("updated_at", { ascending: false })
    : { data: null };

  // 이 결과 이후 공고 분석이나 경험이 바뀌었는지 (바뀌었으면 "다시 매칭" 안내)
  let changedSince = false;
  if (stored) {
    changedSince =
      // 공고 분석 방식이 바뀌었으면 다음 매칭 때 분석부터 다시 하므로 결과도 달라짐
      !isCurrentJobAnalysis(jobAnalysis) ||
      (experiences
        ? !isSameMatchInput(stored, {
            jobAnalyzedAt: jobAnalysis.analyzedAt,
            // 매칭할 때와 같은 기준 (최근 수정 순 MATCH_EXPERIENCES_MAX개)
            experiences: experiences
              .slice(0, MATCH_EXPERIENCES_MAX)
              .map((e) => ({ id: e.id, updatedAt: e.updated_at })),
          })
        : // 경험 조회 실패면 공고 분석만 비교 (안내를 못 할 뿐 결과는 그대로 보여줌)
          jobAnalysis.analyzedAt !== stored.jobAnalyzedAt);
  }

  /** 이 공고로 다시 매칭하는 버튼 (공고가 지워졌으면 없음) */
  const retryButton = job && (
    <MatchButton
      jobPostingId={job.id}
      analyzed={isCurrentJobAnalysis(jobAnalysis)}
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
        <div className="flex flex-col gap-5">
          <ResultTabs analysisId={analysis.id} active={activeTab} />
          {activeTab === "strategy" ? (
            <StrategyPanel
              analysisId={analysis.id}
              activeSection={parseStrategySection(section)}
              result={analysis.result}
              items={stored.items}
              jobDeleted={!job}
              experienceIds={
                experiences ? new Set(experiences.map((e) => e.id)) : undefined
              }
              staleNotice={changedSince && retryButton}
            />
          ) : (
            <MatchResultList
              analysisId={analysis.id}
              experiences={experiences?.map(({ id, title }) => ({
                id,
                title,
              }))}
              items={stored.items}
              reused={reused === "1" && !changedSince}
              staleNotice={changedSince && retryButton}
            />
          )}
        </div>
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

type ResultTab = "match" | "strategy";

const RESULT_TABS: { tab: ResultTab; label: string }[] = [
  { tab: "match", label: "매칭 결과" },
  { tab: "strategy", label: "지원 전략" },
];

/**
 * 결과 탭. 링크라서 키보드(Tab·Enter)로 이동되고, 지금 탭은 aria-current로 알려줍니다.
 * scroll={false}: 탭을 바꿔도 페이지 맨 위로 튀지 않게.
 */
function ResultTabs({
  analysisId,
  active,
}: {
  analysisId: string;
  active: ResultTab;
}) {
  return (
    <nav aria-label="결과 보기" className="border-b border-line">
      <ul className="flex gap-1">
        {RESULT_TABS.map(({ tab, label }) => (
          <li key={tab}>
            <Link
              href={
                tab === "match"
                  ? `/analyses/${analysisId}`
                  : `/analyses/${analysisId}?tab=${tab}`
              }
              scroll={false}
              aria-current={active === tab ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex h-11 items-center border-b-2 px-3 text-[15px] transition-colors",
                active === tab
                  ? "border-ink font-semibold text-fg"
                  : "border-transparent text-fg-muted hover:text-fg",
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * 지원 전략 탭 (W4-1).
 * 전략은 "이 매칭 결과 + 그때의 경험"으로 만들므로, 매칭 뒤에 경험이 바뀌었으면 다시 매칭부터 안내합니다.
 */
function StrategyPanel({
  analysisId,
  activeSection,
  result,
  items,
  jobDeleted,
  experienceIds,
  staleNotice,
}: {
  analysisId: string;
  /** 지원 전략 안의 탭 (?section=…) */
  activeSection: StrategySection;
  /** analyses.result (strategy 칸을 꺼내 씀) */
  result: unknown;
  items: CheckedMatchItem[];
  jobDeleted: boolean;
  /** 지금 있는 내 경험 id (조회 실패면 undefined) */
  experienceIds: Set<string> | undefined;
  /** 매칭 뒤에 바뀌었으면 다시 매칭 버튼 (아니면 false) */
  staleNotice: ReactNode;
}) {
  const strategy = parseStoredStrategy(result);

  if (!strategy) {
    if (jobDeleted) {
      return (
        <EmptyState
          title="공고가 삭제되어 지원 전략을 만들 수 없어요"
          description="공고를 다시 등록하고 매칭하면 지원 전략을 만들 수 있어요."
        />
      );
    }
    if (staleNotice) {
      return (
        <EmptyState
          title="다시 매칭한 뒤 만들 수 있어요"
          description="이 결과 이후 공고 분석이나 경험이 바뀌었어요. 바뀐 내용으로 다시 매칭하면 그 결과로 지원 전략을 만들어요."
          action={staleNotice}
        />
      );
    }
    if (items.length === 0) {
      return (
        <EmptyState
          title="지원 전략을 만들 수 없어요"
          description="매칭할 요구사항이 없어요. 공고 분석을 확인해 주세요."
        />
      );
    }
    return (
      <EmptyState
        title="아직 지원 전략이 없어요"
        description="내 경험으로 이 공고에 맞는 이력서 문장, 포트폴리오 순서, 자기소개서 초안, 예상 면접 질문을 만들어 드려요. 복사해서 고쳐 쓰면 돼요."
        action={<StrategyButton analysisId={analysisId} />}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {staleNotice ? (
        <div className="flex flex-col gap-3 rounded-card border border-line bg-paper p-4 text-sm text-fg">
          <p className="flex gap-2">
            <Info
              className="mt-0.5 size-4 shrink-0 text-fg-muted"
              aria-hidden
            />
            이 전략 이후 공고 분석이나 경험이 바뀌었어요. 다시 매칭하면 새
            결과로 지원 전략을 다시 만들 수 있어요.
          </p>
          {staleNotice}
        </div>
      ) : (
        !isCurrentStrategy(strategy) && (
          <div className="flex flex-col gap-3 rounded-card border border-line bg-paper p-4 text-sm text-fg">
            <p className="flex gap-2">
              <Info
                className="mt-0.5 size-4 shrink-0 text-fg-muted"
                aria-hidden
              />
              지원 전략을 만드는 방식이 바뀌었어요. 다시 만들면 새 방식으로
              정리해요.
            </p>
            <StrategyButton
              analysisId={analysisId}
              label="새 방식으로 다시 만들기"
            />
          </div>
        )
      )}
      <StrategyView
        analysisId={analysisId}
        strategy={strategy}
        activeSection={activeSection}
        existingExperienceIds={experienceIds}
      />
    </div>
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
  analysisId,
  experiences,
  items,
  reused,
  staleNotice,
}: {
  analysisId: string;
  /** 지금 있는 내 경험 (조회 실패면 undefined) */
  experiences: ExperienceOption[] | undefined;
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

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-fg-muted">요구사항 {items.length}개</span>
        {MATCH_STATUSES.map((status) => (
          <StatusBadge key={status} status={status} count={counts[status]} />
        ))}
      </div>

      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.requirementId}>
            <MatchItemCard
              item={item}
              analysisId={analysisId}
              experiences={experiences}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

type ExperienceOption = { id: string; title: string };

function MatchItemCard({
  item,
  analysisId,
  experiences,
}: {
  item: CheckedMatchItem;
  analysisId: string;
  experiences: ExperienceOption[] | undefined;
}) {
  // 근거 경험이 지워졌으면 링크 없이 제목만 (경험 조회 실패면 일단 링크)
  const exists = (id: string) =>
    !experiences || experiences.some((e) => e.id === id);
  // 보충할 경험 기본값: AI가 근거로 든 경험 중 지금도 있는 첫 번째
  const defaultExperienceId = item.evidence.find((e) =>
    exists(e.experienceId),
  )?.experienceId;
  const canSupplement = item.status !== "confirmed" && experiences;

  return (
    <Card
      className={`flex flex-col gap-3 border-l-4 ${STATUS_META[item.status].bar}`}
    >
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
            exists(evidence.experienceId) ? (
              // Link(클라이언트 이동)는 history.pushState라 CSS :target이 갱신되지 않음
              // → 일반 <a>로 페이지를 새로 열어 목록에서 해당 카드가 강조되게 함
              <a
                href={`/experiences#${experienceAnchor(evidence.experienceId)}`}
                className="underline underline-offset-2 hover:text-fg"
              >
                {evidence.experienceTitle}
              </a>
            ) : (
              `${evidence.experienceTitle} (삭제된 경험)`
            )
          }
        >
          {evidence.quote}
        </EvidenceQuote>
      ))}

      {/* 확인 필요인데 근거 문장이 없을 때: 억지 근거 대신 없다는 사실을 알림 (W3-5) */}
      {item.status === "needs_check" && item.evidence.length === 0 && (
        <p className="flex items-start gap-1.5 rounded-card border border-line bg-paper px-3 py-2 text-sm text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          AI가 근거로 든 경험 문장이 없어요. 위 설명을 참고해 관련 경험을
          확인하거나 보충해 주세요.
        </p>
      )}

      {item.notes.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-fg-muted">
          {item.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      )}

      {canSupplement && (
        <SupplementForm
          analysisId={analysisId}
          experiences={experiences}
          defaultExperienceId={defaultExperienceId}
        />
      )}
    </Card>
  );
}
