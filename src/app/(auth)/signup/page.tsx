import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "../_components/AuthShell";
import { GoogleButton } from "../_components/GoogleButton";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "회원가입" };

export default function SignupPage() {
  return (
    <AuthShell
      title="회원가입"
      description="이메일로 가입하거나 Google 계정으로 바로 시작하세요."
      form={<SignupForm />}
      social={<GoogleButton />}
      footer={
        <>
          이미 계정이 있나요?{" "}
          <Link
            href="/login"
            className="font-medium text-ink underline-offset-4 hover:underline"
          >
            로그인
          </Link>
        </>
      }
    />
  );
}
