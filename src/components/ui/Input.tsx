import { useId, type ComponentProps } from "react";
import {
  FieldShell,
  controlStyles,
  describedBy,
  type FieldProps,
} from "./Field";

type InputProps = ComponentProps<"input"> & FieldProps;

export function Input({
  label,
  hint,
  error,
  id,
  required,
  className,
  ...props
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <FieldShell
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
    >
      <input
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(inputId, { label, hint, error })}
        className={controlStyles(Boolean(error), `h-11 ${className ?? ""}`)}
        {...props}
      />
    </FieldShell>
  );
}
