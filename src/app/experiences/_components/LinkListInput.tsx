"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { controlStyles } from "@/components/ui/Field";

type Props = {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  defaultValue?: string[];
  max: number;
};

/**
 * 링크 여러 개 입력: 칸마다 같은 name으로 전송 → 서버에서 formData.getAll(name).
 * 빈 칸은 서버 스키마가 버리므로, 처음에는 빈 칸 하나를 보여줍니다.
 */
export function LinkListInput({
  name,
  label,
  hint,
  error,
  defaultValue = [],
  max,
}: Props) {
  const id = useId();
  // key: 칸을 지울 때 React가 엉뚱한 입력칸을 재사용하지 않도록 고유값을 붙임
  const [rows, setRows] = useState(() =>
    (defaultValue.length > 0 ? defaultValue : [""]).map((value, index) => ({
      key: index,
      value,
    })),
  );
  const [nextKey, setNextKey] = useState(rows.length);

  function add() {
    if (rows.length >= max) return;
    setRows([...rows, { key: nextKey, value: "" }]);
    setNextKey(nextKey + 1);
  }

  function remove(key: number) {
    const next = rows.filter((row) => row.key !== key);
    // 마지막 칸을 지우면 빈 칸 하나는 남김
    setRows(next.length > 0 ? next : [{ key: nextKey, value: "" }]);
    if (next.length === 0) setNextKey(nextKey + 1);
  }

  function change(key: number, value: string) {
    setRows(rows.map((row) => (row.key === key ? { ...row, value } : row)));
  }

  const messageId = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={messageId}>
      <legend className="mb-1.5 text-sm font-medium text-fg">{label}</legend>

      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={row.key} className="flex items-center gap-2">
            <input
              type="url"
              inputMode="url"
              name={name}
              value={row.value}
              onChange={(event) => change(row.key, event.target.value)}
              placeholder="https://github.com/..."
              aria-label={`${label} ${index + 1}`}
              aria-invalid={error ? true : undefined}
              className={controlStyles(Boolean(error), "h-11")}
            />
            {(rows.length > 1 || row.value) && (
              <button
                type="button"
                onClick={() => remove(row.key)}
                aria-label={`${label} ${index + 1} 삭제`}
                className="flex size-11 shrink-0 items-center justify-center rounded-control text-fg-subtle hover:bg-wash hover:text-fg"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>

      {rows.length < max && (
        <Button variant="ghost" size="sm" onClick={add} className="self-start">
          <Plus className="size-4" aria-hidden />
          링크 추가
        </Button>
      )}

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
    </fieldset>
  );
}
