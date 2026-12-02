import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { SampleJobSection } from "../_components/SampleJobSection";
import { JobImportForm } from "./_components/JobImportForm";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "공고 가져오기" };

export default async function NewJobPage() {
  const { user, profile } = await requireOnboardedUser("/jobs/new");

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/jobs"
        className="inline-flex items-center gap-1 self-start text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />내 공고
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          공고 가져오기
        </h1>
        <p className="text-sm text-fg-muted">
          공고 주소를 넣거나, 주소로 안 되면 공고 페이지를 PDF로 저장해 올려
          주세요. 저장한 공고는 나만 볼 수 있어요.
        </p>
      </div>
      <Card padding="lg" className="max-w-3xl">
        {/* userId: PDF를 Storage의 본인 폴더({userId}/...)에 올리기 위해 필요 */}
        <JobImportForm userId={user.id} />
      </Card>
      {/* 지원할 공고를 아직 못 골랐을 때의 보조 경로 */}
      <Card className="max-w-3xl">
        <SampleJobSection jobCategory={profile.job_category} />
      </Card>
    </Container>
  );
}
