import Link from "next/link";
import { CircleCheck, CopyCheck } from "lucide-react";
import { buttonStyles } from "@/components/ui/Button";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import type { DraftStatus, StoredDraft } from "@/lib/experiences/drafts";
import { DraftWarnings } from "./DraftWarnings";
import { SkipDraftButton } from "./SkipDraftButton";

type ExperienceLink = { id: string; title: string };

type Props = {
  draft: StoredDraft;
  index: number;
  version: string;
  /** 화면에 보여줄 실제 상태 (저장했어도 그 경험을 지웠으면 "pending") */
  status: DraftStatus;
  /** 이 초안으로 저장한 경험 (아직 남아 있을 때만) */
  savedExperience?: ExperienceLink;
  /** 저장했었는데 그 경험이 삭제됨 → 다시 저장할 수 있다고 안내 */
  savedButDeleted?: boolean;
  /** 이미 저장한 경험 중 제목이 비슷한 것 */
  similar?: ExperienceLink;
};

const FIELDS = [
  ["work", "한 일"],
  ["problem", "문제"],
  ["solution", "해결 과정"],
  ["result", "성과"],
] as const;

/** 초안 하나 (서버 컴포넌트). 버튼만 클라이언트 */
export function DraftCard({
  draft,
  index,
  version,
  status,
  savedExperience,
  savedButDeleted,
  similar,
}: Props) {
  const skipped = status === "skipped";
  const saved = status === "saved";
  // 처리한 초안(저장·건너뜀)은 제목만 남기고 접어서, 검토할 초안이 눈에 잘 띄게
  const done = saved || skipped;
  const filled = FIELDS.filter(([key]) => draft[key]);
  const empty = FIELDS.filter(([key]) => !draft[key]);

  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-card border border-line bg-surface p-5 sm:p-6",
        skipped && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-semibold break-words text-fg">{draft.title}</h2>
          {draft.role && <p className="text-sm text-fg-muted">{draft.role}</p>}
        </div>
        {saved ? (
          <span className="inline-flex items-center gap-1 rounded-tag bg-confirmed-soft px-2 py-0.5 text-sm font-medium text-confirmed">
            <CircleCheck className="size-4" aria-hidden />
            저장함
          </span>
        ) : skipped ? (
          <span className="rounded-tag bg-wash px-2 py-0.5 text-sm text-fg-muted">
            건너뜀
          </span>
        ) : (
          draft.warnings.length > 0 && <StatusBadge status="needs_check" />
        )}
      </div>

      {!done && draft.tools.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="사용 기술·도구">
          {draft.tools.map((tool) => (
            <li
              key={tool}
              className="rounded-tag bg-wash px-2 py-0.5 text-sm text-fg-muted"
            >
              {tool}
            </li>
          ))}
        </ul>
      )}

      {!done && <DraftWarnings warnings={draft.warnings} />}

      {!done && filled.length > 0 && (
        <dl className="flex flex-col gap-2 text-[15px]">
          {filled.map(([key, label]) => (
            <div
              key={key}
              className="flex flex-col gap-0.5 sm:flex-row sm:gap-3"
            >
              <dt className="shrink-0 text-sm text-fg-muted sm:w-16 sm:pt-0.5">
                {label}
              </dt>
              <dd className="break-words text-fg">{draft[key]}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* 빈칸을 칸마다 반복하지 않고 한 줄로 → 카드 길이가 내용만큼만 */}
      {!done && empty.length > 0 && (
        <p className="text-sm text-fg-subtle">
          비어 있는 칸: {empty.map(([, label]) => label).join(" · ")} (이력서에
          없어 비워 뒀어요. 저장할 때 채울 수 있어요)
        </p>
      )}

      {!done && draft.evidence.length > 0 && (
        <details className="rounded-control border border-line">
          <summary className="cursor-pointer px-3 py-2 text-sm text-fg-muted select-none hover:bg-paper">
            이력서 원문 근거 {draft.evidence.length}개
          </summary>
          <div className="flex flex-col gap-3 border-t border-line p-3">
            {draft.evidence.map((quote) => (
              <EvidenceQuote key={quote}>{quote}</EvidenceQuote>
            ))}
          </div>
        </details>
      )}

      {savedButDeleted && (
        <p className="text-sm text-fg-muted">
          이 초안으로 저장했던 경험이 삭제됐어요. 필요하면 다시 저장할 수
          있어요.
        </p>
      )}

      {similar && !saved && !savedButDeleted && (
        <p className="flex items-start gap-1.5 text-sm text-fg-muted">
          <CopyCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            이미 저장한 비슷한 경험이 있어요:{" "}
            <Link
              href={`/experiences/${similar.id}/edit`}
              className="text-fg underline underline-offset-2"
            >
              {similar.title}
            </Link>
          </span>
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {saved && savedExperience ? (
          // 초안 내용은 접어 두고, 실제로 저장된 경험(사용자가 고친 최종본)으로 바로 이동
          <Link
            href={`/experiences/${savedExperience.id}/edit`}
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            저장한 경험 보기
          </Link>
        ) : (
          <>
            {!skipped && (
              <Link
                href={`/experiences/drafts/${index}`}
                className={buttonStyles({ size: "sm" })}
              >
                검토하고 저장
              </Link>
            )}
            <SkipDraftButton
              index={index}
              version={version}
              skipped={skipped}
            />
          </>
        )}
      </div>
    </article>
  );
}
