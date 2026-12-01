"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { FileUp, LoaderCircle } from "lucide-react";
import { buttonStyles } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { cn } from "@/lib/cn";
import {
  buildJobPdfPath,
  checkJobPdfFile,
  JOB_PDF_BUCKET,
  JOB_PDF_MAX_MB,
  type JobDraft,
} from "@/lib/jobs/schema";
import { createClient } from "@/lib/supabase/client";
import { importJobFromPdf } from "../../actions";

type Step = "idle" | "uploading" | "extracting";

const STEP_LABELS: Record<Exclude<Step, "idle">, string> = {
  uploading: "PDF를 올리는 중…",
  extracting: "글자를 추출하는 중…",
};

/**
 * 공고 PDF 업로드 (이력서 업로드와 같은 방식)
 * 1) 브라우저 → Supabase Storage로 직접 업로드 (Vercel 요청 크기 4.5MB 제한 회피)
 * 2) Server Action에 경로만 전달 → 서버가 글자 추출 후 원본 PDF 삭제 → 초안 반환
 */
export function JobPdfUpload({
  userId,
  onDraft,
  compact = false,
}: {
  userId: string;
  onDraft: (draft: JobDraft) => void;
  /** true면 URL 실패 안내 아래에 들어가는 작은 모양 */
  compact?: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const busy = step !== "idle";

  async function upload(file: File) {
    const problem = checkJobPdfFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(undefined);
    setStep("uploading");

    const path = buildJobPdfPath(userId, crypto.randomUUID());
    const { error: uploadError } = await createClient()
      .storage.from(JOB_PDF_BUCKET)
      .upload(path, file, { contentType: "application/pdf", upsert: false });
    if (uploadError) {
      setStep("idle");
      setError("파일을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
      return;
    }

    setStep("extracting");
    try {
      const result = await importJobFromPdf({ path, fileName: file.name });
      if (result.ok) onDraft(result.draft);
      else setError(result.error);
    } catch {
      setError("PDF를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setStep("idle");
    }
  }

  function onFiles(files: FileList | null) {
    const file = files?.[0];
    if (inputRef.current) inputRef.current.value = ""; // 같은 파일을 다시 골라도 동작하도록
    if (file && !busy) void upload(file);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    onFiles(event.dataTransfer.files);
  }

  return (
    <div className="flex flex-col gap-3">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-card border border-dashed text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
          compact ? "px-4 py-5" : "px-5 py-8",
          busy
            ? "cursor-wait border-line-strong bg-wash"
            : "cursor-pointer border-line-strong bg-surface hover:bg-paper",
          dragging && "border-ink bg-ink-soft",
        )}
      >
        {!compact && (
          <FileUp
            className="size-7 text-fg-subtle"
            aria-hidden
            strokeWidth={1.75}
          />
        )}
        <span className="flex flex-col gap-1">
          <span className="font-medium text-fg">
            {busy ? STEP_LABELS[step] : "공고 PDF를 끌어다 놓거나 눌러서 선택"}
          </span>
          <span className="text-sm text-fg-muted">
            공고 페이지에서 Ctrl+P → 대상 “PDF로 저장” · 최대 {JOB_PDF_MAX_MB}MB
          </span>
        </span>
        {/* label 안에는 button을 넣을 수 없어 모양만 버튼인 span을 씁니다. */}
        <span
          aria-hidden
          className={buttonStyles({
            variant: compact ? "primary" : "secondary",
            size: "sm",
            className: busy ? "opacity-50" : undefined,
          })}
        >
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          PDF 선택
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={busy}
          onChange={(event) => onFiles(event.target.files)}
        />
      </label>

      <p role="status" aria-live="polite" className="sr-only">
        {busy ? STEP_LABELS[step] : ""}
      </p>

      {error && <ErrorBox title={error} />}

      {!compact && (
        <p className="text-sm text-fg-muted">
          페이지를 열자마자 인쇄하면 아래쪽 추천 공고가 덜 섞여요. 올린 PDF는
          글자만 추출하고 바로 삭제해요.
        </p>
      )}
    </div>
  );
}
