"use client";

import { useEffect, useState, useTransition } from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createApplyStrategy } from "../actions";

/** 기다리는 동안 보여줄 문구 (실제 진행률이 아니라 "멈춘 게 아니다"를 알려주는 용도) */
const PROGRESS_TEXT = [
  "매칭 결과를 읽고 있어요",
  "강조할 경험을 고르고 있어요",
  "예상 면접 질문을 정리하고 있어요",
];
const STEP_MS = 6000;

/**
 * 지원 전략 만들기 버튼 (W4-1).
 * 성공하면 서버가 revalidatePath로 화면을 새로 그려 전략이 나타납니다.
 */
export function StrategyButton({
  analysisId,
  label = "지원 전략 만들기",
}: {
  analysisId: string;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => window.clearInterval(timer);
  }, [pending]);

  function onClick() {
    setError(undefined);
    setTick(0);
    startTransition(async () => {
      const result = await createApplyStrategy(analysisId);
      if (result.error) setError(result.error);
    });
  }

  const Icon = error ? RotateCw : Sparkles;
  const progress = PROGRESS_TEXT[Math.min(tick, PROGRESS_TEXT.length - 1)];

  return (
    <div className="flex flex-col items-start gap-2">
      <Button size="sm" onClick={onClick} loading={pending}>
        {!pending && <Icon className="size-4" aria-hidden />}
        {pending ? "만드는 중" : error ? "다시 시도" : label}
      </Button>
      <p
        aria-live="polite"
        className="max-w-72 text-sm text-fg-muted empty:hidden"
      >
        {pending && `${progress}… 보통 15~40초 걸려요.`}
      </p>
      {error && !pending && (
        <p role="alert" className="max-w-72 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
