import "server-only";

/**
 * LLM에 보내기 직전에 개인정보를 가립니다 (plan-revisions #1).
 *
 * - DB에는 원본을 그대로 두고, 보낼 때만 가립니다.
 *   원본 PDF가 Storage에 있어 DB만 가려도 효과가 적고, 규칙을 고치면 다시 적용할 수 있기 때문.
 * - 잘 잡히는 것: 이메일, 국내 전화번호(휴대폰·지역번호·070·+82).
 * - 이름은 패턴으로 알 수 없어 "알려준 이름"(profiles.display_name)만 가립니다.
 *   이름 일부("길동")나 띄어 쓴 이름("홍 길 동"), 주소·생년월일은 잡지 못합니다.
 */

export const MASK = {
  email: "[이메일]",
  phone: "[전화번호]",
  name: "[이름]",
} as const;

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/**
 * 국내 전화번호.
 *   010-1234-5678 · 010 1234 5678 · 01012345678 · (010) 1234-5678
 *   02-123-4567 · 031-1234-5678 · 070-1234-5678 · +82 10-1234-5678
 * 앞자리가 0(또는 +82)으로 시작해야 해서 "2019-2023" 같은 연도·숫자는 건드리지 않습니다.
 */
const PHONE_PATTERN =
  /(?:\+82[-.\s]?|\(?(?<!\d)0)(?:1[016789]|2|[3-6][1-5]|70)[-.\s)]{0,2}\d{3,4}[-.\s]?\d{4}(?!\d)/g;

/** 정규식 특수문자(. * ( 등)를 글자 그대로 찾도록 바꿈 */
function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type MaskOptions = {
  /** 가릴 이름들 (보통 profiles.display_name). 1글자 이름은 다른 글자까지 지워져서 무시합니다. */
  names?: (string | null | undefined)[];
};

export function maskPersonalInfo(text: string, options: MaskOptions = {}) {
  let masked = text
    .replace(EMAIL_PATTERN, MASK.email)
    .replace(PHONE_PATTERN, MASK.phone);

  const names = (options.names ?? [])
    .map((name) => name?.trim() ?? "")
    .filter((name) => name.length >= 2)
    // 긴 이름부터: "홍길동"과 "길동"이 함께 있으면 "홍길동"을 먼저 가려야 "홍[이름]"이 안 생김
    .sort((a, b) => b.length - a.length);

  for (const name of names) {
    masked = masked.replace(new RegExp(escapeRegExp(name), "g"), MASK.name);
  }

  return masked;
}
