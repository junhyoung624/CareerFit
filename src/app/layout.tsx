import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/layout/SiteHeader";
import "./globals.css";

// npm 패키지의 폰트 파일을 빌드 시 복사해 우리 도메인에서 직접 서빙합니다 (외부 CDN 요청 없음).
const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  weight: "45 920",
  display: "swap",
  variable: "--font-pretendard",
});

export const metadata: Metadata = {
  title: {
    default: "CareerFit",
    template: "%s | CareerFit",
  },
  description:
    "내 경험을 정리하고 채용공고 요구사항과 근거 중심으로 비교해 지원 전략을 세우는 취업 지원 서비스",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <SiteHeader />
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}
