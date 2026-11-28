import { FileText, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { countTextChars, MIN_TEXT_CHARS } from "@/lib/resumes/schema";
import { DeleteResumeButton } from "./DeleteResumeButton";

type Props = {
  fileName: string;
  extractedText: string | null;
  createdAt: string;
};

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});

/** 등록된 이력서 정보 + 추출 텍스트 미리보기 (서버 컴포넌트) */
export function ResumePreview({ fileName, extractedText, createdAt }: Props) {
  const chars = countTextChars(extractedText);
  const tooLittleText = chars < MIN_TEXT_CHARS;

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <FileText
            className="mt-0.5 size-5 shrink-0 text-fg-subtle"
            aria-hidden
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-semibold break-all text-fg">{fileName}</p>
            <p className="text-sm text-fg-muted">
              {dateFormat.format(new Date(createdAt))} 업로드 · 글자{" "}
              {chars.toLocaleString("ko-KR")}자
            </p>
          </div>
        </div>
        <DeleteResumeButton />
      </div>

      {tooLittleText && (
        <div
          role="note"
          className="flex gap-3 rounded-card border border-needs-check/25 bg-needs-check-soft p-4"
        >
          <TriangleAlert
            className="mt-0.5 size-5 shrink-0 text-needs-check"
            aria-hidden
          />
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-semibold text-fg">텍스트를 거의 읽지 못했어요</p>
            <p className="text-fg-muted">
              스캔했거나 이미지로 만든 PDF는 글자를 꺼낼 수 없어요. 워드·한글
              등에서 &lsquo;PDF로 저장&rsquo;한 파일을 올려 주세요. PDF를 열어
              글자가 드래그로 선택되면 읽을 수 있는 파일이에요.
            </p>
          </div>
        </div>
      )}

      {extractedText && (
        // 기본으로 접어둡니다: 날것의 텍스트를 "정리된 결과"로 오해하지 않도록
        <details className="rounded-control border border-line">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-fg select-none hover:bg-paper">
            추출 확인용 원문
            <span className="mt-0.5 block font-normal text-fg-muted">
              글자가 제대로 읽혔는지 확인하는 용도예요. 줄바꿈이 어색해도
              괜찮아요. 경험별 정리는 AI가 해요.
            </span>
          </summary>
          <pre className="max-h-[28rem] overflow-auto border-t border-line px-4 py-3 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap text-fg">
            {extractedText}
          </pre>
        </details>
      )}
    </Card>
  );
}
