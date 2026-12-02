import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { updateJobPosting } from "../../actions";
import { EditJobForm } from "../../_components/EditJobForm";

export const metadata: Metadata = { title: "공고 수정" };

export default async function EditJobPage(props: PageProps<"/jobs/[id]/edit">) {
  const { id } = await props.params;
  await requireOnboardedUser(`/jobs/${id}/edit`);

  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("job_postings")
    .select("id, title, company, url, raw_text")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`공고를 불러오지 못했습니다: ${error.message}`);
  if (!job) notFound();

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          공고 수정
        </h1>
        <p className="text-sm text-fg-muted">
          가져오면서 잘못 들어간 글자나 공고와 무관한 내용을 지울 수 있어요.
        </p>
      </div>
      <Card padding="lg" className="max-w-3xl">
        <EditJobForm
          action={updateJobPosting.bind(null, job.id)}
          cancelHref={`/jobs/${job.id}`}
          initial={{
            title: job.title,
            company: job.company ?? "",
            url: job.url ?? "",
            rawText: job.raw_text ?? "",
          }}
        />
      </Card>
    </Container>
  );
}
