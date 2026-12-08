import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { updateExperience } from "../../actions";
import { DeleteButton } from "../../_components/DeleteButton";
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
      "id, title, job_category, role, tools, work, problem, solution, result, evidence_urls",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`경험을 불러오지 못했습니다: ${error.message}`);
  // 없는 id이거나 남의 경험(RLS가 숨김)이면 둘 다 "없음" → 404
  if (!experience) notFound();

  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/experiences/drafts"
        className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />초안 목록으로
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
