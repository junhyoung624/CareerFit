import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type EvidenceQuoteProps = {
  /** 인용 문장 (공고 원문 또는 경험 내용) */
  children: ReactNode;
  /** 출처. (예: "애니메이션 스트리밍 클론 프로젝트의 해결 과정") */
  source?: ReactNode;
  className?: string;
};

/** 근거 문장 인용 블록. 왼쪽 세로선으로 "원문 그대로"임을 표시합니다. */
export function EvidenceQuote({
  children,
  source,
  className,
}: EvidenceQuoteProps) {
  return (
    <figure className={cn("border-l-2 border-ink/35 pl-4", className)}>
      <blockquote className="text-[15px] leading-relaxed text-fg">
        {children}
      </blockquote>
      {source && (
        <figcaption className="mt-1 text-sm text-fg-muted">{source}</figcaption>
      )}
    </figure>
  );
}
