"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { deleteExperience } from "../actions";

/** 확인 창을 거쳐 삭제합니다. 성공하면 서버가 목록으로 redirect합니다. */
export function DeleteButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function onClick() {
    if (
      !window.confirm(
        `"${title}" 경험을 삭제할까요?\n삭제하면 되돌릴 수 없어요.`,
      )
    ) {
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await deleteExperience(id);
      if (result?.error) setError(result.error);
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
