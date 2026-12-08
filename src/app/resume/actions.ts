"use server";

import { revalidatePath } from "next/cache";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import { planDraftExperiences } from "@/lib/experiences/ai-draft";
import type { CheckedDraft } from "@/lib/experiences/drafts";
import { llmErrorMessage } from "@/lib/llm/errors";
import { generateExperienceDrafts } from "@/lib/llm/experience-drafts";
import { extractPdfText, PdfExtractError } from "@/lib/pdf/extract";
import { createClient } from "@/lib/supabase/server";
import { JOB_CATEGORIES } from "@/types/job-category";
import {
  countTextChars,
  MIN_TEXT_CHARS,
  processResumeInputSchema,
  RESUME_BUCKET,
  RESUME_MAX_BYTES,
  type ProcessResumeResult,
} from "@/lib/resumes/schema";

/**
 * 이력서 Server Action (W2-1).
 *
 * 업로드 흐름: 브라우저 → Storage 업로드 → processResume(글자 추출) → createExperiencesFromResume(AI 초안 → 경험 저장)
 * 글자 추출과 AI 호출을 따로 요청하는 이유: Vercel은 요청 하나마다 실행 시간 제한이 있어서
 * 둘을 한 요청에 넣으면 느린 날 끊길 수 있음. 나누면 AI가 실패해도 이력서는 저장돼 버튼으로 다시 시도할 수 있음.
 *
 * 파일 자체는 브라우저가 Supabase Storage로 직접 올립니다. (Vercel 요청 크기 4.5MB 제한 회피)
 * 여기서는 "올린 위치(path)"만 받아서 → Storage에서 내려받기 → 텍스트 추출 → resumes에 저장합니다.
 */
export async function processResume(input: {
  path: string;
  fileName: string;
}): Promise<ProcessResumeResult> {
  const user = await requireUser();
  const parsed = processResumeInputSchema(user.id).safeParse(input);
  if (!parsed.success) return { ok: false, error: "잘못된 요청입니다." };
  const { path, fileName } = parsed.data;

  const supabase = await createClient();
  const storage = supabase.storage.from(RESUME_BUCKET);

  // 실패하면 방금 올린 파일을 지워서 주인 없는 파일이 남지 않게 합니다.
  const fail = async (error: string): Promise<ProcessResumeResult> => {
    await storage.remove([path]);
    return { ok: false, error };
  };

  // 1) Storage에서 내려받기 (Storage RLS: 본인 폴더만 읽힘)
  const { data: blob, error: downloadError } = await storage.download(path);
  if (downloadError || !blob) {
    return fail("업로드한 파일을 찾지 못했어요. 다시 올려 주세요.");
  }
  if (blob.size > RESUME_MAX_BYTES) {
    return fail("5MB 이하의 파일만 올릴 수 있어요.");
  }

  // 2) 텍스트 추출
  let text: string;
  try {
    ({ text } = await extractPdfText(new Uint8Array(await blob.arrayBuffer())));
  } catch (error) {
    return fail(
      error instanceof PdfExtractError
        ? error.message
        : "텍스트를 추출하지 못했어요. 잠시 후 다시 시도해 주세요.",
    );
  }

  // 3) 기존 이력서가 있으면 교체: 옛 파일 경로를 먼저 기억해 둡니다.
  const { data: previous } = await supabase
    .from("resumes")
    .select("file_path")
    .eq("user_id", user.id)
    .maybeSingle();

  // 사용자당 1행(unique user_id) → 있으면 수정, 없으면 추가
  const { error: saveError } = await supabase.from("resumes").upsert(
    {
      user_id: user.id,
      file_path: path,
      file_name: fileName,
      extracted_text: text || null,
      created_at: new Date().toISOString(), // 교체 시 "올린 날짜"도 새로
      // 새 이력서로는 아직 경험을 만들지 않음 (이미 저장한 경험은 그대로)
      // drafts는 예전 "초안 검토" 방식의 칸. 지금은 쓰지 않지만 되돌릴 수 있게 남겨 둠 (#14)
      drafts: null,
      drafts_created_at: null,
    },
    { onConflict: "user_id" },
  );
  if (saveError) {
    return fail("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }

  // 4) 저장에 성공한 뒤에만 옛 파일 삭제 (실패해도 새 이력서는 정상이라 무시)
  if (previous && previous.file_path !== path) {
    await storage.remove([previous.file_path]);
  }

  revalidatePath("/resume");
  // 경험이 없을 때 /experiences에서도 올릴 수 있음 → 경험 만들기가 실패해도 "올려 둔 이력서"가 보이게
  revalidatePath("/experiences");
  return { ok: true };
}

/** Storage 파일 → DB 행 순서로 삭제 (파일 삭제가 실패하면 행을 남겨서 다시 시도할 수 있게) */
export async function deleteResume(): Promise<{ error?: string }> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: resume, error: readError } = await supabase
    .from("resumes")
    .select("id, file_path")
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError)
    return { error: "삭제하지 못했어요. 잠시 후 다시 시도해 주세요." };
  if (!resume) {
    revalidatePath("/resume");
    return {};
  }

  const { error: removeError } = await supabase.storage
    .from(RESUME_BUCKET)
    .remove([resume.file_path]);
  if (removeError)
    return { error: "파일을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요." };

  const { error: deleteError } = await supabase
    .from("resumes")
    .delete()
    .eq("id", resume.id);
  if (deleteError)
    return { error: "삭제하지 못했어요. 잠시 후 다시 시도해 주세요." };

  revalidatePath("/resume");
  return {};
}

