/**
 * 직군 코드. DB(profiles/experiences.job_category)의 check 제약과 같은 값이어야 합니다.
 * DB에는 영문 코드를 저장하고, 한글 이름은 화면에서만 사용합니다.
 */
export const JOB_CATEGORIES = [
  "dev",
  "design",
  "marketing",
  "planning",
  "sales_office",
] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number];

export const JOB_CATEGORY_LABELS: Record<JobCategory, string> = {
  dev: "개발",
  design: "디자인",
  marketing: "마케팅",
  planning: "기획",
  sales_office: "영업·사무",
};
