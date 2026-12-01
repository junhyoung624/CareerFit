import type { JobImportNotice } from "./schema";

/**
 * 공고 가져오기 결과 안내 문구 모음.
 * "무엇이 됐는지(title) → 왜(description) → 다음에 할 일(steps/points)" 순서로 씁니다.
 * 문구를 고칠 때는 이 파일만 보면 됩니다.
 */

/** PDF로 저장하는 방법 (실패 안내에서 공통으로 사용) */
export const PDF_STEPS = [
  "공고 페이지에서 Ctrl+P를 눌러요 (Mac은 ⌘+P)",
  "대상(프린터)을 “PDF로 저장”으로 바꾸고 저장해요",
  "저장한 파일을 아래 PDF 탭에 올려요",
];

const SITE_LABELS: Record<string, string> = {
  "wanted.co.kr": "원티드",
  "jumpit.saramin.co.kr": "점핏",
  "saramin.co.kr": "사람인",
  "jobkorea.co.kr": "잡코리아",
  "incruit.com": "인크루트",
  "catch.co.kr": "캐치",
  "rocketpunch.com": "로켓펀치",
  "rememberapp.co.kr": "리멤버",
  "linkedin.com": "링크드인",
};

/** "https://www.wanted.co.kr/wd/1" → "원티드" (모르는 사이트는 도메인) */
export function siteLabel(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const known = Object.keys(SITE_LABELS)
      .sort((a, b) => b.length - a.length) // jumpit.saramin.co.kr가 saramin.co.kr보다 먼저
      .find((domain) => host === domain || host.endsWith(`.${domain}`));
    return known ? SITE_LABELS[known] : host;
  } catch {
    return "";
  }
}

const chars = (text: string) => `본문 ${text.length.toLocaleString()}자`;

