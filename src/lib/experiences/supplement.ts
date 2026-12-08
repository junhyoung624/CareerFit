import { z } from "zod";

/**
 * 매칭 결과에서 경험 보충하기 (W3-4).
 *
 * "확인 필요"·"정보 부족"은 대개 경험 글에 적혀 있지 않아서 생깁니다.
 * 사용자가 그 자리에서 쓴 문장을 고른 경험의 "한 일"(work) 끝에 덧붙입니다.
 * 매칭은 저장된 경험 기준이라, 다시 매칭하면 이 내용이 근거로 쓰이고 다른 공고 매칭에도 쓰입니다.
 * 원래 내용은 지우지 않습니다.
 */

/** 한 번에 보충할 수 있는 글자 수 */
export const SUPPLEMENT_MAX_LENGTH = 500;
/** 경험 "한 일" 칸 최대 길이 (experienceSchema의 work와 같게) */
export const WORK_MAX_LENGTH = 2000;

export const supplementSchema = z.object({
  experienceId: z.uuid("보충할 경험을 골라 주세요."),
  text: z
    .string()
    .trim()
    .min(1, "보충할 내용을 입력해 주세요.")
    .max(
      SUPPLEMENT_MAX_LENGTH,
      `${SUPPLEMENT_MAX_LENGTH}자 이하로 입력해 주세요.`,
    ),
});

export type SupplementInput = z.infer<typeof supplementSchema>;

/**
 * 기존 "한 일" + 보충 내용. 기존 내용이 있으면 줄을 바꿔 덧붙입니다.
 * 합친 길이가 칸 제한을 넘으면 null (원래 내용을 잘라내지 않기 위해 저장하지 않음).
 */
export function appendToWork(work: string | null, text: string) {
  const before = work?.trim() ?? "";
  const added = text.trim();
  const next = before ? `${before}\n${added}` : added;
  return next.length > WORK_MAX_LENGTH ? null : next;
}
