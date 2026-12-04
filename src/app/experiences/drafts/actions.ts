"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import {
  findSavedExperience,
  parseStoredDrafts,
  type StoredDraft,
} from "@/lib/experiences/drafts";
import { readExperienceForm, toExperienceRow } from "@/lib/experiences/form";
import {
  experienceSchema,
  type ExperienceFormState,
} from "@/lib/experiences/schema";
import { countTextChars, MIN_TEXT_CHARS } from "@/lib/resumes/schema";
import { LlmError } from "@/lib/llm/client";
import { generateExperienceDrafts } from "@/lib/llm/experience-drafts";
import { createClient } from "@/lib/supabase/server";

/**
 * 경험 초안 만들기 · 저장 · 건너뛰기 (W3-1b).
 *
 * 초안은 resumes.drafts(jsonb)에 배열로 있고, 초안 하나는 배열의 순서(index)로 가리킵니다.
 * 초안을 다시 만들면 순서가 바뀌므로, 화면을 열었을 때의 drafts_created_at(version)을 함께 받아
 * 그 사이에 다시 만들어졌으면 거절합니다. (다른 탭에서 다시 만들기 → 엉뚱한 초안에 저장 방지)
 */

const DRAFTS_PATH = "/experiences/drafts";

/** 브라우저에서 온 index는 믿지 않고 정수인지 확인 */
const indexSchema = z.number().int().min(0);

async function loadMyResume() {
  const user = await requireUser(DRAFTS_PATH);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .select("id, extracted_text, drafts, drafts_created_at")
    .eq("user_id", user.id)
    .maybeSingle();
  return { supabase, resume: data, error };
}

// ─── 1) 초안 만들기 ─────────────────────────────────────────

function llmErrorMessage(error: unknown) {
  if (error instanceof LlmError) {
    switch (error.code) {
      case "timeout":
        return "AI 응답이 너무 오래 걸렸어요. 잠시 후 다시 시도해 주세요.";
      case "api":
        return "AI 서버가 잠시 혼잡해요. 잠시 후 다시 시도해 주세요.";
      case "invalid_output":
        return "AI 응답을 정리하지 못했어요. 다시 시도해 주세요.";
      case "config":
        return "AI 설정에 문제가 있어요. 관리자에게 알려 주세요.";
    }
  }
  return "초안을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export async function generateDrafts(): Promise<{ error?: string }> {
  const { supabase, resume, error } = await loadMyResume();
  if (error) return { error: "이력서를 불러오지 못했어요." };
  if (!resume) return { error: "먼저 이력서를 올려 주세요." };

  const text = resume.extracted_text ?? "";
  if (countTextChars(text) < MIN_TEXT_CHARS) {
    return {
      error:
        "이력서에서 읽은 글자가 너무 적어요. 글자를 선택할 수 있는 PDF로 다시 올려 주세요.",
    };
  }

  // 본인 이름은 AI에 보내기 전에 가림 (이메일·전화번호는 mask.ts가 패턴으로 가림)
  const profile = await getMyProfile();

  let drafts: StoredDraft[];
  try {
    const result = await generateExperienceDrafts({
      resumeText: text,
      maskNames: [profile?.display_name],
    });
    drafts = result.data.map((draft) => ({ ...draft, status: "pending" }));
  } catch (llmError) {
    console.error("[generateDrafts]", llmError);
    return { error: llmErrorMessage(llmError) };
  }

  const { data: updated, error: saveError } = await supabase
    .from("resumes")
    .update({ drafts, drafts_created_at: new Date().toISOString() })
    .eq("id", resume.id)
    .select("id");

  if (saveError || updated.length === 0) {
    return { error: "초안을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath(DRAFTS_PATH);
  return {};
}

// ─── 2) 초안 상태 바꾸기 (공통) ─────────────────────────────

/** 초안 하나의 상태를 바꿔 저장. version이 다르면(그 사이 다시 만듦) 거절 */
async function updateDraftStatus(
  index: number,
  version: string,
  status: StoredDraft["status"],
  /** 저장할 때만: 만들어진 경험 id. 그 외에는 비움 (건너뛰기·되돌리기) */
  experienceId?: string,
): Promise<{ error?: string }> {
  if (!indexSchema.safeParse(index).success) {
    return { error: "잘못된 요청입니다." };
  }
  const { supabase, resume, error } = await loadMyResume();
  if (error || !resume) return { error: "초안을 찾지 못했어요." };
  if (resume.drafts_created_at !== version) {
    return {
      error: "초안이 다시 만들어졌어요. 목록을 새로고침해 주세요.",
    };
  }

  const drafts = parseStoredDrafts(resume.drafts);
  if (!drafts[index]) return { error: "초안을 찾지 못했어요." };
  drafts[index] = { ...drafts[index], status, experienceId };

  const { data, error: saveError } = await supabase
    .from("resumes")
    .update({ drafts })
    .eq("id", resume.id)
    .select("id");
  if (saveError || data.length === 0) {
    return { error: "저장하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  return {};
}

// ─── 3) 건너뛰기 / 되돌리기 ─────────────────────────────────

export async function setDraftSkipped(
  index: number,
  version: string,
  skipped: boolean,
): Promise<{ error?: string }> {
  const result = await updateDraftStatus(
    index,
    version,
    skipped ? "skipped" : "pending",
  );
  if (!result.error) revalidatePath(DRAFTS_PATH);
  return result;
}

// ─── 4) 검토한 초안을 경험으로 저장 ─────────────────────────

/** index · version은 .bind(null, index, version)으로 미리 묶어서 폼에 전달 */
export async function saveDraftAsExperience(
  index: number,
  version: string,
  _prev: ExperienceFormState,
  formData: FormData,
): Promise<ExperienceFormState> {
  await requireUser(DRAFTS_PATH);

  // 저장되는 건 AI 초안이 아니라 사용자가 폼에서 확인·수정한 값 → 직접 등록과 같은 검증
  const values = readExperienceForm(formData);
  const parsed = experienceSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  // 저장 전에 초안이 아직 유효한지 확인 (다른 탭에서 다시 만들었거나 이미 저장한 경우)
  const { supabase, resume } = await loadMyResume();
  const draft = parseStoredDrafts(resume?.drafts)[index];
  if (!resume || resume.drafts_created_at !== version || !draft) {
    return {
      formError: "초안이 다시 만들어졌어요. 초안 목록에서 다시 열어 주세요.",
      values,
    };
  }
  // 이미 저장했고 그 경험이 아직 있으면 중복 저장 막기 (경험을 지웠으면 다시 저장 가능)
  const { data: experiences } = await supabase
    .from("experiences")
    .select("id, title");
  if (findSavedExperience(draft, experiences ?? [])) {
    return { formError: "이미 경험으로 저장한 초안이에요.", values };
  }

  const { data: created, error } = await supabase
    .from("experiences")
    .insert(toExperienceRow(parsed.data))
    .select("id")
    .single();
  if (error) {
    return {
      formError: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  // 경험 저장은 이미 성공 → 표시만 실패해도 사용자 데이터는 안전. (이 경우 초안이 "검토 전"으로 남음)
  const marked = await updateDraftStatus(index, version, "saved", created.id);
  if (marked.error) console.error("[saveDraftAsExperience] 표시 실패", marked);

  revalidatePath("/experiences");
  revalidatePath(DRAFTS_PATH);
  redirect(`${DRAFTS_PATH}?saved=${index}`);
}
