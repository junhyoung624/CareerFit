"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { buttonStyles } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { NavItem } from "./nav-items";

/** 768px 미만에서만 보이는 메뉴. 열림 상태(useState)가 필요해서 클라이언트 컴포넌트입니다. */
export function MobileMenu({
  items,
  isLoggedIn,
}: {
  items: NavItem[];
  isLoggedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  // 메뉴가 열려 있을 때 Esc로 닫기
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="-mr-2 inline-flex size-11 items-center justify-center rounded-control text-fg hover:bg-wash"
      >
        {open ? (
          <X className="size-5" aria-hidden />
        ) : (
          <Menu className="size-5" aria-hidden />
        )}
        <span className="sr-only">{open ? "메뉴 닫기" : "메뉴 열기"}</span>
      </button>

      {open && (
        <nav
          id={panelId}
          aria-label="모바일 메뉴"
          className="absolute inset-x-0 top-full z-20 border-b border-line bg-surface"
        >
          <ul className="flex flex-col px-4 py-2">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={close}
                  className="flex h-12 items-center rounded-control px-2 text-base text-fg hover:bg-wash"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="pt-2 pb-3">
              {isLoggedIn ? (
                <form action={logout}>
                  <SubmitButton variant="secondary" className="w-full">
                    로그아웃
                  </SubmitButton>
                </form>
              ) : (
                <Link
                  href="/login"
                  onClick={close}
                  className={buttonStyles({
                    variant: "secondary",
                    className: "w-full",
                  })}
                >
                  로그인
                </Link>
              )}
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
