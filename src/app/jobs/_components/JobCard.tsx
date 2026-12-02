import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { jobSourceLabel } from "@/lib/jobs/schema";
import type { Tables } from "@/types/database";
import { JobSourceTag, formatJobDate } from "./JobMeta";

type JobRow = Pick<
  Tables<"job_postings">,
  "id" | "title" | "company" | "source" | "created_at"
>;

/** 목록 카드. 누르면 공고 상세로 이동합니다. */
export function JobCard({ job }: { job: JobRow }) {
  return (
    <Link
      href={`/jobs/${job.id}`}
      className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-5 transition-colors hover:border-line-strong sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold break-words text-fg">{job.title}</h2>
          <p className="text-sm break-words text-fg-muted">
            {job.company ?? "회사명 없음"}
          </p>
        </div>
        <ChevronRight
          className="mt-0.5 size-5 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
        <JobSourceTag label={jobSourceLabel(job.source)} />
        <time dateTime={job.created_at} className="text-fg-subtle">
          {formatJobDate(job.created_at)} 저장
        </time>
      </div>
    </Link>
  );
}
