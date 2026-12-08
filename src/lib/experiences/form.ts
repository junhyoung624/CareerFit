import type {
  ExperienceFormValues,
  ExperienceInput,
} from "@/lib/experiences/schema";

/**
 * 경험 폼 ↔ DB 변환 도우미.
 * 직접 등록·수정(experiences/actions.ts)에서 씁니다. (AI 초안 저장은 lib/experiences/ai-draft.ts)
 * ("use server" 파일은 async 함수만 내보낼 수 있어서 일반 함수는 여기에 둡니다.)
 */

export function readExperienceForm(formData: FormData): ExperienceFormValues {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    title: text("title"),
    jobCategory: text("jobCategory"),
    role: text("role"),
    // 태그는 같은 name의 hidden input 여러 개로 옵니다 → getAll
    tools: formData
      .getAll("tools")
      .filter((value): value is string => typeof value === "string"),
    work: text("work"),
    problem: text("problem"),
    solution: text("solution"),
    result: text("result"),
    // 링크 입력칸 여러 개가 같은 name으로 옵니다 → getAll
    evidenceUrls: formData
      .getAll("evidenceUrls")
      .filter((value): value is string => typeof value === "string"),
  };
}

/** 폼 필드 이름(camelCase) → DB 컬럼 이름(snake_case) */
export function toExperienceRow(input: ExperienceInput) {
  return {
    title: input.title,
    job_category: input.jobCategory,
    role: input.role,
    tools: input.tools,
    work: input.work,
    problem: input.problem,
    solution: input.solution,
    result: input.result,
    evidence_urls: input.evidenceUrls,
  };
}
