import { Container } from "@/components/layout/Container";

/** (auth) 그룹 공통: 화면 가운데 좁은 폼 영역. 괄호 폴더는 URL에 포함되지 않습니다 (/login, /signup). */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <Container className="flex flex-1 justify-center py-10 sm:py-16">
      <div className="w-full max-w-sm">{children}</div>
    </Container>
  );
}
