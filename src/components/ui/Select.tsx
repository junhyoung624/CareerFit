import { useId, type ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import {
  FieldShell,
  controlStyles,
  describedBy,
  type FieldProps,
} from "./Field";

type SelectProps = ComponentProps<"select"> & FieldProps;

/** 브라우저 기본 select를 사용합니다. 모바일에서 OS 선택 화면이 그대로 떠서 쓰기 편합니다. */
export function Select({
  label,
  hint,
  error,
  id,
  required,
  className,
  children,
  ...props
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <FieldShell
      id={selectId}
      label={label}
      hint={hint}
      error={error}
      required={required}
    >
      <div className="relative">
        <select
          id={selectId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(selectId, { label, hint, error })}
          className={controlStyles(
            Boolean(error),
            `h-11 appearance-none pr-10 ${className ?? ""}`,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted"
          aria-hidden
        />
      </div>
    </FieldShell>
  );
}
