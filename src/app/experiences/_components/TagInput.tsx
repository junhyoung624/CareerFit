"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { FieldShell, describedBy } from "@/components/ui/Field";
import { cn } from "@/lib/cn";

type TagInputProps = {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  defaultValue?: string[];
  max: number;
  maxLength: number;
  placeholder?: string;
};

/**
 * 태그 입력: Enter 또는 쉼표로 추가, ✕ 또는 빈 칸에서 Backspace로 삭제.
 * 태그마다 같은 name의 hidden input을 만들어 폼과 함께 전송합니다 (서버에서 formData.getAll).
 */
export function TagInput({
  name,
  label,
  hint,
  error,
  defaultValue = [],
  max,
  maxLength,
  placeholder,
}: TagInputProps) {
  const id = useId();
  const [tags, setTags] = useState<string[]>(defaultValue);
  const [draft, setDraft] = useState("");

  function addFrom(text: string) {
    // "React, TypeScript"처럼 쉼표로 여러 개를 붙여넣어도 나눠서 추가
    const next = [...tags];
    for (const raw of text.split(",")) {
      const tag = raw.trim().slice(0, maxLength);
      const exists = next.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (tag && !exists && next.length < max) next.push(tag);
    }
    setTags(next);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // 한글 조합 중 Enter는 무시 (안 하면 마지막 글자가 태그로 한 번 더 들어감)
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault(); // Enter로 폼이 제출되지 않게
      if (draft.trim()) addFrom(draft);
    } else if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      setTags(tags.slice(0, -1));
    }
  }

  const remove = (tag: string) => setTags(tags.filter((t) => t !== tag));
  const full = tags.length >= max;

  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div
        className={cn(
          "flex min-h-11 flex-wrap items-center gap-1.5 rounded-control border bg-surface px-2 py-1.5 transition-colors",
          "focus-within:ring-2",
          error
            ? "border-danger focus-within:ring-danger/15"
            : "border-line-strong focus-within:border-ink focus-within:ring-ink/15",
        )}
      >
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-tag bg-ink-soft py-1 pr-1 pl-2 text-sm text-ink"
          >
            {tag}
            <button
              type="button"
              onClick={() => remove(tag)}
              aria-label={`${tag} 삭제`}
              className="inline-flex size-5 items-center justify-center rounded-tag hover:bg-ink/10"
            >
              <X className="size-3.5" aria-hidden />
            </button>
            <input type="hidden" name={name} value={tag} />
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && addFrom(draft)}
          disabled={full}
          placeholder={full ? `최대 ${max}개` : placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { label, hint, error })}
          className="h-8 min-w-32 flex-1 bg-transparent px-1 text-base text-fg outline-none placeholder:text-fg-subtle disabled:cursor-not-allowed"
        />
      </div>
    </FieldShell>
  );
}
