import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 페이지 공통 폭(최대 1080px)과 좌우 여백(모바일 16px). */
export function Container({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-page px-4 sm:px-6", className)}>
      {children}
    </div>
  );
}
