"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import {
  JOB_ANALYSIS_LOGIC_VERSION,
  type StoredJobAnalysis,
} from "@/lib/jobs/analysis";
import { extractJob, looksLikeJobPosting } from "@/lib/jobs/extract";
import {
  PDF_NO_TEXT_NOTICE,
  pdfSuccessNotice,
  urlFetchFailedNotice,
  urlNoBodyNotice,
  urlSuccessNotice,
} from "@/lib/jobs/notices";
import { cleanJobPdf } from "@/lib/jobs/pdf-text";
import { SAMPLE_JOBS, sampleJobIdSchema } from "@/lib/jobs/samples";
import { FetchPageError, fetchPublicHtml } from "@/lib/jobs/safe-fetch";
import {
  JOB_PDF_BUCKET,
  JOB_PDF_MAX_BYTES,
  jobPdfInputSchema,
  jobPostingEditSchema,
  jobPostingSchema,
  jobUrlSchema,
  type JobDraft,
  type JobImportNotice,
  type JobImportResult,
  type JobPostingEditState,
  type JobPostingFieldValues,
  type JobPostingFormState,
  type JobPostingFormValues,
} from "@/lib/jobs/schema";
import { llmErrorMessage } from "@/lib/llm/errors";
import { analyzeJobPosting } from "@/lib/llm/job-analysis";
import { extractPdfText, PdfExtractError } from "@/lib/pdf/extract";
import { countTextChars, MIN_TEXT_CHARS } from "@/lib/resumes/schema";
import { createClient } from "@/lib/supabase/server";

/**
 * 공고 가져오기(W2-2) Server Action.
 * - importJobFromUrl: URL 1건을 서버에서 가져와 본문 추출 시도
 * - importJobFromPdf: 브라우저가 Storage에 올린 공고 PDF에서 글자 추출 (원본은 바로 삭제)
 *   → 둘 다 DB에는 아직 저장하지 않고, 확인 단계에 채울 초안(JobDraft)만 돌려줍니다.
 * - saveJobPosting: 사용자가 확인·수정한 값을 job_postings에 저장
 * W2-3 (내 공고 목록·상세):
 * - updateJobPosting: 저장한 공고의 제목·회사·주소·본문 수정 (source는 그대로)
 * - deleteJobPosting: 공고 삭제 (이 공고의 분석 기록도 DB cascade로 함께 삭제)
 * W2-4 (예시 공고):
 * - copySampleJob: 가상 예시 공고를 내 공고로 복사 (source=sample)
 * W3-2 (공고 분석):
 * - analyzeJob: 공고 본문을 AI로 분석해 job_postings.summary에 저장
 *   W3-3b부터 화면에서 직접 부르지 않고, 매칭 버튼(analyses/_components/MatchButton)이 매칭 전에 부름
 */

export async function importJobFromUrl(
  rawUrl: string,
): Promise<JobImportResult> {
  await requireUser();

  const parsed = jobUrlSchema.safeParse({ url: rawUrl });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "주소를 확인해 주세요.",
    };
  }
  const url = parsed.data.url;

  // 실패해도 URL과 찾은 제목·회사는 남겨 둠 (원문 링크, PDF·붙여넣기 때 다시 안 써도 되게)
  const failed = (
    notice: JobImportNotice,
    found: { title: string; company: string } = { title: "", company: "" },
  ): JobImportResult => ({
    ok: true,
    draft: {
      notice,
      values: {
        source: "paste",
        url,
        title: found.title,
        company: found.company,
        rawText: "",
      },
    },
  });

  try {
    const page = await fetchPublicHtml(url);
    const job = extractJob(page.html);

    if (!looksLikeJobPosting(job.text)) {
      // 본문을 못 찾음: JavaScript로 그리는 페이지, 이미지 공고, 요약만 있는 페이지 등
      return failed(urlNoBodyNotice(url), job);
    }

    return {
      ok: true,
      draft: {
        notice: urlSuccessNotice(url, job.text, job.method),
        values: {
          source: "url",
          url,
          title: job.title,
          company: job.company,
          rawText: job.text,
        },
      },
    };
  } catch (error) {
    if (error instanceof FetchPageError) {
      return failed(urlFetchFailedNotice(error.reason, error.status));
    }
    return failed(urlFetchFailedNotice("network"));
  }
}

