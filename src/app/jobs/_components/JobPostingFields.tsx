import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  JOB_TEXT_MAX,
  JOB_TEXT_MIN,
  type JobPostingEditField,
  type JobPostingFieldValues,
} from "@/lib/jobs/schema";

/**
 * 공고 입력칸(제목·회사명·주소·본문).
 * 가져오기 확인 폼(/jobs/new)과 수정 폼(/jobs/[id]/edit)이 함께 씁니다.
 * <form> 안에 넣어서 쓰고, 값은 name으로 FormData에 담겨 Server Action으로 갑니다.
 */
export function JobPostingFields({
  values,
  errors,
}: {
  values: JobPostingFieldValues;
  errors?: Partial<Record<JobPostingEditField, string[]>>;
}) {
  const err = (field: JobPostingEditField) => errors?.[field]?.[0];

  return (
    <>
      <Input
        label="공고 제목"
        name="title"
        required
        maxLength={200}
        placeholder="예: 프론트엔드 개발자 (React)"
        hint="목록과 분석 결과에서 공고를 구분하는 이름이에요."
        defaultValue={values.title}
        error={err("title")}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="회사명"
          name="company"
          maxLength={100}
          defaultValue={values.company}
          error={err("company")}
        />
        <Input
          label="공고 주소"
          name="url"
          type="url"
          inputMode="url"
          maxLength={2000}
          placeholder="https://"
          hint="있으면 나중에 원문으로 바로 갈 수 있어요."
          defaultValue={values.url}
          error={err("url")}
        />
      </div>
      <Textarea
        label="공고 본문"
        name="rawText"
        required
        rows={16}
        maxLength={JOB_TEXT_MAX}
        placeholder="주요 업무, 자격 요건, 우대 사항 등 공고 내용을 붙여넣어 주세요."
        hint={`${JOB_TEXT_MIN}자 이상. 공고와 무관한 글이 섞여 있어도 저장할 수 있어요.`}
        defaultValue={values.rawText}
        error={err("rawText")}
      />
    </>
  );
}
