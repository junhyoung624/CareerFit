"use client";

import { useActionState } from "react";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type {
  JobPostingEditState,
  JobPostingFieldValues,
} from "@/lib/jobs/schema";
import { JobPostingFields } from "./JobPostingFields";

type EditAction = (
  prev: JobPostingEditState,
  formData: FormData,
) => Promise<JobPostingEditState>;

/** 공고 수정 폼. 저장에 성공하면 서버가 상세 화면으로 redirect합니다. */
export function EditJobForm({
  action,
  initial,
  cancelHref,
}: {
  /** updateJobPosting.bind(null, id) */
  action: EditAction;
  initial: JobPostingFieldValues;
  cancelHref: string;
}) {
  const [state, formAction] = useActionState(action, {});
  // 검증 실패로 돌아온 값이 있으면 그걸 우선 (사용자가 고친 내용 유지)
  const values = state.values ?? initial;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.formError && <ErrorBox title={state.formError} />}

      {/* 검증 실패 후 돌아온 값으로 입력칸을 다시 그리기 위한 key */}
      <div key={JSON.stringify(values)} className="flex flex-col gap-5">
        <JobPostingFields values={values} errors={state.fieldErrors} />
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={buttonStyles({ variant: "ghost" })}>
          취소
        </Link>
        <SubmitButton>변경사항 저장</SubmitButton>
      </div>
    </form>
  );
}