export async function importJobFromPdf(input: {
  path: string;
  fileName: string;
}): Promise<JobImportResult> {
  const user = await requireUser();
  const parsed = jobPdfInputSchema(user.id).safeParse(input);
  if (!parsed.success) return { ok: false, error: "잘못된 요청입니다." };
  const { path, fileName } = parsed.data;

  const supabase = await createClient();
  const storage = supabase.storage.from(JOB_PDF_BUCKET);

  // 원본 PDF는 성공·실패와 관계없이 바로 삭제 (인쇄 PDF에 로그인 이름 등 개인정보가 찍힐 수 있음)
  let extracted: Awaited<ReturnType<typeof extractPdfText>>;
  try {
    const { data: blob, error } = await storage.download(path);
    if (error || !blob) {
      return {
        ok: false,
        error: "업로드한 파일을 찾지 못했어요. 다시 올려 주세요.",
      };
    }
    if (blob.size > JOB_PDF_MAX_BYTES) {
      return { ok: false, error: "10MB 이하의 파일만 올릴 수 있어요." };
    }
    extracted = await extractPdfText(new Uint8Array(await blob.arrayBuffer()));
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof PdfExtractError
          ? error.message
          : "PDF를 읽지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  } finally {
    await storage.remove([path]);
  }

  // 로그인한 채 인쇄하면 사이트가 내 이름을 찍어 둠("○○님의 서류 합격률") → 저장 전에 가림
  const profile = await getMyProfile();
  const pdf = cleanJobPdf(extracted.pages, fileName, {
    maskNames: profile?.display_name ? [profile.display_name] : [],
  });
  const values: JobPostingFormValues = {
    source: "pdf",
    url: pdf.url,
    title: pdf.title,
    company: pdf.company,
    rawText: pdf.text,
  };

  // 글자가 거의 없음: 공고 본문이 이미지로 된 PDF
  if (countTextChars(pdf.text) < MIN_TEXT_CHARS) {
    const draft: JobDraft = {
      notice: PDF_NO_TEXT_NOTICE,
      values: { ...values, source: "paste", rawText: "" },
    };
    return { ok: true, draft };
  }

  return {
    ok: true,
    draft: {
      notice: pdfSuccessNotice({
        text: pdf.text,
        totalPages: extracted.totalPages,
        trimmedOtherPostings: pdf.trimmedOtherPostings,
        maskedName: pdf.maskedName,
        truncated: pdf.truncated,
        foundSections: looksLikeJobPosting(pdf.text),
      }),
      values,
    },
  };
}

const formText = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

function readForm(formData: FormData): JobPostingFormValues {
  const source = formText(formData, "source");
  return {
    source: source === "url" || source === "pdf" ? source : "paste",
    url: formText(formData, "url"),
    title: formText(formData, "title"),
    company: formText(formData, "company"),
    rawText: formText(formData, "rawText"),
  };
}

