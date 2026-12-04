import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { buttonStyles } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { requireOnboardedUser } from "@/lib/auth/session";
import {
  findSavedExperience,
  parseStoredDrafts,
} from "@/lib/experiences/drafts";
import { createClient } from "@/lib/supabase/server";
import { ExperienceForm } from "../../_components/ExperienceForm";
import { saveDraftAsExperience } from "../actions";
import { DraftWarnings } from "../_components/DraftWarnings";

export const metadata: Metadata = { title: "초안 검토" };

/** 주소의 index: "0", "12"처럼 숫자만 (음수·소수·문자는 404) */
const indexParam = z
  .string()
  .regex(/^\d{1,3}$/)
  .transform(Number);

export default async function DraftReviewPage(
  props: PageProps<"/experiences/drafts/[index]">,
) {
  const { index: rawIndex } = await props.params;
  const { user, profile } = await requireOnboardedUser(
    `/experiences/drafts/${rawIndex}`,
  );

  const parsedIndex = indexParam.safeParse(rawIndex);
  if (!parsedIndex.success) notFound();
  const index = parsedIndex.data;

  const supabase = await createClient();
  const [{ data: resume, error }, { data: experiences }] = await Promise.all([
    supabase
      .from("resumes")
      .select("drafts, drafts_created_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("experiences").select("id, title"),
  ]);

  if (error) throw new Error(`초안을 불러오지 못했습니다: ${error.message}`);
  const draft = parseStoredDrafts(resume?.drafts)[index];
  const version = resume?.drafts_created_at;
  if (!draft || !version) notFound();
  // 저장했고 그 경험이 아직 있을 때만 "이미 저장함" (내 경험에서 지웠으면 다시 저장 가능)
  const savedExperience = findSavedExperience(draft, experiences ?? []);

  const backLink = (
    <Link
      href="/experiences/drafts"
      className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
    >
      <ArrowLeft className="size-4" aria-hidden />
      초안 목록으로
    </Link>
  );

  if (savedExperience) {
    return (
      <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
        {backLink}
        <Card className="flex flex-col items-start gap-3">
          <p className="font-semibold text-fg">
            이미 내 경험에 저장한 초안이에요
          </p>
          <p className="text-sm break-words text-fg-muted">
            저장한 경험: {savedExperience.title}
          </p>
          <Link
            href={`/experiences/${savedExperience.id}/edit`}
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            저장한 경험 보기
          </Link>
        </Card>
      </Container>
    );
  }

  return (
    <Container size="medium" className="flex flex-col gap-6 py-8 sm:py-12">
      {backLink}

      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          초안 검토하고 저장
        </h1>
        <p className="max-w-prose text-sm text-fg-muted">
          AI가 이력서에서 정리한 초안이에요. 이력서 원문과 비교해 맞지 않는
          부분은 고치고, 비어 있는 칸은 아는 만큼 채워 주세요.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card padding="lg" className="order-2 lg:order-1">
          <ExperienceForm
            action={saveDraftAsExperience.bind(null, index, version)}
            submitLabel="내 경험에 저장"
            cancelHref="/experiences/drafts"
            initial={{
              title: draft.title,
              // 직무는 AI가 추측하지 않고 온보딩에서 고른 내 직군
              jobCategory: profile.job_category ?? "",
              role: draft.role,
              tools: draft.tools,
              work: draft.work,
              problem: draft.problem,
              solution: draft.solution,
              result: draft.result,
              evidenceUrls: [],
            }}
          />
        </Card>

        {/* 넓은 화면: 폼 옆에 근거 / 모바일: 폼 위에 */}
        <aside className="order-1 flex flex-col gap-3 lg:order-2">
          <DraftWarnings warnings={draft.warnings} />
          <h2 className="text-sm font-semibold text-fg">이력서 원문 근거</h2>
          {draft.evidence.length > 0 ? (
            draft.evidence.map((quote) => (
              <EvidenceQuote key={quote}>{quote}</EvidenceQuote>
            ))
          ) : (
            <p className="text-sm text-fg-muted">
              원문에서 근거 문장을 찾지 못했어요. 이력서와 직접 비교해 주세요.
            </p>
          )}
        </aside>
      </div>
    </Container>
  );
}
