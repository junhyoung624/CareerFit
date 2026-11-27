import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";

/** 로그인·회원가입 화면의 공통 틀: 제목, 안내, 폼, 구분선, 구글 버튼, 하단 링크 */
export function AuthShell({
  title,
  description,
  notice,
  form,
  social,
  footer,
}: {
  title: string;
  description: string;
  notice?: ReactNode;
  form: ReactNode;
  social: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          {title}
        </h1>
        <p className="text-sm text-fg-muted">{description}</p>
      </div>

      {notice}

      <Card className="flex flex-col gap-5">
        {form}
        <div className="flex items-center gap-3 text-xs text-fg-subtle">
          <span className="h-px flex-1 bg-line" />
          또는
          <span className="h-px flex-1 bg-line" />
        </div>
        {social}
      </Card>

      <p className="text-center text-sm text-fg-muted">{footer}</p>
    </div>
  );
}

/** 성공·안내 메시지 (에러는 ErrorBox 사용) */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-card border border-confirmed/25 bg-confirmed-soft p-4 text-sm text-fg"
    >
      {children}
    </div>
  );
}
