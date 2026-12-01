import "server-only";
import { parse, type HTMLElement } from "node-html-parser";
import { z } from "zod";
import { JOB_TEXT_MAX } from "./schema";
import { normalizeJobTitle } from "./title";

/**
 * 공고 페이지 HTML에서 제목 · 회사 · 본문 텍스트를 뽑습니다.
 *
 * 1순위: JSON-LD JobPosting
 *   많은 채용 사이트가 구글 검색 노출을 위해 <script type="application/ld+json">에
 *   공고 정보를 구조화해서 넣어 둡니다. 있으면 가장 정확합니다.
 * 2순위: 메타 태그(og:title, <title>) + 페이지 본문 텍스트
 *   메뉴·푸터·스크립트를 지우고 남은 글자를 사용합니다.
 */

/** 이보다 짧으면 "본문을 못 찾음"으로 보고 붙여넣기를 안내 */
export const EXTRACT_MIN_TEXT = 300;

/**
 * 공고 본문의 세 덩어리(하는 일 / 자격 요건 / 우대 사항)의 "섹션 제목" 모양.
 * 줄 전체가 제목과 일치해야 인정합니다. (단어 포함만 보면 메뉴 "우대사항별"이나
 * 다른 공고 제목 "...CRA 담당자"까지 걸려서, 2026-12-01 실제 사이트 테스트에서 오판이 났음)
 * 2개 그룹 이상의 제목이 보여야 "공고 본문"으로 봅니다.
 * 잡코리아·인크루트·캐치처럼 요약표(경력·급여·근무지)만 잡히는 경우는 "지원자격" 하나뿐이라 걸러집니다.
 * 애매하면 붙여넣기로 안내하는 쪽(안전한 쪽)으로 판단합니다.
 */
const JOB_SECTION_HEADINGS: RegExp[] = [
  /^((주요|담당|수행)?업무(내용|소개)?|하는일|responsibilities|keyresponsibilities|whatyoulldo|whatyouwilldo)$/,
  /^((지원|필수)?자격(요건|사항)?|(필수)?요건|requirements|qualifications|minimumqualifications|basicqualifications)$/,
  /^(우대(사항|조건|요건)?|preferred|preferredqualifications|nicetohave|bonuspoints?)$/,
];

/** "[주요 업무]", "1. 자격요건 :", "■ What you'll do" → "주요업무", "자격요건", "whatyoulldo" */
function normalizeHeading(line: string) {
  return line
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, "")
    .replace(/^\d+/, "");
}

export function looksLikeJobPosting(text: string) {
  if (text.length < EXTRACT_MIN_TEXT) return false;
  const headings = text
    .split("\n")
    .filter((line) => line.length <= 40)
    .map(normalizeHeading)
    .filter(Boolean);
  const found = JOB_SECTION_HEADINGS.filter((pattern) =>
    headings.some((heading) => pattern.test(heading)),
  );
  return found.length >= 2;
}

export type ExtractedJob = {
  title: string;
  company: string;
  text: string;
  method: "json-ld" | "html";
};

/** JSON-LD는 외부 데이터라 모양을 믿지 않고 zod로 확인합니다. 필요한 필드만 느슨하게 검사. */
const jobPostingLdSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  hiringOrganization: z
    .union([z.string(), z.object({ name: z.string().optional() })])
    .optional(),
});

function isJobPostingType(value: unknown) {
  const types = Array.isArray(value) ? value : [value];
  return types.some((type) => type === "JobPosting");
}

/** JSON-LD 안에서 @type이 JobPosting인 객체를 찾습니다. (배열, @graph 안에 들어 있는 경우 포함) */
function findJobPosting(node: unknown, depth = 0): unknown {
  if (depth > 5 || node === null || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPosting(item, depth + 1);
      if (found) return found;
    }
    return undefined;
  }
  const record = node as Record<string, unknown>;
  if (isJobPostingType(record["@type"])) return record;
  return findJobPosting(record["@graph"], depth + 1);
}

function fromJsonLd(root: HTMLElement) {
  for (const script of root.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    let json: unknown;
    try {
      json = JSON.parse(script.rawText);
    } catch {
      continue; // 깨진 JSON-LD는 건너뜀
    }
    const parsed = jobPostingLdSchema.safeParse(findJobPosting(json));
    if (!parsed.success) continue;

    const { title, description, hiringOrganization } = parsed.data;
    return {
      title: cleanLine(title ?? ""),
      company: cleanLine(
        typeof hiringOrganization === "string"
          ? hiringOrganization
          : (hiringOrganization?.name ?? ""),
      ),
      // description은 보통 HTML 문자열이라 한 번 더 파싱해서 글자만 남김
      text: description ? htmlToText(parse(description)) : "",
    };
  }
  return null;
}

const NOISE_SELECTORS =
  "script, style, noscript, template, svg, iframe, nav, header, footer, aside, form, button, select";

function htmlToText(element: HTMLElement) {
  element.querySelectorAll(NOISE_SELECTORS).forEach((el) => el.remove());
  return cleanText(element.structuredText);
}

function cleanLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** 줄마다 공백 정리, 빈 줄은 최대 1줄만 */
function cleanText(value: string) {
  return (
    value
      .split("\n")
      .map(cleanLine)
      // 글자로 이스케이프되어 들어간 HTML 조각(<div class=...>) 줄은 버림
      .filter((line) => !/^<\/?[a-z][^>]*>?/i.test(line))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function meta(root: HTMLElement, selector: string) {
  return cleanLine(root.querySelector(selector)?.getAttribute("content") ?? "");
}

/** 본문 후보: <main>, <article>, role=main 중 글자가 가장 많은 것. 없으면 <body> 전체 */
function mainText(root: HTMLElement) {
  const candidates = root
    .querySelectorAll('main, article, [role="main"]')
    .map(htmlToText)
    .sort((a, b) => b.length - a.length);
  if (candidates[0] && candidates[0].length >= EXTRACT_MIN_TEXT) {
    return candidates[0];
  }
  const body = root.querySelector("body") ?? root;
  return htmlToText(body);
}

export function extractJob(html: string): ExtractedJob {
  const root = parse(html);
  const ld = fromJsonLd(root);

  // "[(주)회사] 제목 - 사람인" → 제목 / 회사 분리
  const normalized = normalizeJobTitle(
    ld?.title ||
      meta(root, 'meta[property="og:title"]') ||
      cleanLine(root.querySelector("title")?.text ?? ""),
  );
  const title = normalized.title;

  // og:site_name은 보통 채용 사이트 이름(회사가 아님)이라 쓰지 않음: JSON-LD → 제목의 [회사] 순서
  const company = ld?.company || normalized.company;

  let text: string;
  let method: ExtractedJob["method"];
  if (ld && ld.text.length >= EXTRACT_MIN_TEXT) {
    text = ld.text;
    method = "json-ld";
  } else {
    // mainText는 요소를 지우므로 JSON-LD 확인이 끝난 뒤에 호출
    text = mainText(root);
    method = "html";
  }

  return {
    title: title.slice(0, 200),
    company: company.slice(0, 100),
    text: text.slice(0, JOB_TEXT_MAX),
    method,
  };
}
