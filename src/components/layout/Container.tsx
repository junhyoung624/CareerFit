import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * 페이지 공통 폭과 좌우 여백(모바일 16px). 항상 가운데 정렬.
 *   page   : 최대 1080px. 카드가 여러 열로 놓이는 목록·대시보드
 *   medium : 최대 1024px. 폼 + 옆 패널처럼 2열인 화면
 *   narrow : 최대 768px. 폼·한 줄 목록처럼 1열인 화면 → 제목과 내용이 함께 가운데로
 */
const SIZES = {
  page: "max-w-page",
  medium: "max-w-5xl",
  narrow: "max-w-3xl",
} as const;

export function Container({
  size = "page",
  className,
  children,
}: {
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full px-4 sm:px-6", SIZES[size], className)}>
      {children}
    </div>
  );
}
