import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { Card } from "@/components/ui/Card";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import { JOB_CATEGORIES, type JobCategory } from "@/types/job-category";
import { OnboardingForm } from "./OnboardingForm";

export const metadata: Metadata = { title: "직군 선택" };

function toJobCategory(value: string | null | undefined): JobCategory | null {
  return JOB_CATEGORIES.find((code) => code === value) ?? null;
}

export default async function OnboardingPage() {
  await requireUser("/onboarding");
  const profile = await getMyProfile();

  return (
    <Container className="flex flex-1 justify-center py-10 sm:py-16">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            어떤 직군을 준비하고 있나요?
          </h1>
          <p className="text-sm text-fg-muted">
            경험 정리와 공고 추천에 사용돼요.
          </p>
        </div>
        <Card>
          <OnboardingForm
            current={{
              hasName: Boolean(profile?.display_name),
              jobCategory: toJobCategory(profile?.job_category),
            }}
          />
        </Card>
      </div>
    </Container>
  );
}
