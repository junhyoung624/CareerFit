import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/cn";

type EmptyStateProps = {
  title: string;
  description?: string;
  /** 다음 행동 버튼. (예: <Link className={buttonStyles()}>경험 등록하기</Link>) */
  action?: ReactNode;
  icon?: LucideIcon;
  className?: string;
};

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-card border border-dashed border-line-strong bg-surface p-6 sm:p-8",
        className,
      )}
    >
      <Icon className="size-6 text-fg-subtle" aria-hidden strokeWidth={1.75} />
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold text-fg">{title}</h3>
        {description && (
          <p className="max-w-prose text-sm text-fg-muted">{description}</p>
        )}
      </div>
      {action && <div className="mt-1 self-stretch">{action}</div>}
    </div>
  );
}
