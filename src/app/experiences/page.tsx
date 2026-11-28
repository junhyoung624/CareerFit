import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/types/job-category";
import { ExperienceCard } from "./_components/ExperienceCard";

export const metadata: Metadata = { title: "내 경험" };

export default async function ExperiencesPage() {
  const { profile } = await requireOnboardedUser("/experiences");
  const category = JOB_CATEGORIES.find((c) => c === profile.job_category);

  // RLS 덕분에 where user_id 조건 없이도 내 경험만 조회됩니다.
  const supabase = await createClient();
  const { data: experiences, error } = await supabase
    .from("experiences")
    .select(
      "id, title, job_category, role, tools, problem, solution, result, updated_at",
    )
    .order("updated_at", { ascending: false });

  const newButton = (
    <Link href="/experiences/new" className={buttonStyles()}>
      <Plus className="size-4" aria-hidden />
      경험 등록
    </Link>
  );

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            내 경험
          </h1>
          <p className="text-sm break-all text-fg-muted">
            {profile.display_name}님
            {category && ` · ${JOB_CATEGORY_LABELS[category]}`}
            {experiences && experiences.length > 0 && (
              <> · {experiences.length}개</>
            )}
          </p>
        </div>
        {experiences && experiences.length > 0 && newButton}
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
          description="프로젝트·업무·활동을 하나씩 등록해 두면, 공고의 요구사항과 근거를 비교할 수 있어요."
          action={newButton}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {experiences.map((experience) => (
            <li key={experience.id}>
              <ExperienceCard experience={experience} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
