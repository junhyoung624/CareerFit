import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ResumePreview } from "./_components/ResumePreview";
import { ResumeUploader } from "./_components/ResumeUploader";

export const metadata: Metadata = { title: "이력서" };

export default async function ResumePage() {
  const { user } = await requireOnboardedUser("/resume");

  // 사용자당 1개 (resumes.user_id unique). RLS로 내 행만 조회됩니다.
  const supabase = await createClient();
  const { data: resume, error } = await supabase
    .from("resumes")
    .select("file_name, extracted_text, created_at")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <Container className="py-8 sm:py-12">
      <div className="flex max-w-3xl flex-col gap-6">
        <Link
          href="/experiences"
          className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden />내 경험으로
        </Link>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            이력서
          </h1>
          <p className="text-sm text-fg-muted">
            이력서 PDF에서 텍스트를 추출해 둡니다. 이 텍스트로 경험 초안을 만들
            수 있어요.
          </p>
        </div>

        {error ? (
          <ErrorBox
            title="이력서 정보를 불러오지 못했습니다"
            description="잠시 후 새로고침해 주세요."
          />
        ) : (
          <>
            {resume && (
              <ResumePreview
                fileName={resume.file_name}
                extractedText={resume.extracted_text}
                createdAt={resume.created_at}
              />
            )}
            {/* 이력서가 없을 때는 업로더가 곧 빈 상태 화면입니다. */}
            <ResumeUploader userId={user.id} hasResume={Boolean(resume)} />
          </>
        )}
      </div>
    </Container>
  );
}
