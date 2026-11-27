"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { needsOnboarding } from "@/lib/auth/onboarding";
import { safeNextPath } from "@/lib/auth/redirect";
import {
  loginSchema,
  signupSchema,
  type FormState,
  type LoginField,
  type SignupField,
} from "@/lib/auth/schemas";

/**
 * Server Action: 브라우저의 <form>이 제출되면 서버에서 실행되는 함수입니다.
 * Express에서 POST /api/login 라우트를 만들던 일을 함수 하나로 대신합니다.
 */

export type LoginState = FormState<LoginField>;
export type SignupState = FormState<SignupField>;

/** 로그인 성공 후 이동할 곳: 직군을 아직 안 골랐으면 /onboarding, 아니면 next 또는 /experiences */
async function postLoginPath(next: string | null) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/login";

  const { data: profile } = await supabase
    .from("profiles")
    .select("job_category, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (needsOnboarding(profile)) return "/onboarding";
  return next ?? "/experiences";
}

/** 구글 로그인·이메일 인증 링크가 돌아올 우리 사이트 주소 */
async function siteUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const h = await headers();
  return h.get("origin") ?? `https://${h.get("host")}`;
}

export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const values = { email: String(formData.get("email") ?? "") };

  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // "이메일이 없음"과 "비밀번호 틀림"을 구분하지 않습니다 (가입 여부 노출 방지).
    return {
      formError: "이메일 또는 비밀번호가 올바르지 않습니다.",
      values,
    };
  }

  // redirect()는 내부적으로 예외를 던져 이동시키므로 try/catch 밖에서 호출합니다.
  redirect(await postLoginPath(safeNextPath(formData.get("next"))));
}

export async function signup(
  _prev: SignupState,
  formData: FormData,
): Promise<SignupState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    passwordConfirm: formData.get("passwordConfirm"),
  });
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };

  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/callback`,
      // 가입 트리거(handle_new_user)가 이 값을 profiles.display_name에 저장합니다.
      data: { name: parsed.data.name },
    },
  });

  if (error) {
    if (error.code === "user_already_exists") {
      return {
        fieldErrors: { email: ["이미 가입된 이메일입니다. 로그인해 주세요."] },
        values,
      };
    }
    if (error.code === "weak_password") {
      return {
        fieldErrors: { password: ["더 안전한 비밀번호를 사용해 주세요."] },
        values,
      };
    }
    return {
      formError: "회원가입에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  // 이메일 인증이 꺼져 있으면 가입과 동시에 로그인됩니다.
  // 가입 → 로그인 화면 흐름을 위해 일부러 로그아웃시킵니다.
  if (data.session) {
    await supabase.auth.signOut();
    redirect("/login?signedUp=1");
  }

  // 이메일 인증이 켜져 있으면 세션이 없습니다 → 메일 확인 안내
  redirect("/login?checkEmail=1");
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const callback = new URL(`${await siteUrl()}/auth/callback`);
  if (next) callback.searchParams.set("next", next);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString() },
  });

  if (error || !data.url) redirect("/login?error=oauth");

  // 구글 로그인 화면으로 이동 → 끝나면 /auth/callback으로 돌아옵니다.
  redirect(data.url);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
