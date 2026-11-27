import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { EmptyState } from "@/components/ui/EmptyState";
import { requireOnboardedUser } from "@/lib/auth/session";
import { JOB_CATEGORY_LABELS, JOB_CATEGORIES } from "@/types/job-category";

export const metadata: Metadata = { title: "내 경험" };

/** 임시 페이지: 로그인·온보딩 흐름의 도착지. W1-5에서 경험 목록으로 교체합니다. */
export default async function ExperiencesPage() {
  const { profile } = await requireOnboardedUser("/experiences");
  const category = JOB_CATEGORIES.find((c) => c === profile.job_category);

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          내 경험
        </h1>
        <p className="text-sm break-all text-fg-muted">
          {profile.display_name}님
          {category && ` · ${JOB_CATEGORY_LABELS[category]}`}
        </p>
      </div>
      <EmptyState
        icon={ClipboardList}
        title="아직 등록한 경험이 없어요"
        description="경험 등록 기능은 곧 추가됩니다."
      />
    </Container>
  );
}
