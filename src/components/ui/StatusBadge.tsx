import type { LucideIcon } from "lucide-react";
import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { cn } from "@/lib/cn";
import type { MatchStatus } from "@/types/match";

/**
 * 매칭 3단계 표시. 색만으로 구분하지 않도록 아이콘과 문구를 항상 함께 보여줍니다.
 */
export const STATUS_META = {
  confirmed: {
    label: "확인됨",
    Icon: CircleCheck,
    className: "bg-confirmed-soft text-confirmed",
    /** 결과 카드 왼쪽 띠 */
    bar: "border-l-confirmed",
  },
  needs_check: {
    label: "확인 필요",
    Icon: CircleAlert,
    className: "bg-needs-check-soft text-needs-check",
    bar: "border-l-needs-check",
  },
  missing: {
    label: "정보 부족",
    Icon: CircleDashed,
    className: "bg-missing-soft text-missing",
    bar: "border-l-missing",
  },
} satisfies Record<
  MatchStatus,
  { label: string; Icon: LucideIcon; className: string; bar: string }
>;

export function StatusBadge({
  status,
  count,
  className,
}: {
  status: MatchStatus;
  /** 개수 (결과 요약용, 예: "확인됨 3") */
  count?: number;
  className?: string;
}) {
  const { label, Icon, className: tone } = STATUS_META[status];

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-tag px-2 py-0.5 text-sm font-medium",
        tone,
        className,
      )}
    >
      <Icon className="size-4" aria-hidden strokeWidth={2.25} />
      {label}
      {count !== undefined && ` ${count}`}
    </span>
  );
}
