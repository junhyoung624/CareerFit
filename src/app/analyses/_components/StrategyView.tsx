import Link from "next/link";
import { CircleAlert, Info, PencilLine } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import {
  STRATEGY_SECTION_LABEL,
  STRATEGY_SECTION_SLUG,
  STRATEGY_SECTION_TAB_LABEL,
  STRATEGY_SECTIONS,
  strategyItemToText,
  SUPPLEMENT_FIELD_LABEL,
  type StoredStrategy,
  type StrategyItem,
  type StrategySection,
  type StrategySupplement,
} from "@/lib/analyses/strategy";
import { formatJobDate } from "../../jobs/_components/JobMeta";

/**
 * 지원 전략 보기 (W4-1).
 *
 * 근거 경험·요구사항은 매칭 결과 탭에서 자세히 보므로, 여기서는 "바로 쓰는 내용"에 자리를 씁니다 (W4-1 보완).
 * 출처 경험은 제목 아래 작은 글씨 한 줄로만 (완료 기준 "어떤 경험에서 나왔는지 표시").
 * 영역마다 "어떻게 쓰나요"를 한 줄로 알려줍니다. (사용자 의견: 어떻게 쓰는지 모르겠다)
 */

const HOW_TO_USE: Record<StrategySection, string> = {
  resumePoints:
    "문장을 복사해 이력서의 경력·프로젝트 칸에 넣고, 내 말투로 고쳐 쓰세요.",
  portfolio:
    "1순위 경험부터 포트폴리오 앞쪽에 넣고, 아래 항목을 화면 캡처나 짧은 설명으로 채우세요.",
  coverLetterTopics:
    "초안을 복사해 [대괄호] 칸을 내 이야기로 채우고, 문장을 다듬어 쓰세요.",
  interviewQuestions:
    "질문을 보고 답변 순서대로 소리 내어 답해 보세요. 실제 면접 전에 한 번씩 연습하면 좋아요.",
};

const DETAIL_LABEL: Record<StrategySection, string | null> = {
  resumePoints: "왜?",
  portfolio: "왜?",
  coverLetterTopics: null,
  interviewQuestions: "면접관이 알고 싶은 것",
};

const STEPS_LABEL: Record<StrategySection, string | null> = {
  resumePoints: null,
  portfolio: "포트폴리오에 넣으면 좋은 것",
  coverLetterTopics: null,
  interviewQuestions: "답변 순서",
};

