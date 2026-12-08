import { ExternalLink } from "lucide-react";
import { buttonStyles } from "@/components/ui/Button";

/** 공고 원문 사이트를 새 탭으로 여는 버튼 (공고 본문 카드 · 분석 결과 카드에서 함께 사용) */
export function OriginalLinkButton({ url }: { url: string }) {
  return (
    // noopener: 새 탭의 외부 사이트가 window.opener로 이 탭을 조작하지 못하게
    // noreferrer: 외부 사이트에 우리 주소(Referer)를 보내지 않음
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonStyles({ variant: "secondary", size: "sm" })}
    >
      <ExternalLink className="size-4" aria-hidden />
      원문 보기
      <span className="sr-only">(새 탭에서 열림)</span>
    </a>
  );
}
