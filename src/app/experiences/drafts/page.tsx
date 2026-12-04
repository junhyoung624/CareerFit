import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CircleCheck,
  FileQuestion,
  FileText,
  FileUp,
} from "lucide-react";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import {
  effectiveDraftStatus,
  findSavedExperience,
  findSimilarExperience,
  parseStoredDrafts,
} from "@/lib/experiences/drafts";
import { countTextChars, MIN_TEXT_CHARS } from "@/lib/resumes/schema";
import { createClient } from "@/lib/supabase/server";
import { DraftCard } from "./_components/DraftCard";
import { GenerateDraftsButton } from "./_components/GenerateDraftsButton";

export const metadata: Metadata = { title: "경험 초안" };

const REGENERATE_CONFIRM =
  "초안을 다시 만들까요?\n아직 저장하지 않은 초안은 사라져요. 이미 저장한 경험은 그대로 남아요.";

export default async function DraftsPage(
  props: PageProps<"/experiences/drafts">,
) {
  const { user } = await requireOnboardedUser("/experiences/drafts");
  const { saved } = await props.searchParams;
  const savedParam = typeof saved === "string" ? saved : undefined;

  const supabase = await createClient();
  const [resumeQuery, experiencesQuery] = await Promise.all([
    supabase
      .from("resumes")
      .select("file_name, extracted_text, drafts, drafts_created_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    // 비슷한 경험 표시용: 제목만
    supabase.from("experiences").select("id, title"),
  ]);

  const resume = resumeQuery.data;
  const experiences = experiencesQuery.data ?? [];
  const hasError = Boolean(resumeQuery.error || experiencesQuery.error);
  const drafts = parseStoredDrafts(resume?.drafts);
  const version = resume?.drafts_created_at;
  const tooLittleText =
    resume && countTextChars(resume.extracted_text) < MIN_TEXT_CHARS;

  // 저장한 경험이 지금도 있는지 맞춰 본 "실제 상태" (내 경험에서 지웠으면 다시 검토 전)
  const views = drafts.map((draft) => {
    const savedExperience = findSavedExperience(draft, experiences);
    const status = effectiveDraftStatus(draft, savedExperience);
    return {
      draft,
      status,
      savedExperience,
      savedButDeleted: draft.status === "saved" && status === "pending",
    };
  });
  const pendingCount = views.filter((v) => v.status === "pending").length;
  const savedCount = views.filter((v) => v.status === "saved").length;
  const justSaved =
    savedParam !== undefined && views[Number(savedParam)]?.status === "saved";

  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/experiences"
        className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />내 경험으로
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            이력서로 경험 초안 만들기
          </h1>
          <p className="max-w-prose text-sm text-fg-muted">
            AI가 이력서를 경험별로 나눠 초안을 만들어요. 초안은 저장되지 않고,
            직접 확인하고 고친 것만 내 경험에 저장돼요.
          </p>
        </div>
        {version && drafts.length > 0 && (
          <GenerateDraftsButton
            label="다시 만들기"
            variant="secondary"
            confirmMessage={REGENERATE_CONFIRM}
          />
        )}
      </div>

      {/* 이력서가 있으면 /experiences의 버튼이 이 화면으로 바로 오므로, 여기서 이력서를 바꾸러 갈 길을 둠 */}
      {resume && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
          <FileText className="size-4 shrink-0" aria-hidden />
          <span className="break-all">
            사용 중인 이력서:{" "}
            <span className="text-fg">{resume.file_name}</span>
          </span>
          <Link
            href="/resume"
            className="text-fg underline underline-offset-2 hover:text-ink-hover"
          >
            이력서 바꾸기
          </Link>
        </p>
      )}

      {hasError ? (
        <ErrorBox
          title="정보를 불러오지 못했습니다"
          description="잠시 후 새로고침해 주세요."
        />
      ) : !resume ? (
        <EmptyState
          icon={FileUp}
          title="먼저 이력서를 올려 주세요"
          description="이력서 PDF를 올리면 그 내용으로 경험 초안을 만들 수 있어요."
          action={
            <Link href="/resume" className={buttonStyles()}>
              이력서 올리기
            </Link>
          }
        />
      ) : tooLittleText ? (
        <EmptyState
          icon={FileQuestion}
          title="이력서에서 글자를 거의 읽지 못했어요"
          description="스캔했거나 이미지로 만든 PDF는 읽을 수 없어요. 글자를 선택할 수 있는 PDF로 다시 올려 주세요."
          action={
            <Link href="/resume" className={buttonStyles()}>
              이력서 다시 올리기
            </Link>
          }
        />
      ) : !version ? (
        // 아직 한 번도 만들지 않음
        <Card className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="font-semibold break-all text-fg">
              {resume.file_name}
            </p>
            <ul className="list-disc pl-5 text-sm text-fg-muted">
              <li>이력서에 적힌 내용만 쓰고, 없는 칸은 비워 둬요.</li>
              <li>초안마다 이력서 원문 근거를 함께 보여줘요.</li>
              <li>이메일·전화번호·내 이름은 가린 뒤 AI에 보내요.</li>
            </ul>
          </div>
          <GenerateDraftsButton label="경험 초안 만들기" />
        </Card>
      ) : drafts.length === 0 ? (
        <EmptyState
          icon={FileQuestion}
          title="이력서에서 경험을 찾지 못했어요"
          description="프로젝트·업무에서 한 일이 적힌 줄이 있어야 초안을 만들 수 있어요. 다시 시도하거나 직접 입력해 주세요."
          action={
            <div className="flex flex-wrap gap-2">
              <GenerateDraftsButton label="다시 만들기" />
              <Link
                href="/experiences/new"
                className={buttonStyles({ variant: "secondary" })}
              >
                직접 입력하기
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {justSaved && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-control bg-confirmed-soft px-4 py-3 text-sm text-fg"
            >
              <CircleCheck className="size-4 text-confirmed" aria-hidden />내
              경험에 저장했어요.
            </p>
          )}
          <p className="text-sm text-fg-muted">
            초안 {drafts.length}개 · 검토 전 {pendingCount}개 · 저장{" "}
            {savedCount}개
          </p>
          {/* 1열: 초안은 한 장씩 읽고 판단하는 작업이라, 2열이면 카드 높이가 달라 빈 공간이 생기고 읽는 순서도 헷갈림 */}
          <ul className="flex flex-col gap-4">
            {views.map((view, index) => (
              // 초안은 순서로 구분 (다시 만들면 version이 바뀌어 전체가 새로 그려짐)
              <li key={`${version}-${index}`}>
                <DraftCard
                  draft={view.draft}
                  index={index}
                  version={version}
                  status={view.status}
                  savedExperience={view.savedExperience}
                  savedButDeleted={view.savedButDeleted}
                  similar={findSimilarExperience(view.draft.title, experiences)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Container>
  );
}
