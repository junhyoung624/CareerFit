"use client";

import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";

/** 페이지에서 예상치 못한 에러가 나면 이 화면이 대신 보입니다. (에러 경계는 클라이언트 컴포넌트여야 함) */
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <Container className="py-10 sm:py-16">
      <ErrorBox
        title="페이지를 불러오지 못했습니다"
        description="잠시 후 다시 시도해 주세요. 문제가 계속되면 새로고침해 보세요."
        action={
          <Button variant="secondary" size="sm" onClick={reset}>
            다시 시도
          </Button>
        }
      />
    </Container>
  );
}
