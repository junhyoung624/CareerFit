import "server-only";
import { extractText, getDocumentProxy } from "unpdf";

/**
 * PDF 안에 "글자 데이터"로 들어 있는 텍스트를 꺼냅니다. (AI 사용 안 함)
 * 스캔·이미지 PDF는 글자 데이터가 없어서 거의 빈 문자열이 나옵니다.
 */

/** 텍스트가 너무 길면 자릅니다. (이력서는 보통 1~2만 자 이내) */
const MAX_TEXT_LENGTH = 50_000;

export class PdfExtractError extends Error {}

/** 파일 앞부분이 "%PDF-"인지 확인 (확장자만 바꾼 다른 파일 거르기) */
export function looksLikePdf(bytes: Uint8Array) {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  // PDF 규격상 앞에 잡음이 조금 붙을 수 있어 처음 1KB 안에서 찾습니다.
  const head = bytes.subarray(0, 1024);
  for (let i = 0; i <= head.length - signature.length; i++) {
    if (signature.every((byte, j) => head[i + j] === byte)) return true;
  }
  return false;
}

export async function extractPdfText(bytes: Uint8Array) {
  if (!looksLikePdf(bytes)) {
    throw new PdfExtractError("PDF 파일이 아니에요.");
  }

  let pages: string[];
  let totalPages: number;
  try {
    const pdf = await getDocumentProxy(bytes);
    ({ text: pages, totalPages } = await extractText(pdf, {
      mergePages: false,
    }));
  } catch {
    // 손상된 파일, 비밀번호가 걸린 파일 등
    throw new PdfExtractError(
      "PDF를 읽지 못했어요. 파일이 손상됐거나 비밀번호가 걸려 있는지 확인해 주세요.",
    );
  }

  const text = normalizeText(pages.join("\n\n")).slice(0, MAX_TEXT_LENGTH);
  // pages: 쪽별 텍스트 (공고 PDF에서 쪽마다 반복되는 머리말·사이드바를 찾을 때 사용)
  return { text, totalPages, pages: pages.map(normalizeText) };
}

/** 줄 끝 공백 정리, 빈 줄은 최대 1줄. DB(text)에 넣을 수 없는 NULL 문자 제거 */
function normalizeText(raw: string) {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
