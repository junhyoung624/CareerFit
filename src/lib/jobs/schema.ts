import { z } from "zod";

/**
 * 공고 가져오기(W2-2) 입력 검증과 화면 상태 타입.
 * 서버(Server Action)와 클라이언트(폼)가 함께 쓰므로 server-only가 아닙니다.
 */

/** 저장할 수 있는 최소 본문 길이: 이보다 짧으면 분석할 내용이 거의 없음 */
export const JOB_TEXT_MIN = 50;
/** 저장 최대 본문 길이: LLM 입력 토큰과 DB 크기를 고려 */
export const JOB_TEXT_MAX = 30000;

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const httpUrl = z
  .string()
  .trim()
  .max(2000, "주소가 너무 길어요.")
  .refine(
    isHttpUrl,
    "http:// 또는 https://로 시작하는 공고 주소를 입력해 주세요.",
  );

/** 1단계: "가져오기"에 입력한 URL */
export const jobUrlSchema = z.object({
  url: httpUrl,
});

/** 공고 PDF: 브라우저가 Storage로 직접 올리고(Vercel 4.5MB 요청 제한), 서버는 글자 추출 후 바로 삭제 */
export const JOB_PDF_BUCKET = "job-pdfs";
export const JOB_PDF_MAX_BYTES = 10 * 1024 * 1024; // 10MB (버킷 file_size_limit과 같게)
export const JOB_PDF_MAX_MB = JOB_PDF_MAX_BYTES / 1024 / 1024;

/** 브라우저에서 고른 파일 검증. 문제가 있으면 안내 문구, 없으면 null. */
export function checkJobPdfFile(file: {
  name: string;
  type: string;
  size: number;
}) {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "PDF 파일만 올릴 수 있어요.";
  if (file.size === 0) return "빈 파일이에요. 다른 파일을 골라 주세요.";
  if (file.size > JOB_PDF_MAX_BYTES) {
    return `${JOB_PDF_MAX_MB}MB 이하의 파일만 올릴 수 있어요.`;
  }
  return null;
}

