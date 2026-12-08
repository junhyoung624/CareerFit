import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, Pencil } from "lucide-react";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { jobSourceLabel } from "@/lib/jobs/schema";
import { createClient } from "@/lib/supabase/server";
import { DeleteJobButton } from "../_components/DeleteJobButton";
import { JobSourceTag, formatJobDate } from "../_components/JobMeta";
import { OriginalLinkButton } from "../_components/OriginalLinkButton";

export const metadata: Metadata = { title: "공고 상세" };

/**
 * 공고 상세: 본문 보기 · 수정 · 삭제만 합니다.
 * 공고 분석과 매칭은 매칭 탭(/analyses)에서 한 번에 합니다 (W3-3b).
 */
export default async function JobDetailPage(props: PageProps<"/jobs/[id]">) {
  const { id } = await props.params;
  await requireOnboardedUser(`/jobs/${id}`);

  // 주소에 이상한 값이 들어오면 DB에 묻지 않고 바로 404
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("job_postings")
    .select("id, title, company, source, url, raw_text, created_at")
    .eq("id", id)
    .maybeSingle();

  // 조회 실패 → app/error.tsx(에러 화면 + 다시 시도)가 대신 보임
  if (error) throw new Error(`공고를 불러오지 못했습니다: ${error.message}`);
  // 없는 id이거나 남의 공고(RLS가 숨김)면 둘 다 "없음" → 404
  if (!job) notFound();

  const textLength = job.raw_text?.length ?? 0;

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
