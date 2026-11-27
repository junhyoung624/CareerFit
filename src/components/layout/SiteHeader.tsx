import Link from "next/link";
import { buttonStyles } from "@/components/ui/Button";
import { Container } from "./Container";
import { MobileMenu } from "./MobileMenu";
import { NAV_ITEMS } from "./nav-items";

/**
 * 서버 컴포넌트: 로고와 링크는 HTML로만 내려갑니다.
 * 열고 닫는 상태가 필요한 MobileMenu만 클라이언트 컴포넌트입니다.
 */
export function SiteHeader() {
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
        </nav>

        <MobileMenu items={NAV_ITEMS} />
      </Container>
    </header>
  );
}
