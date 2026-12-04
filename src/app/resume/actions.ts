"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { extractPdfText, PdfExtractError } from "@/lib/pdf/extract";
import { createClient } from "@/lib/supabase/server";
import {
  processResumeInputSchema,
  RESUME_BUCKET,
  RESUME_MAX_BYTES,
  type ProcessResumeResult,
} from "@/lib/resumes/schema";

/**
 * 이력서 Server Action (W2-1).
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
      // 초안은 옛 이력서에서 나온 것 → 교체하면 비움 (이미 저장한 경험은 그대로)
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
