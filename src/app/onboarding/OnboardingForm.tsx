"use client";

import { useActionState } from "react";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Input } from "@/components/ui/Input";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { cn } from "@/lib/cn";
import {
  JOB_CATEGORIES,
  JOB_CATEGORY_LABELS,
  type JobCategory,
} from "@/types/job-category";
import { saveOnboarding, type OnboardingState } from "./actions";

export function OnboardingForm({
  current,
}: {
  current: { hasName: boolean; jobCategory: JobCategory | null };
}) {
  const [state, formAction] = useActionState<OnboardingState, FormData>(
    saveOnboarding,
    {},
  );
  const selected =
    state.values?.jobCategory ?? current.jobCategory ?? undefined;
  const categoryError = state.fieldErrors?.jobCategory?.[0];

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.formError && <ErrorBox title={state.formError} />}

      {/* 이메일 가입·구글 로그인은 이름이 이미 있어 숨깁니다. 이름이 없는 드문 경우만 표시. */}
      {!current.hasName && (
        <Input
          label="이름"
          name="name"
          autoComplete="name"
          required
          maxLength={50}
          hint="화면에 표시될 이름이에요."
          defaultValue={state.values?.name}
          error={state.fieldErrors?.name?.[0]}
        />
      )}

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={categoryError ? "jobCategory-error" : undefined}
      >
        <legend className="mb-1.5 text-sm font-medium text-fg">
          직군
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        </legend>
        {JOB_CATEGORIES.map((code) => (
          <label
            key={code}
            className={cn(
              "flex h-14 cursor-pointer items-center gap-3 rounded-control border bg-surface px-4 text-base text-fg transition-colors",
              "hover:bg-paper has-[:checked]:border-ink has-[:checked]:bg-ink-soft",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink/15",
              categoryError ? "border-danger" : "border-line-strong",
            )}
          >
            <input
              type="radio"
              name="jobCategory"
              value={code}
              defaultChecked={selected === code}
              className="size-4 accent-ink"
            />
            {JOB_CATEGORY_LABELS[code]}
          </label>
        ))}
        {categoryError && (
          <p id="jobCategory-error" className="text-sm text-danger">
            {categoryError}
          </p>
        )}
      </fieldset>

      <SubmitButton className="w-full">시작하기</SubmitButton>
    </form>
  );
}
