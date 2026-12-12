"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

type CopyState = "idle" | "copied" | "failed";

/** 복사됨 표시를 보여주는 시간 */
const RESET_MS = 2000;

/**
 * 글을 클립보드에 복사하는 작은 버튼 (W4-1 지원 전략).
 * 복사 결과는 버튼 문구와 aria-live로 알려줍니다 (화면 낭독기도 읽음).
 * 클립보드 권한이 없거나 http 주소면 실패할 수 있어, 그때는 직접 선택해 복사하라고 안내합니다.
 */
export function CopyButton({
  text,
  label = "복사",
  className,
}: {
  text: string;
  /** 화면 낭독기용 설명 (예: "이력서 강조 포인트 1 복사") */
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), RESET_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function onClick() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-control px-2 text-sm text-fg-muted transition-colors hover:bg-wash hover:text-fg",
        state === "failed" && "text-danger hover:text-danger",
        className,
      )}
    >
      {state === "copied" ? (
        <Check className="size-4" aria-hidden />
      ) : (
        <Copy className="size-4" aria-hidden />
      )}
      <span aria-live="polite">
        {state === "copied"
          ? "복사됨"
          : state === "failed"
            ? "복사 실패 · 직접 선택해 주세요"
            : "복사"}
      </span>
    </button>
  );
}
