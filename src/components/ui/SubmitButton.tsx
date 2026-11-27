"use client";

import { useFormStatus } from "react-dom";
import { Button } from "./Button";
import type { ComponentProps } from "react";

/**
 * <form> 안에 넣으면 제출 중일 때 자동으로 스피너가 돌고 클릭이 막힙니다.
 * useFormStatus는 "자기를 감싼 form"의 상태를 읽기 때문에 반드시 form 안에 있어야 합니다.
 */
export function SubmitButton(
  props: Omit<ComponentProps<typeof Button>, "type" | "loading">,
) {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={pending} {...props} />;
}
