import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, ClipboardList, FileUp, Plus } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import { experienceAnchor } from "@/lib/experiences/anchor";
import { createClient } from "@/lib/supabase/server";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/types/job-category";
import { ResumeUploader } from "../../resume/_components/ResumeUploader";
import { ExperienceCard } from "../_components/ExperienceCard";

export const metadata: Metadata = { title: "내 경험" };

export default async function ExperiencesPage(
  props: PageProps<"/experiences">,
) {
  const { user, profile } = await requireOnboardedUser("/experiences");
  const { created, skipped } = await props.searchParams;
  // 이력서로 경험을 만든 직후 (?created=3&skipped=1)
  const createdCount = toCount(created);
  const skippedCount = toCount(skipped) ?? 0;
  const category = JOB_CATEGORIES.find((c) => c === profile.job_category);

  // RLS 덕분에 where user_id 조건 없이도 내 경험만 조회됩니다.
  const supabase = await createClient();
  const { data: experiences, error } = await supabase
    .from("experiences")
    .select(
      "id, title, job_category, role, tools, work, problem, solution, result, updated_at, ai_draft",
    )
    .order("updated_at", { ascending: false });
  // 경험이 없을 때만: 이 화면에서 바로 이력서를 올림 (이미 올린 이력서가 있으면 교체 확인을 띄우려고 조회)
  const isEmpty = !error && experiences.length === 0;
  const { data: resume } = isEmpty
    ? await supabase
        .from("resumes")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };
  // 이력서를 올리면 AI가 경험을 바로 만들어 저장함 (이미 있으면 이력서 화면에서 다시 만들기)
  const resumeHref = "/resume";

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

      {createdCount !== undefined && (
        <p
          role="status"
          className="flex gap-2 rounded-control bg-confirmed-soft px-4 py-3 text-sm text-fg"
        >
          <CircleCheck
            className="mt-0.5 size-4 shrink-0 text-confirmed"
            aria-hidden
          />
          <span>
            {createdCount > 0
              ? `이력서에서 경험 ${createdCount}개를 만들었어요. "AI 초안 · 확인 전" 경험을 눌러 이력서 원문과 비교해 보세요.`
              : "새로 만든 경험이 없어요."}
            {skippedCount > 0 &&
              ` 제목이 비슷한 경험이 이미 있어 ${skippedCount}개는 건너뛰었어요.`}
          </span>
        </p>
      )}

      {error ? (
        <ErrorBox
          title="경험 목록을 불러오지 못했습니다"
          description="잠시 후 새로고침해 주세요."
        />
      ) : isEmpty ? (
        <EmptyExperiences
          userId={user.id}
          hasResume={Boolean(resume)}
          manualButton={manualButton("직접 입력하기")}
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

/**
 * 경험이 없을 때: 이력서 화면으로 보내지 않고 여기서 바로 PDF를 올리면
 * 글자 추출 → AI 경험 만들기 → 이 목록으로 돌아옴. 직접 입력은 보조 경로.
 * 실패하면 업로더가 이유를 보여주고, 다시 하려면 PDF를 다시 올림 (따로 버튼 없음).
 * (EmptyState 대신 Card: 업로드 칸이 점선이라 점선 안에 점선이 겹치지 않게)
 */
function EmptyExperiences({
  userId,
  hasResume,
  manualButton,
}: {
  userId: string;
  hasResume: boolean;
  manualButton: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <ClipboardList
          className="size-6 text-fg-subtle"
          aria-hidden
          strokeWidth={1.75}
        />
        <h2 className="text-base font-semibold text-fg">
          아직 등록한 경험이 없어요
        </h2>
        <p className="max-w-prose text-sm text-fg-muted">
          이력서 PDF를 올리면 AI가 프로젝트별로 경험을 정리해 바로 저장해요.
          저장된 경험은 언제든 고칠 수 있어요.
        </p>
      </div>

      <ResumeUploader userId={userId} hasResume={hasResume} />

      <div className="flex flex-col items-start gap-2 border-t border-line pt-4">
        <p className="text-sm text-fg-muted">
          이력서가 없다면 직접 입력할 수도 있어요.
        </p>
        {manualButton}
      </div>
    </Card>
  );
}

/** 주소의 숫자 값 (?created=3). 없거나 이상하면 undefined */
function toCount(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\d{1,3}$/.test(value)) return undefined;
  return Number(value);
}
