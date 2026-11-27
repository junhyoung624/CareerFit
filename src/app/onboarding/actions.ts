"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import {
  onboardingSchema,
  type FormState,
  type OnboardingField,
} from "@/lib/auth/schemas";

export type OnboardingState = FormState<OnboardingField>;

export async function saveOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  // Server Action은 누구나 직접 호출할 수 있는 공개 엔드포인트라, 여기서도 로그인을 확인합니다.
  const user = await requireUser();

  const rawName = formData.get("name");
  const values = {
    name: typeof rawName === "string" ? rawName : undefined,
    jobCategory: String(formData.get("jobCategory") ?? ""),
  };
  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  // 이름은 저장된 게 없을 때만 필수입니다. (화면의 이름 칸은 숨길 수 있어도 서버 규칙은 여기서 지킵니다)
  const profile = await getMyProfile();
  if (!profile?.display_name && !parsed.data.name) {
    return { fieldErrors: { name: ["이름을 입력해 주세요."] }, values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      job_category: parsed.data.jobCategory,
      // 이름 칸이 있었고 값을 보냈을 때만 이름도 저장합니다
      ...(parsed.data.name ? { display_name: parsed.data.name } : {}),
    })
    .eq("id", user.id)
    .select("id");

  // update는 대상 행이 없어도 에러가 아닙니다. (예: profiles 행만 지워진 계정)
  // 실제로 저장된 행이 없으면 실패로 처리해 같은 화면으로 조용히 되돌아가는 것을 막습니다.
  if (error || data.length === 0) {
    return {
      formError: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  redirect("/experiences");
}
