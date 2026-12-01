"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import { extractJob, looksLikeJobPosting } from "@/lib/jobs/extract";
import {
  PDF_NO_TEXT_NOTICE,
  pdfSuccessNotice,
  urlFetchFailedNotice,
  urlNoBodyNotice,
  urlSuccessNotice,
} from "@/lib/jobs/notices";
import { cleanJobPdf } from "@/lib/jobs/pdf-text";
import { FetchPageError, fetchPublicHtml } from "@/lib/jobs/safe-fetch";
import {
  JOB_PDF_BUCKET,
  JOB_PDF_MAX_BYTES,
  jobPdfInputSchema,
  jobPostingSchema,
  jobUrlSchema,
  type JobDraft,
  type JobImportNotice,
  type JobImportResult,
  type JobPostingFormState,
  type JobPostingFormValues,
} from "@/lib/jobs/schema";
import { extractPdfText, PdfExtractError } from "@/lib/pdf/extract";
import { countTextChars, MIN_TEXT_CHARS } from "@/lib/resumes/schema";
import { createClient } from "@/lib/supabase/server";

/**
 * 공고 가져오기(W2-2) Server Action.
 * - importJobFromUrl: URL 1건을 서버에서 가져와 본문 추출 시도
 * - importJobFromPdf: 브라우저가 Storage에 올린 공고 PDF에서 글자 추출 (원본은 바로 삭제)
 *   → 둘 다 DB에는 아직 저장하지 않고, 확인 단계에 채울 초안(JobDraft)만 돌려줍니다.
 * - saveJobPosting: 사용자가 확인·수정한 값을 job_postings에 저장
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
    .select("id, title")
    .single();

  if (error) {
    return {
      formError: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      values,
    };
  }

  // W2-3에서 /jobs(내 공고 목록)를 만들면 이 경로가 새 데이터를 다시 읽고, 저장 후 그쪽으로 이동하게 바꿀 예정
  revalidatePath("/jobs");
  return { saved: { id: data.id, title: data.title } };
}
