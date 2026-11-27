import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 로딩 중 자리 표시. 크기는 className으로 지정합니다. (예: "h-5 w-40") */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-control bg-wash", className)}
    />
  );
}

/** 여러 줄 텍스트 자리 표시. 마지막 줄은 짧게 그립니다. */
export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn("h-4", i === lines - 1 ? "w-3/5" : "w-full")}
        />
      ))}
    </div>
  );
}

/**
 * 스켈레톤 묶음을 감싸서 스크린리더에 "불러오는 중"을 알려줍니다.
 * 예: <LoadingRegion><SkeletonText /></LoadingRegion>
 */
export function LoadingRegion({
  label = "불러오는 중",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
