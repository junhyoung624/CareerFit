"use client";

import { useId, useRef } from "react";
import { ChevronRight, ScrollText, X } from "lucide-react";

/**
 * 추출된 텍스트를 팝업(모달)으로 보기.
 * 화면에는 누를 수 있는 칸만 두고, 누르면 브라우저 기본 <dialog>를 띄웁니다.
 * <dialog>.showModal()은 Esc로 닫기 · 뒤 화면 클릭 막기 · 포커스 가두기를 브라우저가 해 줘서
 * 접근성을 직접 구현하지 않아도 됩니다. 닫으면 포커스는 여는 버튼으로 돌아옵니다.
 */
export function ExtractedTextDialog({ text }: { text: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="flex w-full items-center gap-3 rounded-control border border-line px-4 py-3 text-left transition-colors hover:bg-paper"
      >
        <ScrollText className="size-5 shrink-0 text-fg-subtle" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium text-fg">
            추출된 텍스트 보기
          </span>
          <span className="text-sm text-fg-muted">
            PDF에서 읽은 글자예요. AI에 보낼 때는 이메일·전화번호·이름을 가려요.
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-subtle" aria-hidden />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        // 뒤 배경(::backdrop)을 누르면 닫기. 대화상자 안쪽을 누른 건 무시
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-card border border-line bg-surface p-0 text-fg backdrop:bg-fg/40"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex flex-col gap-0.5">
              <h2 id={titleId} className="font-semibold text-fg">
                추출된 텍스트
              </h2>
              <p className="text-sm text-fg-muted">
                글자가 제대로 읽혔는지 확인하는 용도예요. 줄바꿈이 어색해도
                괜찮아요.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="닫기"
              className="rounded-control p-1.5 text-fg-muted hover:bg-wash hover:text-fg"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <pre className="overflow-auto px-5 py-4 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap text-fg">
            {text}
          </pre>
        </div>
      </dialog>
    </>
  );
}
