/**
 * 공고 제목 정리 (URL·PDF 공통).
 * 채용 사이트의 페이지 제목은 보통 "[(주)회사명] 공고 제목 - 사이트명" 모양이라,
 * 사이트명 꼬리를 떼고 회사명을 분리해 폼에 채웁니다.
 */

/** 꼬리로 붙는 채용 사이트 이름. "백엔드 개발자 - Python"처럼 제목 일부를 지우지 않도록 아는 이름만 뗌 */
const SITE_NAMES = [
  "사람인",
  "잡코리아",
  "원티드",
  "점핏",
  "인크루트",
  "캐치",
  "로켓펀치",
  "리멤버",
  "잡플래닛",
  "프로그래머스",
  "링크드인",
  "saramin",
  "jobkorea",
  "wanted",
  "jumpit",
  "incruit",
  "catch",
  "rocketpunch",
  "linkedin",
];

const SITE_SUFFIX = new RegExp(
  `\\s*[-|–:]\\s*(${SITE_NAMES.join("|")})(\\s*(채용|채용정보|공고))?\\s*$`,
  "i",
);

/** 회사로 볼 수 있는 표기: "[신입]", "[경력]" 같은 말머리는 회사로 보지 않음 */
const COMPANY_MARK =
  /(\(주\)|㈜|주식회사|\(유\)|유한회사|\(재\)|재단법인|\(사\)|사단법인)/;

export function normalizeJobTitle(raw: string) {
  const withoutSite = raw.replace(SITE_SUFFIX, "").trim();
  const match = withoutSite.match(/^\[([^\]]{1,40})\]\s*(.+)$/);
  if (match && COMPANY_MARK.test(match[1])) {
    return { company: match[1].trim(), title: match[2].trim() };
  }
  return { company: "", title: withoutSite };
}
