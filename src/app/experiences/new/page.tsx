import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { requireOnboardedUser } from "@/lib/auth/session";
import { createExperience } from "../actions";
import { ExperienceForm } from "../_components/ExperienceForm";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "경험 등록" };

export default async function NewExperiencePage() {
  const { profile } = await requireOnboardedUser("/experiences/new");

  return (
    <Container size="narrow" className="flex flex-col gap-6 py-8 sm:py-12">
      <Link
        href="/experiences"
        className="inline-flex w-fit items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden />내 경험으로
      </Link>

      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          경험 등록
        </h1>
        <p className="text-sm text-fg-muted">
          경험명과 직무만 있으면 저장할 수 있어요.
        </p>
      </div>
      <Card padding="lg">
        <ExperienceForm
          action={createExperience}
          submitLabel="저장"
          initial={{
            title: "",
            // 기본값: 온보딩에서 고른 내 직군
            jobCategory: profile.job_category ?? "",
            role: "",
            tools: [],
            work: "",
            problem: "",
            solution: "",
            result: "",
            evidenceUrls: [],
          }}
        />
      </Card>
    </Container>
  );
}