export async function saveJobPosting(
  _prev: JobPostingFormState,
  formData: FormData,
): Promise<JobPostingFormState> {
  await requireUser();

  const values = readForm(formData);
  const parsed = jobPostingSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  // user_id는 DB 기본값(auth.uid())이 채우고, RLS가 본인 행만 허용합니다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_postings")
    .insert({
      source: parsed.data.source,
      url: parsed.data.url,
      title: parsed.data.title,
      company: parsed.data.company,
      raw_text: parsed.data.rawText,
    })
    .select("id")
    .single();

  if (error) {
    return {
      formError: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  // 목록이 새 데이터를 다시 읽게 하고, 방금 저장한 공고 상세로 이동
  revalidatePath("/jobs");
  redirect(`/jobs/${data.id}`);
}

function readEditForm(formData: FormData): JobPostingFieldValues {
  return {
    url: formText(formData, "url"),
    title: formText(formData, "title"),
    company: formText(formData, "company"),
    rawText: formText(formData, "rawText"),
  };
}

/** 수정: id는 .bind(null, id)로 미리 묶어서 폼에 전달합니다. */
export async function updateJobPosting(
  id: string,
  _prev: JobPostingEditState,
  formData: FormData,
): Promise<JobPostingEditState> {
  await requireUser();

  const values = readEditForm(formData);
  if (!z.uuid().safeParse(id).success) {
    return { formError: "잘못된 요청입니다.", values };
  }
  const parsed = jobPostingEditSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();

  // 본문이 바뀌면 이전 공고 분석(summary)은 맞지 않으므로 비움. 제목·회사만 고쳤으면 유지
  const { data: current } = await supabase
    .from("job_postings")
    .select("raw_text")
    .eq("id", id)
    .maybeSingle();
  const textChanged = current?.raw_text !== parsed.data.rawText;

  const { data, error } = await supabase
    .from("job_postings")
    .update({
      url: parsed.data.url,
      title: parsed.data.title,
      company: parsed.data.company,
      raw_text: parsed.data.rawText,
      ...(textChanged && { summary: null }),
    })
    .eq("id", id)
    .select("id");

  // RLS 때문에 남의 공고면 0행이 수정됩니다 (에러가 아님) → 행 수까지 확인
  if (error || data.length === 0) {
    return {
      formError: "저장하지 못했습니다. 이미 삭제된 공고일 수 있어요.",
      values,
    };
  }

  revalidatePath("/jobs");
  revalidatePath(`/jobs/${id}`);
  redirect(`/jobs/${id}`);
}

export async function deleteJobPosting(
  id: string,
): Promise<{ error?: string }> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: "잘못된 요청입니다." };

  // analyses.job_posting_id가 on delete cascade라 이 공고의 분석 기록도 함께 지워집니다.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_postings")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || data.length === 0) {
    return { error: "삭제하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath("/jobs");
  redirect("/jobs");
}

/**
 * 예시 공고를 내 공고로 복사하고 상세로 이동.
 * 브라우저는 예시 id만 보냅니다. 제목·본문은 서버가 samples.ts에서 꺼내므로
 * 요청을 조작해도 우리가 만든 예시 3개 중 하나를 고르는 것 외에는 할 수 없습니다.
 */
export async function copySampleJob(
  rawId: string,
): Promise<{ error?: string }> {
  await requireUser();
  const parsed = sampleJobIdSchema.safeParse(rawId);
  if (!parsed.success) return { error: "잘못된 요청입니다." };
  const sample = SAMPLE_JOBS[parsed.data];

  const supabase = await createClient();
  // 같은 예시는 한 번만: unique (user_id, source, external_id) 제약 + external_id = 예시 id
  const findExisting = () =>
    supabase
      .from("job_postings")
      .select("id")
      .eq("source", "sample")
      .eq("external_id", sample.id)
      .maybeSingle();

  const existing = await findExisting();
  if (existing.error) {
    return {
      error: "예시 공고를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  let jobId = existing.data?.id;
  if (!jobId) {
    const { data, error } = await supabase
      .from("job_postings")
      .insert({
        source: "sample",
        external_id: sample.id,
        url: null,
        title: sample.title,
        company: sample.company,
        raw_text: sample.rawText,
      })
      .select("id")
      .single();

    if (error) {
      // 23505 = unique 위반: 버튼을 거의 동시에 두 번 누른 경우 → 먼저 저장된 공고로
      if (error.code !== "23505") {
        return {
          error: "예시 공고를 추가하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        };
      }
      jobId = (await findExisting()).data?.id;
      if (!jobId) {
        return {
          error: "예시 공고를 추가하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        };
      }
    } else {
      jobId = data.id;
    }
  }

  revalidatePath("/jobs");
  redirect(`/jobs/${jobId}`);
}

/** 너무 짧은 본문은 분석해도 나올 게 없어서 AI를 부르지 않음 */
const MIN_ANALYZE_CHARS = 50;

/**
 * 공고 분석 (W3-2). 성공하면 summary에 저장하고 상세 화면을 다시 그립니다.
 * 실패하면 저장하지 않고 에러 문구만 돌려줌 → 화면의 "다시 시도" 버튼으로 재요청.
 */
export async function analyzeJob(id: string): Promise<{ error?: string }> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: "잘못된 요청입니다." };

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("job_postings")
    .select("id, title, company, raw_text")
    .eq("id", id)
    .maybeSingle();

  if (error) return { error: "공고를 불러오지 못했어요." };
  // 남의 공고는 RLS가 숨겨서 "없음"과 같음
  if (!job) return { error: "공고를 찾지 못했어요. 이미 삭제됐을 수 있어요." };

  const rawText = job.raw_text ?? "";
  if (countTextChars(rawText) < MIN_ANALYZE_CHARS) {
    return {
      error: "공고 본문이 너무 짧아요. 수정에서 본문을 채운 뒤 분석해 주세요.",
    };
  }

  // 공고 본문에 로그인한 사람 이름이 섞여 있을 수 있어(PDF 머리말 등) 보내기 전에 가림
  const profile = await getMyProfile();

  let summary: StoredJobAnalysis;
  try {
    const result = await analyzeJobPosting({
      rawText,
      title: job.title,
      company: job.company,
      maskNames: [profile?.display_name],
    });
    summary = {
      version: 1,
      logicVersion: JOB_ANALYSIS_LOGIC_VERSION,
      analysis: result.data,
      model: result.model,
      analyzedAt: new Date().toISOString(),
    };
  } catch (llmError) {
    console.error("[analyzeJob]", llmError);
    return {
      error: llmErrorMessage(
        llmError,
        "공고를 분석하지 못했어요. 잠시 후 다시 시도해 주세요.",
      ),
    };
  }

  const { data: updated, error: saveError } = await supabase
    .from("job_postings")
    .update({ summary })
    .eq("id", id)
    .select("id");

  if (saveError || updated.length === 0) {
    return {
      error: "분석 결과를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }

  revalidatePath("/analyses");
  return {};
}