/** 받침에 따라 "사람인은" / "원티드는". 한글이 아니면 "은(는)" */
function withTopic(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}은(는)`;
  return `${word}${code % 28 === 0 ? "는" : "은"}`;
}

// ── URL ─────────────────────────────────────────────────────

export function urlSuccessNotice(
  url: string,
  text: string,
  method: "json-ld" | "html",
): JobImportNotice {
  return {
    tone: "success",
    title: "공고 내용을 가져왔어요",
    description: [siteLabel(url), chars(text)].filter(Boolean).join(" · "),
    points: [
      "제목과 회사명이 맞는지 확인하고 저장해 주세요.",
      method === "html" &&
        "메뉴·광고 같은 글이 섞여 있어도 그대로 저장해도 돼요. 분석할 때 공고 내용만 골라 읽어요.",
    ].filter((point): point is string => Boolean(point)),
  };
}

/** 페이지는 열렸지만 공고 본문이 없음 (JS로 그리는 페이지, 요약만 있는 페이지, 이미지 공고) */
export function urlNoBodyNotice(url: string): JobImportNotice {
  const site = siteLabel(url);
  return {
    tone: "warning",
    title: `${site ? withTopic(site) : "이 사이트는"} 주소만으로 공고 본문을 가져올 수 없어요`,
    description:
      "공고 본문을 화면을 연 뒤에 불러오거나 이미지로 보여주는 사이트예요. 공고 페이지를 PDF로 저장해서 올리면 가져올 수 있어요. (주소로 바로 되는 곳: 원티드, 점핏)",
    steps: PDF_STEPS,
    suggest: "pdf",
  };
}

/** 페이지를 열지 못함: 실패 원인별 안내 */
export function urlFetchFailedNotice(
  reason: string,
  status?: number,
): JobImportNotice {
  const pdf = { steps: PDF_STEPS, suggest: "pdf" as const };

  switch (reason) {
    case "timeout":
      return {
        tone: "warning",
        title: "공고 페이지가 응답하지 않아요",
        description:
          "사이트가 느리거나 잠깐 문제가 있을 수 있어요. 다시 시도해 보고, 계속 안 되면 PDF로 올려 주세요.",
        retryable: true,
        ...pdf,
      };
    case "network":
      return {
        tone: "warning",
        title: "공고 페이지에 연결하지 못했어요",
        description:
          "주소가 정확한지 확인하고 다시 시도해 주세요. 계속 안 되면 PDF로 올려 주세요.",
        retryable: true,
        ...pdf,
      };
    case "blocked_host":
      return {
        tone: "warning",
        title: "이 주소는 가져올 수 없어요",
        description:
          "보안상 내부망 주소나 특수한 포트의 주소는 열지 않아요. 공고 페이지를 PDF로 저장해서 올려 주세요.",
        ...pdf,
      };
    case "not_html":
      return {
        tone: "warning",
        title: "웹페이지가 아닌 주소예요",
        description:
          "PDF·이미지 파일 주소라면 파일을 내려받아 PDF 탭에 올려 주세요.",
        ...pdf,
      };
    case "too_large":
      return {
        tone: "warning",
        title: "페이지가 너무 커서 가져오지 못했어요",
        description: "공고 페이지를 PDF로 저장해서 올려 주세요.",
        ...pdf,
      };
  }

  // http_error: 응답 코드별
  if (status === 404 || status === 410) {
    return {
      tone: "warning",
      title: "공고를 찾을 수 없어요",
      description:
        "마감되어 내려갔거나 주소가 바뀐 공고일 수 있어요. 주소를 다시 확인하거나, 공고 페이지가 열린다면 PDF로 저장해서 올려 주세요.",
      ...pdf,
    };
  }
  if (status === 401 || status === 403) {
    return {
      tone: "warning",
      title: "이 사이트는 외부 접속을 막고 있어요",
      description:
        "로그인이 필요하거나 자동 접속을 허용하지 않는 사이트예요. 공고 페이지를 PDF로 저장해서 올려 주세요.",
      ...pdf,
    };
  }
  if (status === 429) {
    return {
      tone: "warning",
      title: "사이트가 잠시 요청을 막았어요",
      description:
        "짧은 시간에 요청이 많으면 사이트가 잠깐 막아요. 잠시 후 다시 시도하거나 PDF로 올려 주세요.",
      retryable: true,
      ...pdf,
    };
  }
  return {
    tone: "warning",
    title: "공고 페이지를 열지 못했어요",
    description: `사이트에서 오류가 났어요${status ? ` (HTTP ${status})` : ""}. 잠시 후 다시 시도하거나 PDF로 올려 주세요.`,
    retryable: status !== undefined && status >= 500,
    ...pdf,
  };
}

// ── PDF ─────────────────────────────────────────────────────

export function pdfSuccessNotice(info: {
  text: string;
  totalPages: number;
  trimmedOtherPostings: boolean;
  maskedName: boolean;
  truncated: boolean;
  foundSections: boolean;
}): JobImportNotice {
  const points = [
    info.trimmedOtherPostings &&
      "뒤에 이어 붙은 다른 추천 공고는 자동으로 뺐어요.",
    info.maskedName && "PDF에 찍힌 내 이름은 [이름]으로 가렸어요.",
    !info.foundSections &&
      "‘주요 업무·자격 요건’ 같은 제목을 찾지 못했어요. 본문 일부가 이미지라 빠졌을 수 있으니 확인해 주세요.",
    info.truncated &&
      "내용이 길어 뒷부분이 잘렸어요. 중요한 내용이 빠졌는지 확인해 주세요.",
    "광고·지원자 통계가 남아 있어도 그대로 저장해도 돼요. 분석할 때 공고 내용만 골라 읽어요.",
  ].filter((point): point is string => Boolean(point));

  return {
    tone: info.foundSections ? "success" : "warning",
    title: "PDF에서 공고를 가져왔어요",
    description: `${info.totalPages}쪽 · ${chars(info.text)}`,
    points,
  };
}

export const PDF_NO_TEXT_NOTICE: JobImportNotice = {
  tone: "warning",
  title: "PDF에서 글자를 찾지 못했어요",
  description:
    "공고 본문이 이미지로 되어 있는 것 같아요. 이미지 공고 읽기는 준비 중이에요.",
  steps: [
    "공고를 보면서 주요 업무·자격 요건·우대 사항을 아래 ‘공고 본문’ 칸에 적어 주세요",
    "제목·회사명을 확인하고 저장해요",
  ],
  suggest: "paste",
};

// ── 직접 입력 ───────────────────────────────────────────────

export const PASTE_NOTICE: JobImportNotice = {
  tone: "info",
  title: "공고 본문을 붙여넣어 주세요",
  description: "복사가 막힌 공고라면 PDF 탭을 이용해 주세요.",
  steps: [
    "공고 페이지에서 본문을 드래그해 복사해요 (Ctrl+C)",
    "아래 ‘공고 본문’ 칸에 붙여넣어요 (Ctrl+V)",
  ],
};
