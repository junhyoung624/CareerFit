/**
 * className 문자열을 합칩니다. false·undefined·null은 건너뜁니다.
 * 예: cn("px-4", isActive && "bg-ink", className)
 */
export function cn(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(" ");
}
