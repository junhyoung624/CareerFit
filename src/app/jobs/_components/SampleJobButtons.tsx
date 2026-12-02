"use client";

import { useState, useTransition } from "react";
import { ChevronRight, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { copySampleJob } from "../actions";

/** 화면에 보여줄 정보만 (본문은 서버에 두고 브라우저로 보내지 않음) */
export type SampleJobOption = {
  id: string;
  categoryLabel: string;
  title: string;
  company: string;
};

/**
 * "예시 공고로 체험하기" 버튼 목록.
 * 누르면 서버가 예시를 내 공고로 복사하고 상세 화면으로 이동합니다. (이미 복사했으면 그 공고로 이동)
 */
export function SampleJobButtons({ samples }: { samples: SampleJobOption[] }) {
  const [pending, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState<string>();

  function onClick(id: string) {
    setError(undefined);
    setPendingId(id);
    startTransition(async () => {
      // 성공하면 서버가 redirect → 이 아래는 실패했을 때만 실행됨
      const result = await copySampleJob(id);
      if (result?.error) setError(result.error);
      setPendingId(undefined);
    });
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <ul className="grid gap-2 sm:grid-cols-3">
        {samples.map((sample) => {
          const loading = pending && pendingId === sample.id;
          return (
            <li key={sample.id}>
              <button
                type="button"
                onClick={() => onClick(sample.id)}
                // 하나를 누르는 동안에는 전부 막아서 중복 요청 방지
                disabled={pending}
                aria-busy={loading || undefined}
                className={cn(
                  "group flex h-full w-full items-center justify-between gap-3 rounded-control border border-line-strong bg-surface p-3.5 text-left transition-colors hover:bg-paper",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                )}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm text-fg-muted">
                    {sample.categoryLabel} · {sample.company}
                  </span>
                  <span className="text-[15px] font-medium break-words text-fg">
                    {sample.title}
                  </span>
                </span>
                {loading ? (
                  <LoaderCircle
                    className="size-4 shrink-0 animate-spin text-fg-muted"
                    aria-hidden
                  />
                ) : (
                  <ChevronRight
                    className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
