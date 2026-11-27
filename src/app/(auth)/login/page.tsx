import type { Metadata } from "next";
import Link from "next/link";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { safeNextPath } from "@/lib/auth/redirect";
import { AuthShell, Notice } from "../_components/AuthShell";
import { GoogleButton } from "../_components/GoogleButton";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "로그인" };

export default async function LoginPage(props: PageProps<"/login">) {
  const searchParams = await props.searchParams;
  const next = safeNextPath(searchParams.next) ?? undefined;

  const notice = searchParams.signedUp ? (
    <Notice>가입이 완료됐어요. 가입한 이메일로 로그인해 주세요.</Notice>
  ) : searchParams.checkEmail ? (
    <Notice>
      인증 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.
    </Notice>
  ) : searchParams.error ? (
    <ErrorBox
      title="로그인에 실패했습니다"
      description="잠시 후 다시 시도하거나 다른 방법으로 로그인해 주세요."
    />
  ) : null;

  return (
    <AuthShell
      title="로그인"
      description="경험을 정리하고 공고와 비교해 보세요."
      notice={notice}
      form={<LoginForm next={next} />}
      social={<GoogleButton next={next} />}
      footer={
        <>
          아직 계정이 없나요?{" "}
          <Link
            href="/signup"
            className="font-medium text-ink underline-offset-4 hover:underline"
          >
            회원가입
          </Link>
        </>
      }
    />
  );
}
