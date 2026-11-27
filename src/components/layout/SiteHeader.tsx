import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { buttonStyles } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { getCurrentUser } from "@/lib/auth/session";
import { Container } from "./Container";
import { MobileMenu } from "./MobileMenu";
import { NAV_ITEMS } from "./nav-items";

/**
 * 서버 컴포넌트: 로고와 링크는 HTML로만 내려갑니다.
 * 열고 닫는 상태가 필요한 MobileMenu만 클라이언트 컴포넌트입니다.
 * 로그인 여부는 서버에서 쿠키로 확인합니다.
 */
export async function SiteHeader() {
  const user = await getCurrentUser();
  const isLoggedIn = Boolean(user);

  return (
    <header className="relative border-b border-line bg-surface">
      <Container className="flex h-16 items-center justify-between">
        <Link
          href="/"
          className="rounded-control text-[17px] font-semibold tracking-tight text-ink"
        >
          CareerFit
        </Link>

        <nav
          aria-label="주요 메뉴"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={buttonStyles({ variant: "ghost", size: "sm" })}
            >
              {item.label}
            </Link>
          ))}
          {isLoggedIn ? (
            <form action={logout} className="ml-2">
              <SubmitButton variant="secondary" size="sm">
                로그아웃
              </SubmitButton>
            </form>
          ) : (
            <Link
              href="/login"
              className={buttonStyles({
                variant: "secondary",
                size: "sm",
                className: "ml-2",
              })}
            >
              로그인
            </Link>
          )}
        </nav>

        <MobileMenu items={NAV_ITEMS} isLoggedIn={isLoggedIn} />
      </Container>
    </header>
  );
}
