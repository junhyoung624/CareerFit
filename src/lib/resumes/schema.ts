import { z } from "zod";

/**
 * 이력서 업로드 규칙 (W2-1). 브라우저와 서버가 같은 규칙을 씁니다.
 * 브라우저 검증은 "빨리 알려주기"용이고, 진짜 검증은 서버 + Storage 버킷 설정이 합니다.
 */

export const RESUME_BUCKET = "resumes";
export const RESUME_MAX_BYTES = 5 * 1024 * 1024; // 5MB (버킷 file_size_limit과 같게)
export const RESUME_MAX_MB = RESUME_MAX_BYTES / 1024 / 1024;

/** 추출한 글자(공백 제외)가 이보다 적으면 스캔·이미지 PDF로 보고 안내합니다. */
export const MIN_TEXT_CHARS = 100;

/** 공백을 뺀 글자 수 (스캔 PDF 판단용) */
export function countTextChars(text: string | null) {
  return text ? text.replace(/\s/g, "").length : 0;
}

/** 브라우저에서 고른 파일 검증. 문제가 있으면 안내 문구, 없으면 null. */
export function checkResumeFile(file: {
  name: string;
  type: string;
  size: number;
}) {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "PDF 파일만 올릴 수 있어요.";
  if (file.size === 0) return "빈 파일이에요. 다른 파일을 골라 주세요.";
  if (file.size > RESUME_MAX_BYTES) {
    return `${RESUME_MAX_MB}MB 이하의 파일만 올릴 수 있어요.`;
  }
  return null;
}

/** Storage 경로: {user_id}/{uuid}.pdf → Storage RLS가 첫 폴더로 본인 여부를 확인합니다. */
export function buildResumePath(userId: string, fileId: string) {
  return `${userId}/${fileId}.pdf`;
}

/** 서버로 넘어오는 값 검증 (경로는 반드시 본인 폴더의 uuid.pdf여야 함) */
export function processResumeInputSchema(userId: string) {
  return z.object({
    path: z
      .string()
      .refine(
        (path) =>
          path.startsWith(`${userId}/`) &&
          z.uuid().safeParse(path.slice(userId.length + 1, -4)).success &&
          path.endsWith(".pdf"),
        "잘못된 파일 경로입니다.",
      ),
    // 표시용 이름: 폴더 구분자를 없애고 255자로 자릅니다.
    fileName: z
      .string()
      .transform((name) => name.replace(/[\\/]/g, "_").trim().slice(0, 255))
      .pipe(z.string().min(1, "파일 이름이 비어 있어요.")),
  });
}

export type ProcessResumeResult = { ok: true } | { ok: false; error: string };
