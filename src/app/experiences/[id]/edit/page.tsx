import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { parseAiDraft, type AiDraft } from "@/lib/experiences/ai-draft";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { updateExperience } from "../../actions";
import { DeleteButton } from "../../_components/DeleteButton";
import { DraftWarnings } from "../../_components/DraftWarnings";
import { ExperienceForm } from "../../_components/ExperienceForm";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "경험 수정" };

export default async function EditExperiencePage(
  props: PageProps<"/experiences/[id]/edit">,
) {
  const { id } = await props.params;
  await requireOnboardedUser(`/experiences/${id}/edit`);

  // 주소에 이상한 값이 들어오면 DB에 묻지 않고 바로 404
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: experience, error } = await supabase
    .from("experiences")
    .select(
      "id, title, job_category, role, tools, work, problem, solution, result, evidence_urls, ai_draft",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`경험을 불러오지 못했습니다: ${error.message}`);
  // 없는 id이거나 남의 경험(RLS가 숨김)이면 둘 다 "없음" → 404
  if (!experience) notFound();
  const aiDraft = parseAiDraft(experience.ai_draft);

  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/experiences"
        className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />내 경험으로
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            경험 수정
          </h1>
          <p className="text-sm break-words text-fg-muted">
            {experience.title}
          </p>
        </div>
        <DeleteButton id={experience.id} title={experience.title} />
      </div>
      {aiDraft && <AiDraftSource aiDraft={aiDraft} />}
      <Card padding="lg">
        <ExperienceForm
          action={updateExperience.bind(null, experience.id)}
          submitLabel="변경사항 저장"
          initial={{
            title: experience.title,
            jobCategory: experience.job_category,
            role: experience.role ?? "",
            tools: experience.tools,
            work: experience.work ?? "",
            problem: experience.problem ?? "",
            solution: experience.solution ?? "",
            result: experience.result ?? "",
            evidenceUrls: experience.evidence_urls,
          }}
        />
      </Card>
    </Container>
  );
}

/**
 * AI 초안으로 만든 경험의 이력서 원문 근거 (W3-1b 개편).
 * 검토 화면 없이 바로 저장하므로, 고칠 때 원문과 대조할 수 있게 폼 위에 보여줍니다.
 */
function AiDraftSource({ aiDraft }: { aiDraft: AiDraft }) {
  const reviewed = aiDraft.reviewedAt !== null;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-fg">이력서 원문 근거</h2>
        <StatusBadge
          status={reviewed ? "confirmed" : "needs_check"}
          label={reviewed ? "확인함" : "AI 초안 · 확인 전"}
        />
      </div>
      <p className="text-sm text-fg-muted">
        {reviewed
          ? "AI가 이력서에서 만든 경험이에요. 아래 원문과 다르게 고친 내용이 있다면 실제로 한 일인지 다시 확인해 주세요."
          : "AI가 이력서에서 만든 경험이에요. 아래 원문과 비교해 보고, 내용이 맞으면 그대로 저장해 주세요. 저장하면 확인한 경험으로 표시돼요."}
      </p>
      <DraftWarnings warnings={aiDraft.warnings} />
      {aiDraft.evidence.length > 0 ? (
        aiDraft.evidence.map((quote) => (
          <EvidenceQuote key={quote}>{quote}</EvidenceQuote>
        ))
      ) : (
        <p className="text-sm text-fg-muted">
          이력서에서 근거 문장을 찾지 못했어요.
        </p>
      )}
    </Card>
  );
}
