import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseBusiness, Plus } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { JobCard } from "../_components/JobCard";
import { SampleJobSection } from "../_components/SampleJobSection";

export const metadata: Metadata = { title: "내 공고" };

export default async function JobsPage() {
  const { profile } = await requireOnboardedUser("/jobs");

  // RLS 덕분에 where user_id 조건 없이도 내 공고만 조회됩니다.
  // 목록에는 본문(raw_text)이 필요 없으므로 가져오지 않음 (공고 하나에 수천 자)
  const supabase = await createClient();
  const { data: jobs, error } = await supabase
    .from("job_postings")
    .select("id, title, company, source, created_at")
    .order("created_at", { ascending: false });

  const importButton = (
    <Link href="/jobs/new" className={buttonStyles()}>
      <Plus className="size-4" aria-hidden />
      공고 가져오기
    </Link>
  );

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            내 공고
          </h1>
          <p className="text-sm text-fg-muted">
            저장한 공고는 나만 볼 수 있어요.
            {jobs && jobs.length > 0 && <> · {jobs.length}개</>}
          </p>
        </div>
        {jobs && jobs.length > 0 && importButton}
      </div>

      {error ? (
        <ErrorBox
          title="공고 목록을 불러오지 못했습니다"
          description="잠시 후 새로고침해 주세요."
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="아직 저장한 공고가 없어요"
          description="지원하고 싶은 공고의 주소를 넣거나, 공고 페이지를 PDF로 저장해 올리면 내 경험과 맞춰 볼 수 있어요. 아직 고른 공고가 없다면 예시 공고로 먼저 체험해 보세요."
          action={
            <div className="flex flex-col gap-6">
              <div>{importButton}</div>
              <div className="border-t border-line pt-5">
                <SampleJobSection jobCategory={profile.job_category} />
              </div>
            </div>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {jobs.map((job) => (
            <li key={job.id}>
              <JobCard job={job} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
