import "server-only";
import { JOB_TEXT_MAX } from "./schema";
import { normalizeJobTitle } from "./title";

/**
 * 공고 페이지를 브라우저에서 "인쇄 → PDF로 저장"한 파일의 텍스트를 정리합니다. (AI 사용 안 함)
 *
 * 인쇄 PDF의 특징
 * - 쪽마다 같은 줄이 반복됨: 브라우저 머리말(날짜 + 공고 제목), 꼬리말(URL + 쪽 번호),
 *   사이트의 고정 사이드바(예: 사람인 "이어보는 Ai매치 채용정보")
 *   → 전체 쪽의 절반 이상에 나오는 줄은 공고 내용이 아니라고 보고 지웁니다.
 * - 크롬은 PDF 파일 이름을 페이지 제목으로 정해 줌 → 공고 제목 후보로 사용
 */

export type CleanedJobPdf = {
  title: string;
  company: string;
  /** 꼬리말에서 찾은 원문 주소 (브라우저가 "…"로 줄인 주소는 쓰지 않음) */
  url: string;
  text: string;
  /** 정리 전 글자 수가 JOB_TEXT_MAX를 넘어 잘렸는지 */
  truncated: boolean;
};

/** 쪽 번호·날짜처럼 숫자만 다른 줄도 같은 줄로 세기 위해 숫자를 #으로 바꿈 */
const lineKey = (line: string) => line.replace(/\d+/g, "#");

/** 브라우저 인쇄 머리말: "26. 12. 1. 오후 6:46 [제목]" / "12/1/26, 6:46 PM [제목]" */
const HEADER_DATE =
  /^(\d{2,4}\.\s*\d{1,2}\.\s*\d{1,2}\.?\s*(오전|오후)?\s*\d{1,2}:\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}:\d{2}\s*(AM|PM)?)\s+/i;
/** 브라우저 인쇄 꼬리말: "https://... 3/24" */
const FOOTER_URL = /^(https?:\/\/\S+?)\s+\d+\/\d+$/;

function repeatedLineKeys(pages: string[]) {
  const counts = new Map<string, number>();
  for (const page of pages) {
    // 한 쪽 안에서 여러 번 나와도 1번으로 셈
    const keys = new Set(page.split("\n").filter(Boolean).map(lineKey));
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const threshold = Math.max(2, Math.ceil(pages.length / 2));
  return new Set(
    [...counts].filter(([, count]) => count >= threshold).map(([key]) => key),
  );
}

/** 비교용: 공백 제거 + 끝의 "(채용시 마감)" 같은 괄호 제거 */
const compact = (value: string) =>
  value.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, "");

/**
 * 한 PDF에 공고가 여러 개 들어간 경우 원래 공고만 남깁니다.
 * 사람인처럼 스크롤하면 추천 공고를 이어 붙이는 사이트는, 공고마다 같은 줄(예: "AI 서류 합격률")로
 * 새 쪽이 시작됩니다. → 제목이 처음 나오는 쪽의 첫 줄을 "공고 시작 줄"로 보고,
 *   그 뒤에 같은 줄로 시작하는 쪽이 나오면 거기서부터 잘라냅니다.
 * 이런 반복이 없으면 아무것도 자르지 않습니다.
 */
function keepFirstPosting(pages: string[], title: string) {
  const titleKey = compact(title).slice(0, 15);
  if (titleKey.length < 4) return { pages, trimmed: false };

  const start = pages.findIndex((page) => compact(page).includes(titleKey));
  if (start < 0) return { pages, trimmed: false };

  const firstLine = (page: string) => page.split("\n").find(Boolean) ?? "";
  const startLine = firstLine(pages[start]);
  if (!startLine) return { pages, trimmed: false };

  const next = pages.findIndex(
    (page, index) => index > start && firstLine(page) === startLine,
  );
  if (next < 0) return { pages, trimmed: false };
  return { pages: pages.slice(0, next), trimmed: true };
}

/** 인쇄 PDF에 찍힌 로그인 사용자 이름(예: "○○님의 서류 합격 가능성")을 가림 */
function maskNames(text: string, names: string[]) {
  return names
    .map((name) => name.trim())
    .filter((name) => name.length >= 2)
    .reduce((result, name) => result.split(name).join("[이름]"), text);
}

export function cleanJobPdf(
  rawPages: string[],
  fileName: string,
  options: { maskNames?: string[] } = {},
): CleanedJobPdf & { trimmedOtherPostings: boolean; maskedName: boolean } {
  const allLines = rawPages.flatMap((page) => page.split("\n"));

  // 제목: 인쇄 머리말 → 파일 이름 순서
  const header = allLines.find((line) => HEADER_DATE.test(line));
  const rawTitle = header
    ? header.replace(HEADER_DATE, "")
    : fileName.replace(/\.pdf$/i, "");
  const { company, title } = normalizeJobTitle(rawTitle.trim());

  // 원문 주소: 인쇄 꼬리말. 길어서 "…"로 줄어든 주소는 틀린 주소라 쓰지 않음
  const footerUrl = allLines
    .map((line) => line.match(FOOTER_URL)?.[1])
    .find((url): url is string => Boolean(url));
  const url = footerUrl && !/…|\.\.\.$/.test(footerUrl) ? footerUrl : "";

  // 1) 쪽마다 반복되는 줄·머리말·꼬리말 제거 (반복 판단은 자르기 전 전체 쪽 기준)
  const repeated =
    rawPages.length >= 2 ? repeatedLineKeys(rawPages) : new Set<string>();
  const cleanedPages = rawPages.map((page) =>
    page
      .split("\n")
      .filter(
        (line) =>
          !repeated.has(lineKey(line)) &&
          !HEADER_DATE.test(line) &&
          !FOOTER_URL.test(line),
      )
      .join("\n")
      .trim(),
  );

  // 2) 뒤에 이어 붙은 다른 공고 잘라내기
  const { pages, trimmed } = keepFirstPosting(cleanedPages, title);

  // 3) 로그인 사용자 이름 가리기
  const joined = pages
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const body = maskNames(joined, options.maskNames ?? []);

  return {
    title: title.slice(0, 200),
    company: company.slice(0, 100),
    url,
    text: body.slice(0, JOB_TEXT_MAX),
    truncated: body.length > JOB_TEXT_MAX,
    trimmedOtherPostings: trimmed,
    maskedName: body !== joined,
  };
}
