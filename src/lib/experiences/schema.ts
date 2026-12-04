import { z } from "zod";
import { JOB_CATEGORIES } from "@/types/job-category";

/**
 * 경험 입력 검증 (W1-5, A안).
 * 필수: 경험명 · 직무 / 나머지는 선택 → 가볍게 등록하고 나중에 보충.
 * 빈 문자열은 DB에 null로 저장합니다 ("입력 안 함"을 명확히 구분).
 */

export const TOOLS_MAX = 20;
/** 증빙 링크 최대 개수 (DB check 제약과 같게, 0008) */
export const EVIDENCE_URLS_MAX = 5;
export const TOOL_MAX_LENGTH = 30;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}은(는) ${max}자 이하로 입력해 주세요.`)
    .transform((value) => (value === "" ? null : value));

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export const experienceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "경험명을 입력해 주세요.")
    .max(100, "경험명은 100자 이하로 입력해 주세요."),
  jobCategory: z.enum(JOB_CATEGORIES, "직무를 선택해 주세요."),
  role: optionalText(100, "수행 역할"),
  tools: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(
          TOOL_MAX_LENGTH,
          `태그는 ${TOOL_MAX_LENGTH}자 이하로 입력해 주세요.`,
        ),
    )
    .max(TOOLS_MAX, `기술·도구는 ${TOOLS_MAX}개까지 입력할 수 있어요.`)
    // 대소문자만 다른 중복 제거 (React / react)
    .transform((tools) =>
      tools.filter(
        (tool, index) =>
          tools.findIndex((t) => t.toLowerCase() === tool.toLowerCase()) ===
          index,
      ),
    ),
  work: optionalText(2000, "한 일"),
  problem: optionalText(2000, "문제"),
  solution: optionalText(2000, "해결 과정"),
  result: optionalText(2000, "성과"),
  // 빈 입력칸은 버리고, 같은 링크는 한 번만 → 그다음에 형식·개수 검사
  evidenceUrls: z
    .array(z.string().trim())
    .transform((urls) => [...new Set(urls.filter((url) => url !== ""))])
    .pipe(
      z
        .array(
          z
            .string()
            .max(500, "링크가 너무 길어요.")
            .refine(
              isHttpUrl,
              "http:// 또는 https://로 시작하는 주소를 입력해 주세요.",
            ),
        )
        .max(
          EVIDENCE_URLS_MAX,
          `링크는 ${EVIDENCE_URLS_MAX}개까지 넣을 수 있어요.`,
        ),
    ),
});

export type ExperienceInput = z.infer<typeof experienceSchema>;
export type ExperienceField = keyof z.input<typeof experienceSchema>;

/** 폼에 다시 채울 값 (검증 전, 사용자가 입력한 그대로) */
export type ExperienceFormValues = {
  title: string;
  jobCategory: string;
  role: string;
  tools: string[];
  work: string;
  problem: string;
  solution: string;
  result: string;
  evidenceUrls: string[];
};

export type ExperienceFormState = {
  fieldErrors?: Partial<Record<ExperienceField, string[]>>;
  formError?: string;
  values?: ExperienceFormValues;
};
