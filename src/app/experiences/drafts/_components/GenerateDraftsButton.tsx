"use client";

import { useEffect, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { generateDrafts } from "../actions";

/** 기다리는 동안 보여줄 단계 문구 (실제 진행률이 아니라 "멈춘 게 아니다"를 알려주는 용도) */
const STEPS = [
  "이력서를 읽고 있어요",
  "경험별로 나누고 있어요",
  "이력서 원문과 대조하고 있어요",
];
const STEP_MS = 4000;

type Props = {
  label: string;
  /** 있으면 누르기 전에 확인 창 (다시 만들기: 기존 초안이 사라짐) */
  confirmMessage?: string;
  variant?: "primary" | "secondary";
};

/**
 * "경험 초안 만들기" 버튼. 성공하면 서버가 화면을 다시 그려서 초안 목록이 나타납니다.
 * AI 호출은 보통 수 초~20초 걸려서, 누르는 동안 단계 문구를 바꿔 보여줍니다.
 */
export function GenerateDraftsButton({
  label,
  confirmMessage,
  variant = "primary",
}: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(
      () => setStep((s) => Math.min(s + 1, STEPS.length - 1)),
      STEP_MS,
    );
    return () => window.clearInterval(timer);
  }, [pending]);

  function onClick() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setError(undefined);
    setStep(0);
    startTransition(async () => {
      const result = await generateDrafts();
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant={variant} onClick={onClick} loading={pending}>
        {!pending && <Sparkles className="size-4" aria-hidden />}
        {pending ? "만드는 중" : label}
      </Button>
      {/* 화면 낭독기도 진행 상황을 읽도록 aria-live */}
      <p aria-live="polite" className="text-sm text-fg-muted">
        {pending && `${STEPS[step]}… 보통 10~20초 걸려요.`}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
