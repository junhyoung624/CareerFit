"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { deleteResume } from "../actions";

/** 원본 PDF(Storage)와 추출 텍스트(DB)를 함께 삭제합니다. */
export function DeleteResumeButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function onClick() {
    if (
      !window.confirm(
        "이력서를 삭제할까요?\n원본 파일과 추출 텍스트가 모두 삭제되고 되돌릴 수 없어요.\n(이미 저장한 경험은 그대로 남아요.)",
      )
    ) {
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await deleteResume();
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="ghost"
        size="sm"
        onClick={onClick}
        loading={pending}
        className="text-danger hover:bg-danger-soft hover:text-danger"
      >
        {!pending && <Trash2 className="size-4" aria-hidden />}
        삭제
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
