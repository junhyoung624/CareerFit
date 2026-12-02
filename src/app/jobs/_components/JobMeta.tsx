/** 목록 카드와 상세 화면이 함께 쓰는 작은 표시 요소 */

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "Asia/Seoul", // 서버(Vercel, UTC)에서 그려도 한국 날짜로
});

export function formatJobDate(iso: string) {
  return dateFormat.format(new Date(iso));
}

/** 가져온 방식 태그 (URL / PDF / 직접 입력 / 예시 공고) */
export function JobSourceTag({ label }: { label: string }) {
  return (
    <span className="inline-flex rounded-tag bg-wash px-2 py-0.5 text-sm text-fg-muted">
      <span className="sr-only">가져온 방식: </span>
      {label}
    </span>
  );
}
