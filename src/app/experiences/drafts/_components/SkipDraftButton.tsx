"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { setDraftSkipped } from "../actions";

/** 건너뛰기 / 되돌리기. 저장하지 않을 초안을 목록에서 흐리게 표시합니다. */
export function SkipDraftButton({
  index,
  version,
  skipped,
}: {
  index: number;
  version: string;
  skipped: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function onClick() {
    setError(undefined);
    startTransition(async () => {
      const result = await setDraftSkipped(index, version, !skipped);
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="ghost" size="sm" onClick={onClick} loading={pending}>
        {skipped ? "되돌리기" : "건너뛰기"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
