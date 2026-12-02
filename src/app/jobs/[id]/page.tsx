import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Info, Pencil, Sparkles } from "lucide-react";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { jobSourceLabel } from "@/lib/jobs/schema";
import { createClient } from "@/lib/supabase/server";
import { DeleteJobButton } from "../_components/DeleteJobButton";
import { JobSourceTag, formatJobDate } from "../_components/JobMeta";

export const metadata: Metadata = { title: "공고 상세" };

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
          <h1 className="text-2xl font-semibold tracking-tight break-words text-fg">
            {job.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-fg-muted">
            <span className="break-words">{job.company ?? "회사명 없음"}</span>
            <JobSourceTag label={jobSourceLabel(job.source)} />
            <time dateTime={job.created_at} className="text-fg-subtle">
              {formatJobDate(job.created_at)} 저장
            </time>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-1">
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

      {job.source === "sample" && (
        <div className="flex gap-3 rounded-card border border-line bg-paper p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden />
          <p className="text-fg-muted">
            <span className="font-medium text-fg">예시 공고</span> · 체험용으로
            만든 가상의 회사·공고예요. 실제로 지원할 수는 없어요.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* W3-2에서 공고 분석으로 연결 */}
        <Button disabled aria-describedby="analyze-soon">
          <Sparkles className="size-4" aria-hidden />이 공고로 분석하기
        </Button>
        {job.url && (
          // noopener: 새 탭의 외부 사이트가 window.opener로 이 탭을 조작하지 못하게
          // noreferrer: 외부 사이트에 우리 주소(Referer)를 보내지 않음
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonStyles({ variant: "secondary" })}
          >
            <ExternalLink className="size-4" aria-hidden />
            원문 보기
            <span className="sr-only">(새 탭에서 열림)</span>
          </a>
        )}
        <p id="analyze-soon" className="text-sm text-fg-subtle">
          AI 분석은 준비 중이에요.
        </p>
      </div>

      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-fg">공고 본문</h2>
          <span className="text-sm text-fg-subtle">
            {textLength.toLocaleString()}자
          </span>
        </div>
        {/* 저장된 줄바꿈을 그대로 보여줌. 긴 URL·영문도 화면 밖으로 넘치지 않게 break-words */}
        <div className="text-[15px] leading-relaxed break-words whitespace-pre-wrap text-fg">
          {job.raw_text || "저장된 본문이 없어요."}
        </div>
      </Card>
    </Container>
  );
}
