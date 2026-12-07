"use client";

import { useEffect, useState, useTransition } from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { analyzeJob } from "../../actions";

/** 기다리는 동안 보여줄 단계 문구 (실제 진행률이 아니라 "멈춘 게 아니다"를 알려주는 용도) */
const STEPS = [
  "공고를 읽고 있어요",
  "필수·우대 역량을 나누고 있어요",
  "원문 근거 문장을 정리하고 있어요",
];
const STEP_MS = 3000;

type Props = {
  jobId: string;
  /** 이미 분석 결과가 있으면 "다시 분석" (보조 버튼 + 확인 창) */
  reanalyze?: boolean;
  /** 옆 버튼(원문 보기)과 같은 크기로 맞춤 */
  size?: "sm" | "md";
};

/**
 * "이 공고로 분석하기" 버튼. 성공하면 서버가 화면을 다시 그려서 분석 결과가 나타납니다.
 * 실패하면 에러 문구와 함께 같은 버튼이 "다시 시도"로 바뀝니다.
 */
export function AnalyzeJobButton({
  jobId,
  reanalyze = false,
  size = "sm",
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
    if (
      reanalyze &&
      !window.confirm("공고를 다시 분석할까요? 지금 결과는 새 결과로 바뀌어요.")
    ) {
      return;
    }
    setError(undefined);
    setStep(0);
    startTransition(async () => {
      const result = await analyzeJob(jobId);
      if (result.error) setError(result.error);
    });
  }

  const Icon = error ? RotateCw : Sparkles;
  const label = error
    ? "다시 시도"
    : reanalyze
      ? "다시 분석"
      : "이 공고로 분석하기";

  return (
    // 오른쪽 끝에 놓이는 버튼이라 문구도 오른쪽 정렬 (문구가 길어져도 버튼 위치가 그대로)
    <div className="flex flex-col items-end gap-2 text-right">
      <Button
        variant={reanalyze ? "secondary" : "primary"}
        size={size}
        onClick={onClick}
        loading={pending}
      >
        {!pending && <Icon className="size-4" aria-hidden />}
        {pending ? "분석하는 중" : label}
      </Button>
      {/* 화면 낭독기도 진행 상황을 읽도록 aria-live */}
      {/* 옆 버튼들과 한 줄에 있어서 문구 폭을 제한 */}
      <p
        aria-live="polite"
        className="max-w-64 text-sm text-fg-muted empty:hidden"
      >
        {pending && `${STEPS[step]}… 보통 5~15초 걸려요.`}
      </p>
      {error && !pending && (
        <p role="alert" className="max-w-64 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
