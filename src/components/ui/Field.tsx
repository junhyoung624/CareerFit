import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Input · Textarea · Select가 함께 쓰는 라벨 · 도움말 · 에러 메시지 틀.
 * 에러 문구는 aria-describedby로 입력창과 연결되어 스크린리더가 읽어줍니다.
 */

export type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
};

export function describedBy(id: string, { hint, error }: FieldProps) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export function controlStyles(hasError: boolean, className?: string) {
  return cn(
    "w-full rounded-control border bg-surface px-3 text-base text-fg transition-colors",
    "placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2",
    "disabled:cursor-not-allowed disabled:bg-wash disabled:text-fg-subtle",
    hasError
      ? "border-danger focus-visible:ring-danger/15"
      : "border-line-strong focus-visible:border-ink focus-visible:ring-ink/15",
    className,
  );
}

type FieldShellProps = FieldProps & {
  id: string;
  required?: boolean;
  children: ReactNode;
};

export function FieldShell({
  id,
  label,
  hint,
  error,
  required,
  children,
}: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-sm text-fg-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
