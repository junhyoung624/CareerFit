import { z } from "zod";
import { JOB_CATEGORIES } from "@/types/job-category";

/**
 * 인증·온보딩 폼 검증 스키마.
 * 서버(Server Action)에서 FormData를 검증할 때 씁니다. 브라우저 검증은 우회될 수 있어서 서버 검증이 기준입니다.
 */

const email = z
  .string()
  .trim()
  .min(1, "이메일을 입력해 주세요.")
  .pipe(z.email("이메일 형식이 올바르지 않습니다."));

const name = z
  .string()
  .trim()
  .min(1, "이름을 입력해 주세요.")
  .max(50, "이름은 50자 이하로 입력해 주세요.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "비밀번호를 입력해 주세요."),
});

export const signupSchema = z
  .object({
    name,
    email,
    // Supabase(bcrypt)는 72바이트까지만 비밀번호로 사용합니다.
    password: z
      .string()
      .min(8, "비밀번호는 8자 이상이어야 합니다.")
      .max(72, "비밀번호는 72자 이하여야 합니다."),
    passwordConfirm: z.string().min(1, "비밀번호를 한 번 더 입력해 주세요."),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "비밀번호가 일치하지 않습니다.",
  });

export const onboardingSchema = z.object({
  // 이름이 이미 있는 사용자(이메일 가입·구글)는 화면에 칸이 없어 보내지 않습니다.
  name: name.optional(),
  jobCategory: z.enum(JOB_CATEGORIES, "직군을 선택해 주세요."),
});

/** Server Action이 폼에 돌려주는 상태. 필드별 에러 + 폼 전체 에러 + 다시 채울 값. */
export type FormState<Field extends string> = {
  fieldErrors?: Partial<Record<Field, string[]>>;
  formError?: string;
  values?: Partial<Record<Field, string>>;
};

export type LoginField = keyof z.infer<typeof loginSchema>;
export type SignupField = keyof z.infer<typeof signupSchema>;
export type OnboardingField = keyof z.infer<typeof onboardingSchema>;
