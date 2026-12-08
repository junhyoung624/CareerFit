/**
 * 경험 목록(/experiences)에서 카드 하나를 가리키는 앵커 id.
 * 매칭 결과의 근거 링크가 /experiences#experience-{id}로 이동합니다 (W3-4).
 */
export function experienceAnchor(id: string) {
  return `experience-${id}`;
}
