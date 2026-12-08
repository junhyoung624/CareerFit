"use client";

import { useEffect, useState, useTransition } from "react";
import { GitCompareArrows, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { analyzeJob } from "@/app/jobs/actions";
import { cn } from "@/lib/cn";
import { createMatchAnalysis } from "../actions";

/**
 * 매칭 버튼 (W3-3b). 버튼은 한 번 누르지만 서버에는 필요한 만큼 따로 요청합니다.
 *
 *   공고 분석이 없으면: 요청 1 analyzeJob(공고 분석) → 요청 2 createMatchAnalysis(매칭)
 *   공고 분석이 있으면: 요청 2만
 *
 * 왜 서버 액션 하나로 합치지 않나: Vercel은 "요청 하나"마다 실행 시간 제한이 있어서,
 * AI 두 번(최대 60초 + 90초)을 한 요청에 넣으면 둘 다 느린 날 매칭 도중에 끊길 수 있음.
 * 나누면 각자 제한을 따로 받고, 분석은 성공·매칭만 실패해도 분석은 저장돼 다시 누르면 매칭만 합니다.
 * 매칭이 성공하면 서버가 /analyses/[id]로 이동시킵니다.
 */

type Step = "analyze" | "match";

/** 기다리는 동안 보여줄 문구 (실제 진행률이 아니라 "멈춘 게 아니다"를 알려주는 용도) */
const STEP_TEXT: Record<Step, string[]> = {
  analyze: ["공고를 읽고 있어요", "필수·우대 역량을 정리하고 있어요"],
  match: ["내 경험과 하나씩 비교하고 있어요", "근거를 확인하고 있어요"],
};
const STEP_MS = 5000;

type Props = {
  jobPostingId: string;
  /** 공고 분석이 이미 있는지 (없으면 분석부터) */
  analyzed: boolean;
  /**
   * 공고를 다시 분석하고 매칭 (결과 화면의 "공고 분석"에서 사용).
   * 분석이 잘못됐을 때 다시 뽑기 위한 것이라 확인 창을 띄웁니다.
   */
  reanalyze?: boolean;
  /** 이미 매칭한 적이 있으면 보조 버튼 */
  variant?: "primary" | "secondary";
  /** 버튼과 문구 정렬 (목록 오른쪽 끝이면 end) */
  align?: "start" | "end";
};

export function MatchButton({
  jobPostingId,
  analyzed,
  reanalyze = false,
  variant = "primary",
  align = "start",
}: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [step, setStep] = useState<Step>("match");
  const [tick, setTick] = useState(0);
  // 분석은 성공했는데 매칭이 실패한 경우, 다시 누르면 분석을 건너뛰도록 기억
  const [hasAnalysis, setHasAnalysis] = useState(analyzed);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => window.clearInterval(timer);
  }, [pending]);

  function onClick() {
    if (
      reanalyze &&
      !window.confirm(
        "공고를 다시 분석하고 매칭할까요? 공고 분석이 새 결과로 바뀌어요.",
      )
    ) {
      return;
    }
    setError(undefined);
    setTick(0);

    startTransition(async () => {
      // 요청 1: 공고 분석 (필요할 때만)
      if (reanalyze || !hasAnalysis) {
        setStep("analyze");
        const analyzedResult = await analyzeJob(jobPostingId);
        if (analyzedResult.error) {
          setError(analyzedResult.error);
          return;
        }
        setHasAnalysis(true);
        setTick(0);
      }

      // 요청 2: 매칭 (성공하면 서버가 결과 화면으로 이동시켜서 아래로 내려오지 않음)
      setStep("match");
      const matched = await createMatchAnalysis(jobPostingId);
      if (matched.error) setError(matched.error);
    });
  }

  const texts = STEP_TEXT[step];
  const progress = texts[Math.min(tick, texts.length - 1)];
  const needsAnalysis = reanalyze || !hasAnalysis;

  const Icon = error ? RotateCw : GitCompareArrows;
  const label = error
    ? "다시 시도"
    : reanalyze
      ? "다시 분석하고 매칭"
      : "매칭하기";

  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        align === "end" ? "items-end text-right" : "items-start",
      )}
    >
      <Button
        variant={reanalyze ? "secondary" : variant}
        size="sm"
        onClick={onClick}
        loading={pending}
      >
        {!pending && <Icon className="size-4" aria-hidden />}
        {pending
          ? step === "analyze"
            ? "공고 분석 중"
            : "매칭하는 중"
          : label}
      </Button>
      {/* 화면 낭독기도 진행 상황을 읽도록 aria-live */}
      <p
        aria-live="polite"
        className="max-w-64 text-sm text-fg-muted empty:hidden"
      >
        {pending &&
          `${progress}… ${needsAnalysis ? "분석과 매칭까지 보통 15~40초" : "보통 10~30초"} 걸려요.`}
      </p>
      {error && !pending && (
        <p role="alert" className="max-w-64 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
