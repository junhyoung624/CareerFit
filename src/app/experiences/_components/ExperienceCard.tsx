import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { parseAiDraft } from "@/lib/experiences/ai-draft";
import type { Tables } from "@/types/database";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/types/job-category";

type ExperienceRow = Pick<
  Tables<"experiences">,
  | "id"
  | "title"
  | "job_category"
  | "role"
  | "tools"
  | "work"
  | "problem"
  | "solution"
  | "result"
  | "updated_at"
  | "ai_draft"
>;

const VISIBLE_TOOLS = 6;
const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

/** 목록 카드. 누르면 수정 화면으로 이동합니다. */
export function ExperienceCard({ experience }: { experience: ExperienceRow }) {
  const category = JOB_CATEGORIES.find((c) => c === experience.job_category);
  // "한 일"은 AI 매칭의 핵심 근거 → 비어 있으면 보충을 유도. 문제 해결·성과는 선택이라 있을 때만 표시
  const hasStory = Boolean(experience.problem && experience.solution);
  const hiddenTools = experience.tools.length - VISIBLE_TOOLS;
  // AI 초안으로 만들고 아직 수정 화면에서 저장(확인)하지 않은 경험
  const aiDraft = parseAiDraft(experience.ai_draft);
  const unreviewed = aiDraft !== null && aiDraft.reviewedAt === null;

  return (
    <Link
      href={`/experiences/${experience.id}/edit`}
      className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-5 transition-colors hover:border-line-strong sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold break-words text-fg">
            {experience.title}
          </h2>
          <p className="text-sm text-fg-muted">
            {[category && JOB_CATEGORY_LABELS[category], experience.role]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <ChevronRight
          className="mt-0.5 size-5 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </div>

      {unreviewed && (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="needs_check" label="AI 초안 · 확인 전" />
          {aiDraft.warnings.length > 0 && (
            <span className="text-sm text-needs-check">
              확인할 점 {aiDraft.warnings.length}개
            </span>
          )}
        </div>
      )}

      {experience.tools.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="사용 기술·도구">
          {experience.tools.slice(0, VISIBLE_TOOLS).map((tool) => (
            <li
              key={tool}
              className="rounded-tag bg-wash px-2 py-0.5 text-sm text-fg-muted"
            >
              {tool}
            </li>
          ))}
          {hiddenTools > 0 && (
            <li className="px-1 py-0.5 text-sm text-fg-subtle">
              +{hiddenTools}
            </li>
          )}
        </ul>
      )}

      {experience.work || experience.result ? (
        <p className="line-clamp-2 text-[15px] text-fg">
          {experience.work || experience.result}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
        {experience.work ? (
          <span className="text-confirmed">
            한 일 작성
            {hasStory && " · 문제 해결"}
            {experience.result && " · 성과"}
          </span>
        ) : (
          <span className="text-needs-check">한 일을 채워 주세요</span>
        )}
        <time dateTime={experience.updated_at} className="text-fg-subtle">
          {dateFormat.format(new Date(experience.updated_at))}
        </time>
      </div>
    </Link>
  );
}