/** Storage 경로: {user_id}/{uuid}.pdf → Storage RLS가 첫 폴더로 본인 여부를 확인합니다. */
export function buildJobPdfPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.pdf`;
}

/** 서버로 넘어오는 값 검증 (경로는 반드시 본인 폴더의 uuid.pdf여야 함) */
export function jobPdfInputSchema(userId: string) {
  return z.object({
    path: z
      .string()
      .refine(
        (path) =>
          path.startsWith(`${userId}/`) &&
          path.endsWith(".pdf") &&
          z.uuid().safeParse(path.slice(userId.length + 1, -4)).success,
        "잘못된 파일 경로입니다.",
      ),
    fileName: z.string().max(500).default(""),
  });
}

/** 2단계: 사용자가 확인·수정한 뒤 저장하는 공고 */
export const jobPostingSchema = z.object({
  // url: 서버가 URL에서 추출 / pdf: PDF에서 추출 / paste: 사용자가 붙여넣음
  // (sample은 W2-4, image는 W3-1 이후에 서버가 직접 넣음)
  source: z.enum(["url", "pdf", "paste"], "잘못된 요청입니다."),
  url: z
    .union([z.literal(""), httpUrl])
    .transform((value) => (value === "" ? null : value)),
  title: z
    .string()
    .trim()
    .min(1, "공고 제목을 입력해 주세요.")
    .max(200, "공고 제목은 200자 이하로 입력해 주세요."),
  company: z
    .string()
    .trim()
    .max(100, "회사명은 100자 이하로 입력해 주세요.")
    .transform((value) => (value === "" ? null : value)),
  rawText: z
    .string()
    .trim()
    .min(
      JOB_TEXT_MIN,
      `공고 본문을 ${JOB_TEXT_MIN}자 이상 입력해 주세요. 주요 업무·자격 요건이 들어가야 분석할 수 있어요.`,
    )
    .max(
      JOB_TEXT_MAX,
      `공고 본문은 ${JOB_TEXT_MAX.toLocaleString()}자 이하로 줄여 주세요.`,
    ),
});

export type JobPostingInput = z.infer<typeof jobPostingSchema>;
export type JobPostingField = keyof z.input<typeof jobPostingSchema>;

/**
 * 수정(W2-3): 제목·회사·주소·본문만 고칠 수 있음.
 * source(어디서 가져왔는지)는 본문을 고쳐도 바뀌지 않으므로 빼고 검증합니다.
 * → sample·image 공고도 같은 스키마로 수정 가능
 */
export const jobPostingEditSchema = jobPostingSchema.omit({ source: true });
export type JobPostingEditField = keyof z.input<typeof jobPostingEditSchema>;

/** job_postings.source 값 (DB check 제약과 같게: 마이그레이션 0005) */
export const JOB_SOURCES = ["url", "pdf", "paste", "image", "sample"] as const;
export type JobSource = (typeof JOB_SOURCES)[number];

/** 목록·상세에 보여줄 "가져온 방식" 이름 */
export const JOB_SOURCE_LABELS: Record<JobSource, string> = {
  url: "URL",
  pdf: "PDF",
  paste: "직접 입력",
  image: "이미지",
  sample: "예시 공고",
};

/** DB에서 온 문자열(타입상 string)을 라벨로. 모르는 값이면 그대로 보여줌 */
export function jobSourceLabel(source: string) {
  const known = JOB_SOURCES.find((s) => s === source);
  return known ? JOB_SOURCE_LABELS[known] : source;
}

/** 폼에 채울 값 (검증 전, 사용자가 보는 그대로) */
export type JobPostingFormValues = {
  source: JobPostingInput["source"];
  url: string;
  title: string;
  company: string;
  rawText: string;
};

export type JobImportMethod = "url" | "pdf" | "paste";

/** 가져오기 결과 안내 카드: "무엇이 됐는지 + 왜 + 다음에 할 일" */
export type JobImportNotice = {
  tone: "success" | "warning" | "info";
  /** 한 줄 요약 (예: "공고 내용을 가져왔어요") */
  title: string;
  /** 출처·글자 수 또는 실패 이유 */
  description?: string;
  /** 확인할 점 (글머리표) */
  points?: string[];
  /** 해결 방법 (번호 단계) */
  steps?: string[];
  /** 시간 초과·연결 오류처럼 같은 주소로 다시 하면 될 수도 있는 실패 */
  retryable?: boolean;
  /** 다음에 써 볼 가져오기 방법 → 화면이 그 탭을 열어 둠 */
  suggest?: JobImportMethod;
};

/** 확인·수정 단계로 넘길 초안 */
export type JobDraft = {
  notice: JobImportNotice;
  values: JobPostingFormValues;
};

/**
 * URL·PDF 가져오기 결과.
 * error: 입력 자체가 잘못됨(주소 형식, PDF 아님 등) → 지금 단계에 머물며 에러 표시
 * draft: 추출 성공·실패 모두 확인 단계로 넘어감
 */
export type JobImportResult =
  { ok: true; draft: JobDraft } | { ok: false; error: string };

/** 저장 결과 (성공하면 서버가 /jobs/[id]로 redirect하므로 실패했을 때만 값이 돌아옴) */
export type JobPostingFormState = {
  fieldErrors?: Partial<Record<JobPostingField, string[]>>;
  formError?: string;
  values?: JobPostingFormValues;
};

/** 입력칸(제목·회사·주소·본문)에 채울 값: 가져오기 확인 폼과 수정 폼이 함께 씀 */
export type JobPostingFieldValues = Omit<JobPostingFormValues, "source">;

/** 수정 결과 */
export type JobPostingEditState = {
  fieldErrors?: Partial<Record<JobPostingEditField, string[]>>;
  formError?: string;
  values?: JobPostingFieldValues;
};
