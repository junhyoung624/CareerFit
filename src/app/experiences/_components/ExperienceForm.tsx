"use client";

import { useActionState, type ReactNode } from "react";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/Button";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Textarea } from "@/components/ui/Textarea";
import {
  TOOLS_MAX,
  TOOL_MAX_LENGTH,
  type ExperienceFormState,
  type ExperienceFormValues,
} from "@/lib/experiences/schema";
import { JOB_CATEGORIES, JOB_CATEGORY_LABELS } from "@/types/job-category";
import { TagInput } from "./TagInput";

type Props = {
  /** createExperience 또는 updateExperience.bind(null, id) */
  action: (
    prev: ExperienceFormState,
    formData: FormData,
  ) => Promise<ExperienceFormState>;
  initial: ExperienceFormValues;
  submitLabel: string;
};

/** 등록과 수정이 같이 쓰는 폼 */
export function ExperienceForm({ action, initial, submitLabel }: Props) {
  const [state, formAction] = useActionState(action, {});
  const values = state.values ?? initial;
  const err = (field: keyof ExperienceFormValues) =>
    state.fieldErrors?.[field]?.[0];

  return (
    <form action={formAction} className="flex flex-col gap-8" noValidate>
      {state.formError && <ErrorBox title={state.formError} />}

      {/* 검증 실패 후 돌아온 값으로 입력칸을 다시 그리기 위한 key (uncontrolled 입력의 defaultValue 갱신) */}
      <div key={JSON.stringify(values)} className="flex flex-col gap-8">
        <Section title="기본 정보">
          <Input
            label="경험명"
            name="title"
            required
            maxLength={100}
            placeholder="예: 가구 쇼핑몰 리뉴얼 프로젝트"
            defaultValue={values.title}
            error={err("title")}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              label="직무"
              name="jobCategory"
              required
              defaultValue={values.jobCategory}
              error={err("jobCategory")}
            >
              {JOB_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {JOB_CATEGORY_LABELS[code]}
                </option>
              ))}
            </Select>
            <Input
              label="수행 역할"
              name="role"
              maxLength={100}
              placeholder="예: 프론트엔드 개발"
              defaultValue={values.role}
              error={err("role")}
            />
          </div>
          <TagInput
            name="tools"
            label="사용 기술·도구"
            hint="Enter 또는 쉼표로 추가해요."
            placeholder="예: React"
            max={TOOLS_MAX}
            maxLength={TOOL_MAX_LENGTH}
            defaultValue={values.tools}
            error={err("tools")}
          />
        </Section>

        <Section
          title="무엇을 했나요"
          description="채울수록 공고와 비교할 때 근거를 정확하게 찾을 수 있어요. 나중에 채워도 괜찮아요."
        >
          <Textarea
            label="문제"
            name="problem"
            rows={4}
            maxLength={2000}
            hint="어떤 상황이었고, 무엇이 문제였나요?"
            defaultValue={values.problem}
            error={err("problem")}
          />
          <Textarea
            label="해결 과정"
            name="solution"
            rows={5}
            maxLength={2000}
            hint="직접 맡은 부분을 중심으로, 어떻게 해결했나요?"
            defaultValue={values.solution}
            error={err("solution")}
          />
          <Textarea
            label="성과"
            name="result"
            rows={3}
            maxLength={2000}
            hint="숫자로 말할 수 있으면 좋아요. (예: 로딩 시간 40% 단축)"
            defaultValue={values.result}
            error={err("result")}
          />
        </Section>

        <Section title="증빙">
          <Input
            label="증빙 링크"
            name="evidenceUrl"
            type="url"
            inputMode="url"
            placeholder="https://github.com/..."
            hint="GitHub, 배포 주소, 노션 등"
            defaultValue={values.evidenceUrl}
            error={err("evidenceUrl")}
          />
        </Section>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/experiences"
          className={buttonStyles({ variant: "secondary" })}
        >
          취소
        </Link>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 border-b border-line pb-3">
        <legend className="text-base font-semibold text-fg">{title}</legend>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}
