import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

type ErrorBoxProps = {
  /** 무엇이 실패했는지. (예: "공고 목록을 불러오지 못했습니다") */
  title: string;
  /** 어떻게 하면 되는지. (예: "잠시 후 다시 시도하거나 키워드를 바꿔보세요.") */
  description?: string;
  /** 다시 시도 버튼 등 */
  action?: ReactNode;
  className?: string;
};

export function ErrorBox({
  title,
  description,
  action,
  className,
}: ErrorBoxProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex gap-3 rounded-card border border-danger/25 bg-danger-soft p-4 sm:p-5",
        className,
      )}
    >
      <TriangleAlert
        className="mt-0.5 size-5 shrink-0 text-danger"
        aria-hidden
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold text-fg">{title}</p>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