export function StrategyView({
  analysisId,
  strategy,
  activeSection,
  existingExperienceIds,
}: {
  analysisId: string;
  strategy: StoredStrategy;
  /** 지금 보는 탭 (주소 ?section=…) */
  activeSection: StrategySection;
  /** 지금 있는 내 경험 id (지워진 경험은 수정 링크를 숨김). 조회 실패면 undefined */
  existingExperienceIds: Set<string> | undefined;
}) {
  const section = activeSection;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 rounded-card border border-line bg-paper p-4 text-sm text-fg">
        <p className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden />
          <span>
            내 경험으로 만든 <strong className="font-semibold">초안</strong>
            이에요. <Placeholder>[대괄호]</Placeholder> 칸은 경험에 없어서 비워
            둔 곳이니 직접 채워 주세요. 쓰기 전에 사실과 맞는지 한 번 더 확인해
            주세요.
          </span>
        </p>
        {strategy.notes.map((note) => (
          <p key={note} className="pl-6 text-fg-muted">
            · {note}
          </p>
        ))}
        <p className="pl-6 text-fg-subtle">
          {formatJobDate(strategy.createdAt)} 만듦
        </p>
      </div>

      <StrategyTabs
        analysisId={analysisId}
        strategy={strategy}
        active={section}
      />

      <section
        aria-labelledby={`strategy-${section}`}
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h2
            id={`strategy-${section}`}
            className="text-lg font-semibold text-fg"
          >
            {STRATEGY_SECTION_LABEL[section]}
          </h2>
          <p className="text-sm text-fg-muted">
            <span className="font-medium text-fg">어떻게 쓰나요? </span>
            {HOW_TO_USE[section]}
          </p>
        </div>
        {strategy[section].length === 0 ? (
          <p className="rounded-card border border-dashed border-line px-4 py-3 text-sm text-fg-muted">
            이 공고에 맞는 내용을 내 경험에서 찾지 못했어요. 아래 &quot;경험을
            보충하면 좋은 곳&quot;을 참고해 보세요.
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            {strategy[section].map((item, index) => (
              <li key={`${index}-${item.title}`}>
                <StrategyItemCard section={section} item={item} index={index} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <SupplementList
        supplements={strategy.supplements}
        existingExperienceIds={existingExperienceIds}
      />
    </div>
  );
}

function StrategyItemCard({
  section,
  item,
  index,
}: {
  section: StrategySection;
  item: StrategyItem;
  index: number;
}) {
  const detailLabel = DETAIL_LABEL[section];
  const stepsLabel = STEPS_LABEL[section];

  return (
    <Card padding="none" className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="flex gap-2 font-semibold break-words text-fg">
            <span className="shrink-0 text-fg-subtle">
              {section === "portfolio" ? `${index + 1}순위` : `${index + 1}.`}
            </span>
            <span className="min-w-0">{item.title}</span>
          </h3>
          {/* 출처 경험: 작은 글씨 한 줄 (자세한 근거는 매칭 결과 탭) */}
          {item.experiences.length > 0 ? (
            section !== "portfolio" && (
              <p className="text-sm text-fg-subtle">
                {item.experiences.map((e) => e.title).join(" · ")}
              </p>
            )
          ) : (
            <StatusBadge
              status="missing"
              label="관련 경험 없음 · 준비 필요"
              className="self-start"
            />
          )}
        </div>
        <CopyButton
          text={strategyItemToText(section, item)}
          label={`${STRATEGY_SECTION_LABEL[section]} ${index + 1} 복사`}
          className="-mt-1 -mr-1"
        />
      </div>

      {item.detail && (
        <p className="text-sm leading-relaxed text-fg-muted">
          {detailLabel && (
            <span className="font-medium text-fg">{detailLabel} </span>
          )}
          {item.detail}
        </p>
      )}

      {item.body &&
        (section === "resumePoints" ? (
          <div className="rounded-card bg-paper px-3 py-2.5">
            <p className="mb-1 text-sm font-medium text-fg-muted">
              이력서에 쓸 문장
            </p>
            <p className="text-[15px] leading-relaxed break-words text-fg">
              <WithPlaceholders text={item.body} />
            </p>
          </div>
        ) : (
          // 자기소개서 초안: 문단(빈 줄)을 살려서 보여줌
          <div className="flex flex-col gap-3 rounded-card bg-paper px-4 py-3 text-[15px] leading-7 break-words text-fg">
            {item.body
              .split(/\n\s*\n/u)
              .filter((paragraph) => paragraph.trim())
              .map((paragraph, i) => (
                <p key={i} className="whitespace-pre-line">
                  <WithPlaceholders text={paragraph.trim()} />
                </p>
              ))}
          </div>
        ))}

      {item.steps.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {stepsLabel && (
            <p className="text-sm font-medium text-fg-muted">{stepsLabel}</p>
          )}
          {section === "interviewQuestions" ? (
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-[15px] leading-relaxed text-fg marker:text-fg-subtle">
              {item.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : (
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] leading-relaxed text-fg marker:text-fg-subtle">
              {item.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {item.warnings.map((warning) => (
        <p
          key={warning}
          className="flex items-start gap-1.5 rounded-card bg-needs-check-soft px-3 py-2 text-sm text-fg"
        >
          <CircleAlert
            className="mt-0.5 size-4 shrink-0 text-needs-check"
            aria-hidden
          />
          {warning}
        </p>
      ))}
    </Card>
  );
}

/**
 * 지원 전략 안의 탭 (이력서 · 포트폴리오 · 자기소개서 · 면접 질문).
 * 결과 탭과 같이 주소(?tab=strategy&section=…)로 바꿔 서버에서 그림 → 새로고침해도 유지, 키보드로 이동 가능.
 * 좁은 화면에서는 가로로 밀어서 봄.
 */
function StrategyTabs({
  analysisId,
  strategy,
  active,
}: {
  analysisId: string;
  strategy: StoredStrategy;
  active: StrategySection;
}) {
  return (
    <nav aria-label="지원 전략 항목" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max gap-1.5 sm:w-auto">
        {STRATEGY_SECTIONS.map((section) => {
          const current = section === active;
          return (
            <li key={section}>
              <Link
                href={`/analyses/${analysisId}?tab=strategy&section=${STRATEGY_SECTION_SLUG[section]}`}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors",
                  current
                    ? "border-ink bg-ink font-semibold text-white"
                    : "border-line-strong bg-surface text-fg-muted hover:bg-paper hover:text-fg",
                )}
              >
                {STRATEGY_SECTION_TAB_LABEL[section]}
                <span
                  className={cn(
                    "text-xs",
                    current ? "text-white/80" : "text-fg-subtle",
                  )}
                >
                  {strategy[section].length}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 경험을 보충하면 좋은 곳 (AI가 짚은 빈 칸 → 경험 수정 화면으로) */
function SupplementList({
  supplements,
  existingExperienceIds,
}: {
  supplements: StrategySupplement[];
  existingExperienceIds: Set<string> | undefined;
}) {
  if (supplements.length === 0) return null;

  return (
    <section
      aria-labelledby="strategy-supplements"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h2 id="strategy-supplements" className="text-lg font-semibold text-fg">
          경험을 보충하면 좋은 곳
        </h2>
        <p className="text-sm text-fg-muted">
          아래 칸을 채운 뒤 다시 매칭하면, 더 구체적인 지원 전략을 만들 수
          있어요.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {supplements.map((supplement) => {
          const exists =
            !existingExperienceIds ||
            existingExperienceIds.has(supplement.experienceId);
          return (
            <li
              key={`${supplement.experienceId}-${supplement.field}`}
              className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-sm font-medium text-fg">
                  {supplement.experienceTitle}
                  <span className="text-fg-subtle">
                    {" "}
                    · {SUPPLEMENT_FIELD_LABEL[supplement.field]} 칸
                  </span>
                </p>
                <p className="text-[15px] leading-relaxed text-fg">
                  {supplement.suggestion}
                </p>
              </div>
              {exists && (
                <Link
                  href={`/experiences/${supplement.experienceId}/edit`}
                  className="inline-flex shrink-0 items-center gap-1 self-start text-sm text-fg-muted underline underline-offset-2 hover:text-fg"
                >
                  <PencilLine className="size-4" aria-hidden />
                  경험 수정하기
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** [대괄호 빈칸]을 눈에 띄게 (사용자가 채울 자리) */
function WithPlaceholders({ text }: { text: string }) {
  return text
    .split(/(\[[^\]]*\])/u)
    .map((part, i) =>
      /^\[[^\]]*\]$/u.test(part) ? (
        <Placeholder key={i}>{part}</Placeholder>
      ) : (
        part
      ),
    );
}

function Placeholder({ children }: { children: string }) {
  return (
    <mark className="rounded bg-needs-check-soft px-1 text-needs-check">
      {children}
    </mark>
  );
}
