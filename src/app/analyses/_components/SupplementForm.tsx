"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { CircleCheck, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { SUPPLEMENT_MAX_LENGTH } from "@/lib/experiences/supplement";
import { supplementExperience } from "../actions";

/**
 * "확인 필요"·"정보 부족" 항목에서 내 경험 보충하기 (W3-4).
 * 고른 경험의 "한 일" 끝에 덧붙이고, 다시 매칭은 사용자가 위의 안내 버튼으로 한 번에 합니다.
 */
type Props = {
  analysisId: string;
  /** 고를 수 있는 내 경험 (지금 있는 것만) */
  experiences: { id: string; title: string }[];
  /** 처음에 골라 둘 경험 (AI가 근거로 든 경험) */
  defaultExperienceId?: string;
};

export function SupplementForm({
  analysisId,
  experiences,
  defaultExperienceId,
}: Props) {
  const [open, setOpen] = useState(false);
  const [experienceId, setExperienceId] = useState(defaultExperienceId ?? "");
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [savedTo, setSavedTo] = useState<string>();
  const [pending, startTransition] = useTransition();
  const hintId = useId();

  if (experiences.length === 0) return null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = await supplementExperience(analysisId, {
        experienceId,
        text,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSavedTo(result.experienceTitle);
      setText("");
      setOpen(false);
    });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {savedTo && !open && (
        <p role="status" className="flex gap-2 text-sm text-confirmed">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          &quot;{savedTo}&quot; 경험에 추가했어요. 보충을 마치면 위의 다시
          매칭을 눌러 주세요.
        </p>
      )}

      {!open ? (
        // 좁은 화면에서는 설명이 버튼 아래로 내려감
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-describedby={hintId}
            onClick={() => {
              setSavedTo(undefined);
              setOpen(true);
            }}
          >
            <PencilLine className="size-4" aria-hidden />
            {savedTo ? "더 보충하기" : "내 경험으로 보충하기"}
          </Button>
          <p
            id={hintId}
            className="min-w-0 flex-1 basis-56 text-sm text-fg-muted"
          >
            이력서나 저장된 경험에 빠진 내용이 있다면 적어 주세요. 해 본 적이
            없다면 쓰지 않아도 괜찮아요.
          </p>
        </div>
      ) : (
        <form
          aria-label="내 경험으로 보충하기"
          onSubmit={onSubmit}
          className="flex flex-col gap-3 rounded-card bg-paper p-4"
        >
          <Select
            label="어느 경험에 추가할까요?"
            value={experienceId}
            onChange={(e) => setExperienceId(e.target.value)}
            required
          >
            <option value="" disabled>
              경험을 골라 주세요
            </option>
            {experiences.map((experience) => (
              <option key={experience.id} value={experience.id}>
                {experience.title}
              </option>
            ))}
          </Select>
          <Textarea
            label="이 요구사항과 관련해 실제로 한 일"
            hint={`실제로 한 일만 적어 주세요. AI는 이 내용이 사실인지 확인할 수 없어요. 경험의 "한 일" 끝에 덧붙여요. (${text.length}/${SUPPLEMENT_MAX_LENGTH}자)`}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={SUPPLEMENT_MAX_LENGTH}
            placeholder="예: Zustand로 로그인 상태와 찜 목록을 관리"
            // 버튼이 사라지며 포커스를 잃지 않도록 입력칸으로 옮김 (키보드 사용자)
            autoFocus
            error={error}
            required
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={pending}>
              경험에 추가
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setError(undefined);
              }}
            >
              취소
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
