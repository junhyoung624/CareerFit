import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, FileUp, Plus } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import { experienceAnchor } from "@/lib/experiences/anchor";
import { createClient } from "@/lib/supabase/server";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/types/job-category";
import { ExperienceCard } from "../_components/ExperienceCard";

export const metadata: Metadata = { title: "내 경험" };

export default async function ExperiencesPage() {
  const { profile } = await requireOnboardedUser("/experiences");
  const category = JOB_CATEGORIES.find((c) => c === profile.job_category);

  // RLS 덕분에 where user_id 조건 없이도 내 경험만 조회됩니다.
  const supabase = await createClient();
  const [{ data: experiences, error }, { data: resume }] = await Promise.all([
    supabase
      .from("experiences")
      .select(
        "id, title, job_category, role, tools, work, problem, solution, result, updated_at",
      )
      .order("updated_at", { ascending: false }),
    // 이력서가 있으면 바로 초안 화면으로, 없으면 업로드 화면으로
    supabase.from("resumes").select("id").maybeSingle(),
  ]);
  const resumeHref = resume ? "/experiences/drafts" : "/resume";

  // 기본 경로는 이력서(진한 버튼), 직접 입력은 보조 경로(옅은 버튼)
  const resumeButton = (label: string) => (
    <Link href={resumeHref} className={buttonStyles()}>
      <FileUp className="size-4" aria-hidden />
      {label}
    </Link>
  );
  const manualButton = (label: string) => (
    <Link
      href="/experiences/new"
      className={buttonStyles({ variant: "secondary" })}
    >
      <Plus className="size-4" aria-hidden />
      {label}
    </Link>
  );

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            {profile.display_name}님 경험
          </h1>
          <p className="text-sm break-all text-fg-muted">
            {profile.display_name}
            {category && ` · ${JOB_CATEGORY_LABELS[category]}`}
            {experiences && experiences.length > 0 && (
              <> · {experiences.length}개</>
            )}
          </p>
        </div>
        {experiences && experiences.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {resumeButton("이력서로 경험 추가")}
            {manualButton("직접 등록")}
          </div>
        )}
      </div>

      {error ? (
        <ErrorBox
          title="경험 목록을 불러오지 못했습니다"
          description="잠시 후 새로고침해 주세요."
        />
      ) : experiences.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="아직 등록한 경험이 없어요"
          description="이력서를 올리면 AI가 프로젝트별 경험 초안을 만들어 드려요. 이력서가 없다면 직접 입력할 수도 있어요."
          action={
            <div className="flex flex-wrap gap-2">
              {resumeButton("이력서로 시작하기")}
              {manualButton("직접 입력하기")}
            </div>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {experiences.map((experience) => (
            <li
              key={experience.id}
              // 매칭 결과의 근거 링크(#experience-{id})로 오면 이 카드로 스크롤하고 테두리로 표시
              id={experienceAnchor(experience.id)}
              className="scroll-mt-24 rounded-card target:ring-2 target:ring-ink target:ring-offset-2"
            >
              <ExperienceCard experience={experience} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
