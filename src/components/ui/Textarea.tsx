import { useId, type ComponentProps } from "react";
import {
  FieldShell,
  controlStyles,
  describedBy,
  type FieldProps,
} from "./Field";

type TextareaProps = ComponentProps<"textarea"> & FieldProps;

export function Textarea({
  label,
  hint,
  error,
  id,
  required,
  rows = 5,
  className,
  ...props
}: TextareaProps) {
  const autoId = useId();
  const textareaId = id ?? autoId;

  return (
    <FieldShell
      id={textareaId}
      label={label}
      hint={hint}
      error={error}
      required={required}
    >
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(textareaId, { label, hint, error })}
        className={controlStyles(
          Boolean(error),
          `resize-y py-2.5 leading-relaxed ${className ?? ""}`,
        )}
        {...props}
      />
    </FieldShell>
  );
}
