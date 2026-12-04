"use client";

import { useId, useRef, useState, useTransition, type DragEvent } from "react";
import { FileUp, LoaderCircle, ShieldCheck } from "lucide-react";
import { buttonStyles } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";
import {
  buildResumePath,
  checkResumeFile,
  RESUME_BUCKET,
  RESUME_MAX_MB,
} from "@/lib/resumes/schema";
import { processResume } from "../actions";

type Step = "idle" | "uploading" | "extracting";

const STEP_LABELS: Record<Exclude<Step, "idle">, string> = {
  uploading: "파일을 올리는 중…",
  extracting: "텍스트를 추출하는 중…",
};

/**
 * 1) 브라우저 → Supabase Storage로 파일 직접 업로드
 * 2) Server Action에 경로만 전달 → 서버가 텍스트 추출·저장
 */
export function ResumeUploader({
  userId,
  hasResume,
}: {
  userId: string;
  /** true면 "교체" 문구로 보여줍니다. */
  hasResume: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();
  const busy = step !== "idle";

  async function upload(file: File) {
    const problem = checkResumeFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    if (
      hasResume &&
      !window.confirm(
        "기존 이력서를 새 파일로 교체할까요?\n기존 파일·추출 텍스트와 아직 저장하지 않은 경험 초안은 삭제돼요.\n이미 저장한 경험은 그대로 남아요.",
      )
    ) {
      return;
    }

    setError(undefined);
    setStep("uploading");

    const path = buildResumePath(userId, crypto.randomUUID());
    const { error: uploadError } = await createClient()
      .storage.from(RESUME_BUCKET)
      .upload(path, file, { contentType: "application/pdf", upsert: false });

    if (uploadError) {
      setStep("idle");
      setError("파일을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
      return;
    }

    setStep("extracting");
    // transition 안에서 호출해야 서버의 revalidatePath 결과로 화면이 갱신됩니다.
    startTransition(async () => {
      const result = await processResume({ path, fileName: file.name });
      setStep("idle");
      if (!result.ok) setError(result.error);
    });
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
    <div className="flex flex-col gap-4">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-card border border-dashed px-5 py-8 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
          busy
            ? "cursor-wait border-line-strong bg-wash"
            : "cursor-pointer border-line-strong bg-surface hover:bg-paper",
          dragging && "border-ink bg-ink-soft",
        )}
      >
        <FileUp
          className="size-7 text-fg-subtle"
          aria-hidden
          strokeWidth={1.75}
        />
        <span className="flex flex-col gap-1">
          <span className="font-medium text-fg">
            {busy
              ? STEP_LABELS[step]
              : hasResume
                ? "새 이력서로 교체하기"
                : "이력서 PDF를 끌어다 놓거나 눌러서 선택"}
          </span>
          <span className="text-sm text-fg-muted">
            PDF · 최대 {RESUME_MAX_MB}MB
          </span>
        </span>
        {/* label 안에는 button을 넣을 수 없어 모양만 버튼인 span을 씁니다. */}
        <span
          aria-hidden
          className={buttonStyles({
            variant: hasResume ? "secondary" : "primary",
            size: "sm",
            className: busy ? "opacity-50" : undefined,
          })}
        >
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          파일 선택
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

      <p className="flex gap-2 text-sm text-fg-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          업로드한 이력서는 경험 초안 만들기 등 AI 분석에 사용돼요. 분석할 때
          추출된 텍스트가 외부 AI 서비스(Google Gemini)로 전송됩니다. 원본
          파일과 추출 텍스트는 언제든 삭제할 수 있어요.
        </span>
      </p>
    </div>
  );
}