export type CreateExperiencesResult =
  | { ok: true; created: number; skipped: string[] }
  | { ok: false; error: string };

/**
 * 이력서 → AI 경험 초안 → 바로 내 경험으로 저장 (W3-1b 개편, plan-revisions #14).
 *
 * 검토 화면 없이 저장하는 대신 경험마다 ai_draft(원문 근거·경고·확인 여부)를 남깁니다.
 * → 목록에 "AI 초안 · 확인 전", 수정 화면에 이력서 원문 근거를 보여주고, 수정 화면에서 저장하면 확인함.
 * 이미 제목이 비슷한 경험이 있으면 건너뜁니다 (이력서를 다시 올리거나 다시 만들 때 중복 방지).
 */
export async function createExperiencesFromResume(): Promise<CreateExperiencesResult> {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: resume, error: resumeError }, profile] = await Promise.all([
    supabase
      .from("resumes")
      .select("id, extracted_text")
      .eq("user_id", user.id)
      .maybeSingle(),
    getMyProfile(),
  ]);
  if (resumeError) return { ok: false, error: "이력서를 불러오지 못했어요." };
  if (!resume) return { ok: false, error: "먼저 이력서를 올려 주세요." };

  const text = resume.extracted_text ?? "";
  if (countTextChars(text) < MIN_TEXT_CHARS) {
    return {
      ok: false,
      error:
        "이력서에서 읽은 글자가 너무 적어요. 글자를 선택할 수 있는 PDF로 다시 올려 주세요.",
    };
  }
  // 직무는 AI에게 묻지 않고 내 직군을 씀 (온보딩을 마쳐야 여기 올 수 있음)
  const jobCategory = JOB_CATEGORIES.find((c) => c === profile?.job_category);
  if (!jobCategory) {
    return { ok: false, error: "직군을 먼저 선택해 주세요." };
  }

  let drafts: CheckedDraft[];
  try {
    // 본인 이름은 AI에 보내기 전에 가림 (이메일·전화번호는 mask.ts가 패턴으로 가림)
    ({ data: drafts } = await generateExperienceDrafts({
      resumeText: text,
      maskNames: [profile?.display_name],
    }));
  } catch (llmError) {
    console.error("[createExperiencesFromResume]", llmError);
    return {
      ok: false,
      error: llmErrorMessage(
        llmError,
        "경험을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      ),
    };
  }
  if (drafts.length === 0) {
    return {
      ok: false,
      error:
        "이력서에서 경험을 찾지 못했어요. 프로젝트·업무에서 한 일이 적힌 줄이 있어야 해요. 직접 입력할 수도 있어요.",
    };
  }

  const { data: existing, error: existingError } = await supabase
    .from("experiences")
    .select("title");
  if (existingError) {
    return {
      ok: false,
      error: "내 경험을 불러오지 못했어요. 다시 시도해 주세요.",
    };
  }

  const plan = planDraftExperiences(drafts, existing, jobCategory);
  if (plan.invalid.length > 0) {
    console.error("[createExperiencesFromResume] 폼 검사 실패", plan.invalid);
  }

  if (plan.rows.length > 0) {
    // user_id는 보내지 않음: DB 기본값(auth.uid())이 채우고 RLS가 본인 행만 허용
    const { error: insertError } = await supabase
      .from("experiences")
      .insert(plan.rows);
    if (insertError) {
      console.error("[createExperiencesFromResume] 저장 실패", insertError);
      return {
        ok: false,
        error: "경험을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
      };
    }
  }

  // 이 이력서로 경험을 만든 시각 기록 (지금 화면에서는 안 씀. 기록용)
  await supabase
    .from("resumes")
    .update({ drafts_created_at: new Date().toISOString() })
    .eq("id", resume.id);

  revalidatePath("/experiences");
  revalidatePath("/resume");
  return { ok: true, created: plan.rows.length, skipped: plan.skipped };
}
