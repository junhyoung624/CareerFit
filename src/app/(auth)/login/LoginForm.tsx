"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/Input";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { login, type LoginState } from "../actions";

/**
 * useActionState: Server Action의 반환값(에러 등)을 화면 상태로 받습니다.
 * 성공하면 서버에서 redirect하므로 여기로 돌아오는 건 실패한 경우뿐입니다.
 */
export function LoginForm({ next }: { next?: string }) {
  const [state, formAction] = useActionState<LoginState, FormData>(login, {});

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}

      {state.formError && <ErrorBox title={state.formError} />}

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
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password?.[0]}
      />

      <SubmitButton className="mt-1 w-full">로그인</SubmitButton>
    </form>
  );
}
