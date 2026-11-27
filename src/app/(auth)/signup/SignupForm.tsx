"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/Input";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signup, type SignupState } from "../actions";

export function SignupForm() {
  const [state, formAction] = useActionState<SignupState, FormData>(signup, {});

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.formError && <ErrorBox title={state.formError} />}

      <Input
        label="이름"
        name="name"
        autoComplete="name"
        required
        maxLength={50}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name?.[0]}
      />
      <Input
        label="이메일"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email?.[0]}
      />
      <Input
        label="비밀번호"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="8자 이상"
        error={state.fieldErrors?.password?.[0]}
      />
      <Input
        label="비밀번호 확인"
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.passwordConfirm?.[0]}
      />

      <SubmitButton className="mt-1 w-full cursor-pointer">
        회원가입
      </SubmitButton>
    </form>
  );
}
