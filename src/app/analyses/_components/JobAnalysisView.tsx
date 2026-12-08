import type { ReactNode } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EvidenceQuote } from "@/components/ui/EvidenceQuote";
import {
  createEvidenceChecker,
  type StoredJobAnalysis,
} from "@/lib/jobs/analysis";
import type { ExperienceLevel, JobRequirement } from "@/lib/llm/schemas";
import { formatJobDate } from "../../_components/JobMeta";
import { AnalyzeJobButton } from "./AnalyzeJobButton";
import { OriginalLinkButton } from "./OriginalLinkButton";

const LEVEL_LABEL: Record<ExperienceLevel, string> = {
  entry: "신입",
  experienced: "경력",
  any: "신입·경력 모두 가능",
  unspecified: "공고에 언급 없음",
};

type Props = {
  jobId: string;
  stored: StoredJobAnalysis;
  /** 근거 문장 대조용 공고 원문 */
  rawText: string;
  /** 공고 원문 사이트 주소 (있으면 "원문 보기" 버튼) */
  url: string | null;
};

/** 공고 분석 결과 (W3-2). 항목마다 펼치면 공고 원문 근거 문장이 보입니다. */
export function JobAnalysisView({ jobId, stored, rawText, url }: Props) {
  const { analysis } = stored;
  const isInSource = createEvidenceChecker(rawText);

  const allEvidence = [
    ...analysis.requiredSkills,
    ...analysis.preferredSkills,
    ...analysis.mainTasks,
    ...analysis.tools,
  ].map((r) => r.evidence);
  if (analysis.experience.evidence)
    allEvidence.push(analysis.experience.evidence);
  const unverifiedCount = allEvidence.filter((e) => !isInSource(e)).length;

  const { level, minYears, evidence: levelEvidence } = analysis.experience;
  const levelText =
    LEVEL_LABEL[level] +
    (minYears !== null && level !== "unspecified"
      ? ` · ${minYears}년 이상`
      : "");

  return (
    <Card padding="lg" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold text-fg">AI 공고 분석</h2>
          <p className="text-sm text-fg-subtle">
            {formatJobDate(stored.analyzedAt)} 분석 · 항목을 누르면 공고 원문
            근거가 보여요
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {url && <OriginalLinkButton url={url} />}
          <AnalyzeJobButton jobId={jobId} reanalyze />
        </div>
      </div>

      {unverifiedCount > 0 && (
        <p className="flex gap-2 rounded-card bg-needs-check-soft p-3 text-sm text-fg">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0 text-needs-check"
            aria-hidden
          />
          근거 문장 {unverifiedCount}개를 공고 원문에서 찾지 못했어요. AI가
          문장을 바꿔 옮겼을 수 있으니 표시된 항목은 원문과 직접 비교해 주세요.
        </p>
      )}

      <Section title="경력 조건">
        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-medium text-fg">{levelText}</p>
          {levelEvidence && (
            <EvidenceDetails
              evidence={levelEvidence}
              found={isInSource(levelEvidence)}
            />
          )}
        </div>
      </Section>

      <RequirementSection
        title="필수 역량"
        items={analysis.requiredSkills}
        isInSource={isInSource}
      />
      <RequirementSection
        title="우대 역량"
        items={analysis.preferredSkills}
        isInSource={isInSource}
      />
      <RequirementSection
        title="주요 업무"
        items={analysis.mainTasks}
        isInSource={isInSource}
      />

      <Section title="기술·도구" count={analysis.tools.length}>
        {analysis.tools.length === 0 ? (
          <NotMentioned />
        ) : (
          <div className="flex flex-col gap-3">
            <ul className="flex flex-wrap gap-2">
              {analysis.tools.map((tool, i) => (
                <li
                  key={`${tool.item}-${i}`}
                  className="inline-flex items-center gap-1 rounded-tag bg-wash px-2.5 py-1 text-sm text-fg"
                >
                  {tool.item}
                  {!isInSource(tool.evidence) && (
                    <TriangleAlert
                      className="size-3.5 text-needs-check"
                      aria-label="원문에서 근거를 찾지 못함"
                    />
                  )}
                </li>
              ))}
            </ul>
            <details className="group">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm text-fg-muted select-none marker:hidden hover:text-fg">
                기술별 원문 근거 보기
                <ChevronDown
                  className="size-4 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <ul className="mt-3 flex flex-col gap-3">
                {analysis.tools.map((tool, i) => (
                  <li key={`${tool.item}-${i}`}>
                    <EvidenceQuote source={tool.item}>
                      {tool.evidence}
                    </EvidenceQuote>
                    {!isInSource(tool.evidence) && <NotFoundNote />}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </Section>

      <p className="text-sm text-fg-subtle">
        AI가 공고를 정리한 결과라 빠지거나 다르게 읽은 부분이 있을 수 있어요.
        아래 ‘공고 본문 보기’에서 원문과 함께 확인해 주세요.
      </p>
    </Card>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-5">
      <h3 className="text-sm font-semibold text-fg-muted">
        {title}
        {count !== undefined && count > 0 && (
          <span className="ml-1.5 font-normal text-fg-subtle">{count}</span>
        )}
      </h3>
      {children}
    </section>
  );
}

function RequirementSection({
  title,
  items,
  isInSource,
}: {
  title: string;
  items: JobRequirement[];
  isInSource: (evidence: string) => boolean;
}) {
  return (
    <Section title={title} count={items.length}>
      {items.length === 0 ? (
        <NotMentioned />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
          {items.map((req, i) => {
            const found = isInSource(req.evidence);
            return (
              <li key={`${req.item}-${i}`}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-start gap-2 px-4 py-3 select-none marker:hidden hover:bg-paper">
                    <span className="min-w-0 flex-1 text-[15px] break-words text-fg">
                      {req.item}
                    </span>
                    {!found && <NotFoundBadge />}
                    <ChevronDown
                      className="mt-0.5 size-4 shrink-0 text-fg-subtle transition-transform group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <div className="px-4 pb-4">
                    <EvidenceQuote source="공고 원문">
                      {req.evidence}
                    </EvidenceQuote>
                    {!found && <NotFoundNote />}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/** 경력 조건처럼 항목 하나짜리 근거 펼쳐보기 */
function EvidenceDetails({
  evidence,
  found,
}: {
  evidence: string;
  found: boolean;
}) {
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm text-fg-muted select-none marker:hidden hover:text-fg">
        원문 근거 보기
        {!found && <NotFoundBadge />}
        <ChevronDown
          className="size-4 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-2">
        <EvidenceQuote source="공고 원문">{evidence}</EvidenceQuote>
        {!found && <NotFoundNote />}
      </div>
    </details>
  );
}

/** 색만으로 구분하지 않도록 아이콘 + 글자 */
function NotFoundBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-tag bg-needs-check-soft px-1.5 py-0.5 text-xs font-medium text-needs-check">
      <TriangleAlert className="size-3.5" aria-hidden />
      원문에서 찾지 못함
    </span>
  );
}

function NotFoundNote() {
  return (
    <p className="mt-1.5 text-sm text-needs-check">
      이 문장이 공고 원문에 그대로 있지 않아요. 원문과 직접 비교해 주세요.
    </p>
  );
}

function NotMentioned() {
  return <p className="text-sm text-fg-subtle">공고에 언급 없음</p>;
}
