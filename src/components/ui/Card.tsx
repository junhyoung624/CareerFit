import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type CardPadding = "none" | "md" | "lg";

const paddings: Record<CardPadding, string> = {
  none: "",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8",
};

type CardProps = ComponentProps<"div"> & { padding?: CardPadding };

/** 그림자 없이 얇은 보더로 영역을 구분합니다. */
export function Card({ padding = "md", className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-surface",
        paddings[padding],
        className,
      )}
      {...props}
    />
  );
}
