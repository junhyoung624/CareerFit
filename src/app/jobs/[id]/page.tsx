import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronDown, Info, Pencil } from "lucide-react";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { parseStoredJobAnalysis } from "@/lib/jobs/analysis";
import { jobSourceLabel } from "@/lib/jobs/schema";
import { createClient } from "@/lib/supabase/server";
import { DeleteJobButton } from "../_components/DeleteJobButton";
import { JobSourceTag, formatJobDate } from "../_components/JobMeta";
import { AnalyzeJobButton } from "./_components/AnalyzeJobButton";
import { JobAnalysisView } from "./_components/JobAnalysisView";
import { OriginalLinkButton } from "./_components/OriginalLinkButton";

export const metadata: Metadata = { title: "공고 상세" };

export default async function JobDetailPage(props: PageProps<"/jobs/[id]">) {
  const { id } = await props.params;
  await requireOnboardedUser(`/jobs/${id}`);

  // 주소에 이상한 값이 들어오면 DB에 묻지 않고 바로 404
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("job_postings")
    .select("id, title, company, source, url, raw_text, summary, created_at")
    .eq("id", id)
    .maybeSingle();

  // 조회 실패 → app/error.tsx(에러 화면 + 다시 시도)가 대신 보임
  if (error) throw new Error(`공고를 불러오지 못했습니다: ${error.message}`);
  // 없는 id이거나 남의 공고(RLS가 숨김)면 둘 다 "없음" → 404
  if (!job) notFound();

  const textLength = job.raw_text?.length ?? 0;
  // 아직 분석 안 했거나 본문을 고쳐서 비워졌으면 null
  const stored = parseStoredJobAnalysis(job.summary);

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/jobs"
        className="inline-flex items-center gap-1 self-start text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />내 공고
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          {/* 수정·삭제는 제목 옆 (제목이 길면 다음 줄로) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words text-fg">
              {job.title}
            </h1>
            <div className="flex items-center gap-1">
              <Link
                href={`/jobs/${job.id}/edit`}
                className={buttonStyles({ variant: "ghost", size: "sm" })}
              >
                <Pencil className="size-4" aria-hidden />
                수정
              </Link>
              <DeleteJobButton id={job.id} title={job.title} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-fg-muted">
            <span className="break-words">{job.company ?? "회사명 없음"}</span>
            <JobSourceTag label={jobSourceLabel(job.source)} />
            <time dateTime={job.created_at} className="text-fg-subtle">
              {formatJobDate(job.created_at)} 저장
            </time>
          </div>
        </div>
        {/* 분석 전: 분석하기는 오른쪽 위 / 분석 후: 결과 카드 머리로 이동 */}
        {!stored && <AnalyzeJobButton jobId={job.id} size="md" />}
      </div>

      {job.source === "sample" && (
        <div className="flex gap-3 rounded-card border border-line bg-paper p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden />
          <p className="text-fg-muted">
            <span className="font-medium text-fg">예시 공고</span> · 체험용으로
            만든 가상의 회사·공고예요. 실제로 지원할 수는 없어요.
          </p>
        </div>
      )}

      {stored ? (
        <JobAnalysisView
          jobId={job.id}
          stored={stored}
          rawText={job.raw_text ?? ""}
          url={job.url}
        />
      ) : (
        <p className="text-sm text-fg-muted">
          AI가 공고에서 필수·우대 역량, 기술, 경력 조건을 뽑아 원문 근거와 함께
          정리해 드려요.
        </p>
      )}

      {/* 분석 후에는 화면이 길어지지 않게 본문을 접어 둠 (근거 대조할 때 펼쳐 보기) */}
      {stored ? (
        <details className="group rounded-card border border-line bg-surface">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 select-none marker:hidden hover:bg-paper sm:px-6">
            <span className="font-semibold text-fg">공고 본문 보기</span>
            <span className="flex items-center gap-2 text-sm text-fg-subtle">
              {textLength.toLocaleString()}자
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </span>
          </summary>
          <div className="border-t border-line px-5 py-5 sm:px-6">
            <JobBodyText text={job.raw_text} />
          </div>
        </details>
      ) : (
        <Card padding="lg" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="flex items-baseline gap-2 font-semibold text-fg">
              공고 본문
              <span className="text-sm font-normal text-fg-subtle">
                {textLength.toLocaleString()}자
              </span>
            </h2>
            {job.url && <OriginalLinkButton url={job.url} />}
          </div>
          <JobBodyText text={job.raw_text} />
        </Card>
      )}
    </Container>
  );
}

/** 저장된 줄바꿈을 그대로 보여줌. 긴 URL·영문도 화면 밖으로 넘치지 않게 break-words */
function JobBodyText({ text }: { text: string | null }) {
  return (
    <div className="text-[15px] leading-relaxed break-words whitespace-pre-wrap text-fg">
      {text || "저장된 본문이 없어요."}
    </div>
  );
}
