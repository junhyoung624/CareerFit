"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import {
  experienceSchema,
  type ExperienceFormState,
  type ExperienceFormValues,
  type ExperienceInput,
} from "@/lib/experiences/schema";

/**
 * 경험 등록 · 수정 · 삭제 Server Action.
 * user_id는 보내지 않습니다: DB 기본값(auth.uid())이 채우고, RLS가 본인 행만 허용합니다.
 */

function readForm(formData: FormData): ExperienceFormValues {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    title: text("title"),
    jobCategory: text("jobCategory"),
    role: text("role"),
    // 태그는 같은 name의 hidden input 여러 개로 옵니다 → getAll
    tools: formData
      .getAll("tools")
      .filter((value): value is string => typeof value === "string"),
    problem: text("problem"),
    solution: text("solution"),
    result: text("result"),
    evidenceUrl: text("evidenceUrl"),
  };
}

/** 폼 필드 이름(camelCase) → DB 컬럼 이름(snake_case) */
function toRow(input: ExperienceInput) {
  return {
    title: input.title,
    job_category: input.jobCategory,
    role: input.role,
    tools: input.tools,
    problem: input.problem,
    solution: input.solution,
    result: input.result,
    evidence_url: input.evidenceUrl,
  };
}

function validate(formData: FormData) {
  const values = readForm(formData);
  const parsed = experienceSchema.safeParse(values);
  return { values, parsed };
}

export async function createExperience(
  _prev: ExperienceFormState,
  formData: FormData,
): Promise<ExperienceFormState> {
  await requireUser();
  const { values, parsed } = validate(formData);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("experiences")
    .insert(toRow(parsed.data));

  if (error) {
    return {
      formError: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  // 목록 페이지가 새 데이터를 다시 읽도록 캐시를 무효화합니다.
  revalidatePath("/experiences");
  redirect("/experiences");
}

/** 수정: id는 .bind(null, id)로 미리 묶어서 폼에 전달합니다. */
export async function updateExperience(
  id: string,
  _prev: ExperienceFormState,
  formData: FormData,
): Promise<ExperienceFormState> {
  await requireUser();
  const { values, parsed } = validate(formData);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }
  if (!z.uuid().safeParse(id).success) {
    return { formError: "잘못된 요청입니다.", values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("experiences")
    .update(toRow(parsed.data))
    .eq("id", id)
    .select("id");

  // RLS 때문에 남의 경험이면 0행이 수정됩니다 (에러가 아님) → 행 수까지 확인
  if (error || data.length === 0) {
    return {
      formError: "저장하지 못했습니다. 이미 삭제된 경험일 수 있어요.",
      values,
    };
  }

  revalidatePath("/experiences");
  redirect("/experiences");
}

export async function deleteExperience(
  id: string,
): Promise<{ error?: string }> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: "잘못된 요청입니다." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("experiences")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || data.length === 0) {
    return { error: "삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath("/experiences");
  redirect("/experiences");
}
