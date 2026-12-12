"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  buildRequirements,
  isSameMatchInput,
  MATCH_EXPERIENCES_MAX,
  MATCH_LOGIC_VERSION,
  parseStoredMatch,
  type StoredMatch,
} from "@/lib/analyses/match";
import {
  isCurrentStrategy,
  isEmptyStrategy,
  parseStoredStrategy,
  STRATEGY_LOGIC_VERSION,
  type StoredStrategy,
} from "@/lib/analyses/strategy";
import { getMyProfile, requireUser } from "@/lib/auth/session";
import {
  appendToWork,
  supplementSchema,
  WORK_MAX_LENGTH,
} from "@/lib/experiences/supplement";
import {
  isCurrentJobAnalysis,
  parseStoredJobAnalysis,
} from "@/lib/jobs/analysis";
import { llmErrorMessage } from "@/lib/llm/errors";
import { matchExperiences } from "@/lib/llm/job-match";
import { createStrategy } from "@/lib/llm/strategy";
import { createClient } from "@/lib/supabase/server";

/**
 * 경험 매칭(W3-3) Server Action.
 *
 * analyses 행의 상태: pending(분석 중) → done(result 채움) | failed(error 채움)
 * 먼저 pending 행을 만들고 AI를 부르는 이유: 중간에 실패해도 "언제 무엇이 실패했는지" 기록이 남음 (W4-2 분석 기록)
 * user_id는 보내지 않습니다: DB 기본값(auth.uid())이 채우고, RLS가 내 공고에만 만들 수 있게 막습니다.
 *
 * 공고 분석·경험이 지난 매칭 때와 같으면 AI를 다시 부르지 않고 지난 결과로 보냅니다 (?reused=1).
 * AI는 같은 입력에도 답이 조금씩 달라서, 다시 누를 때마다 판정이 바뀌면 결과를 믿기 어렵기 때문.
 */
export async function createMatchAnalysis(
  jobPostingId: string,
): Promise<{ error?: string }> {
  await requireUser();
  if (!z.uuid().safeParse(jobPostingId).success) {
    return { error: "잘못된 요청입니다." };
  }

  const supabase = await createClient();
  const [
    { data: job, error: jobError },
    { data: experiences, error: expError },
    { data: latest },
  ] = await Promise.all([
    supabase
      .from("job_postings")
      .select("id, summary")
      .eq("id", jobPostingId)
      .maybeSingle(),
    supabase
      .from("experiences")
      .select(
        "id, title, role, tools, work, problem, solution, result, updated_at",
      )
      .order("updated_at", { ascending: false })
      .limit(MATCH_EXPERIENCES_MAX),
    // 이 공고의 가장 최근 성공 매칭 (입력이 같은지 비교용. 조회 실패면 없는 것으로 보고 새로 매칭)
    supabase
      .from("analyses")
      .select("id, result")
      .eq("job_posting_id", jobPostingId)
      .eq("status", "done")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (jobError || expError) {
    return {
      error: "공고나 경험을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }
  if (!job) return { error: "공고를 찾지 못했어요. 이미 삭제됐을 수 있어요." };

  const stored = parseStoredJobAnalysis(job.summary);
  if (!stored) return { error: "먼저 공고를 분석해 주세요." };

  const requirements = buildRequirements(stored.analysis);
  if (requirements.length === 0) {
    return {
      error:
        "공고 분석에서 필수·우대 역량을 찾지 못했어요. 공고 본문을 확인한 뒤 다시 분석해 주세요.",
    };
  }
  if (experiences.length === 0) {
    return { error: "등록된 경험이 없어요. 경험을 먼저 등록해 주세요." };
  }

  // 지난 매칭과 입력이 같으면 AI를 부르지 않고 지난 결과로
  const previous = parseStoredMatch(latest?.result);
  if (
    latest &&
    previous &&
    isSameMatchInput(previous, {
      jobAnalyzedAt: stored.analyzedAt,
      experiences: experiences.map((e) => ({
        id: e.id,
        updatedAt: e.updated_at,
      })),
    })
  ) {
    redirect(`/analyses/${latest.id}?reused=1`);
  }

  const { data: created, error: insertError } = await supabase
    .from("analyses")
    .insert({ job_posting_id: jobPostingId, status: "pending" })
    .select("id")
    .single();
  if (insertError) {
    return { error: "매칭을 시작하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  const analysisId = created.id;

  // 경험 글에 본인 이름이 들어 있을 수 있어 보내기 전에 가림
  const profile = await getMyProfile();

  let result: StoredMatch;
  try {
    const matched = await matchExperiences({
      requirements,
      experiences,
      toolNames: stored.analysis.tools.map((tool) => tool.item),
      maskNames: [profile?.display_name],
    });
    result = {
      version: 1,
      logicVersion: MATCH_LOGIC_VERSION,
      items: matched.data,
      experiences: experiences.map(({ id, title, updated_at }) => ({
        id,
        title,
        updatedAt: updated_at,
      })),
      model: matched.model,
      jobAnalyzedAt: stored.analyzedAt,
      matchedAt: new Date().toISOString(),
    };
  } catch (llmError) {
    console.error("[createMatchAnalysis]", llmError);
    const message = llmErrorMessage(
      llmError,
      "경험을 매칭하지 못했어요. 잠시 후 다시 시도해 주세요.",
    );
    await supabase
      .from("analyses")
      .update({ status: "failed", error: message })
      .eq("id", analysisId);
    return { error: message };
  }

  const { error: saveError } = await supabase
    .from("analyses")
    .update({ status: "done", result, error: null })
    .eq("id", analysisId);
  if (saveError) {
    await supabase
      .from("analyses")
      .update({ status: "failed", error: "결과 저장 실패" })
      .eq("id", analysisId);
    return {
      error: "매칭 결과를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }

  revalidatePath("/analyses");
  // redirect는 내부적으로 예외를 던지므로 try 밖에서 호출
  redirect(`/analyses/${analysisId}`);
}

export type SupplementResult =
  { ok: true; experienceTitle: string } | { ok: false; error: string };

/**
 * 매칭 결과에서 경험 보충하기 (W3-4).
 * 고른 경험의 "한 일" 끝에 덧붙이고, AI는 부르지 않습니다.
 * 경험이 바뀌면 updated_at이 DB 트리거로 갱신되어 결과 화면에 "다시 매칭" 안내가 뜹니다.
 * (여러 항목을 보충한 뒤 한 번만 다시 매칭하게 하려고 자동으로 매칭하지 않음)
 */
export async function supplementExperience(
  analysisId: string,
  input: unknown,
): Promise<SupplementResult> {
  await requireUser();
  const parsed = supplementSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message };
  }
  if (!z.uuid().safeParse(analysisId).success) {
    return { ok: false, error: "잘못된 요청입니다." };
  }
  const { experienceId, text } = parsed.data;

  // RLS 덕분에 남의 경험은 조회되지 않음 (null)
  const supabase = await createClient();
  const { data: experience, error: readError } = await supabase
    .from("experiences")
    .select("id, title, work")
    .eq("id", experienceId)
    .maybeSingle();
  if (readError) {
    return {
      ok: false,
      error: "경험을 불러오지 못했어요. 다시 시도해 주세요.",
    };
  }
  if (!experience) {
    return {
      ok: false,
      error: "경험을 찾지 못했어요. 이미 삭제됐을 수 있어요.",
    };
  }

  const work = appendToWork(experience.work, text);
  if (work === null) {
    return {
      ok: false,
      error: `"${experience.title}"의 한 일이 ${WORK_MAX_LENGTH}자를 넘어요. 내용을 줄이거나 경험 수정 화면에서 정리해 주세요.`,
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from("experiences")
    .update({ work })
    .eq("id", experienceId)
    .select("id");
  if (updateError || updated.length === 0) {
    return {
      ok: false,
      error: "저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }

  revalidatePath("/experiences");
  revalidatePath(`/analyses/${analysisId}`);
  return { ok: true, experienceTitle: experience.title };
}

/**
 * 지원 전략 만들기 (W4-1). 매칭 결과 화면의 "지원 전략" 탭 버튼.
 *
 * 결과는 같은 analyses 행의 result.strategy에 저장합니다 (매칭 1건 = 전략 1건, 마이그레이션 없음).
 * - 이미 지금 방식(STRATEGY_LOGIC_VERSION)으로 만든 전략이 있으면 AI를 다시 부르지 않음 (같은 입력 = 같은 결과)
 * - 매칭 뒤에 공고 분석이나 경험이 바뀌었으면 만들지 않고 다시 매칭부터 안내
 *   (전략은 "매칭 결과 + 그때의 경험"으로 만드는데, 경험이 바뀌면 둘이 어긋남)
 * 성공하면 revalidatePath로 화면이 새 전략을 보여줍니다.
 */
export async function createApplyStrategy(
  analysisId: string,
): Promise<{ error?: string }> {
  await requireUser();
  if (!z.uuid().safeParse(analysisId).success) {
    return { error: "잘못된 요청입니다." };
  }

  const supabase = await createClient();
  const [
    { data: analysis, error: analysisError },
    { data: experiences, error: expError },
  ] = await Promise.all([
    supabase
      .from("analyses")
      .select("id, status, result, job_postings (title, company, summary)")
      .eq("id", analysisId)
      .maybeSingle(),
    // 매칭할 때와 같은 기준 (최근 수정 순 MATCH_EXPERIENCES_MAX개)
    supabase
      .from("experiences")
      .select(
        "id, title, role, tools, work, problem, solution, result, updated_at",
      )
      .order("updated_at", { ascending: false })
      .limit(MATCH_EXPERIENCES_MAX),
  ]);

  if (analysisError || expError) {
    return {
      error:
        "매칭 결과나 경험을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }
  if (!analysis) return { error: "매칭 결과를 찾지 못했어요." };

  const stored = parseStoredMatch(analysis.result);
  if (analysis.status !== "done" || !stored) {
    return { error: "매칭이 끝난 결과에서만 지원 전략을 만들 수 있어요." };
  }

  if (isCurrentStrategy(parseStoredStrategy(analysis.result))) {
    revalidatePath(`/analyses/${analysisId}`);
    return {};
  }

  const jobAnalysis = parseStoredJobAnalysis(analysis.job_postings?.summary);
  if (!analysis.job_postings) {
    return { error: "공고가 삭제되어 지원 전략을 만들 수 없어요." };
  }
  if (
    !isCurrentJobAnalysis(jobAnalysis) ||
    !isSameMatchInput(stored, {
      jobAnalyzedAt: jobAnalysis.analyzedAt,
      experiences: experiences.map((e) => ({
        id: e.id,
        updatedAt: e.updated_at,
      })),
    })
  ) {
    return {
      error:
        "매칭 뒤에 공고 분석이나 경험이 바뀌었어요. 다시 매칭한 뒤 지원 전략을 만들어 주세요.",
    };
  }

  // 경험 글에 본인 이름이 들어 있을 수 있어 보내기 전에 가림
  const profile = await getMyProfile();

  let strategy: StoredStrategy;
  try {
    const created = await createStrategy({
      jobTitle: analysis.job_postings.title,
      company: analysis.job_postings.company,
      mainTasks: jobAnalysis.analysis.mainTasks,
      matchItems: stored.items,
      experiences,
      maskNames: [profile?.display_name],
    });
    console.info(
      `[createApplyStrategy] ${created.durationMs}ms · 시도 ${created.attempts}회 · 토큰`,
      created.usage,
    );
    strategy = {
      version: 2,
      logicVersion: STRATEGY_LOGIC_VERSION,
      ...created.data,
      model: created.model,
      createdAt: new Date().toISOString(),
    };
  } catch (llmError) {
    console.error("[createApplyStrategy]", llmError);
    return {
      error: llmErrorMessage(
        llmError,
        "지원 전략을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      ),
    };
  }

  if (isEmptyStrategy(strategy)) {
    return {
      error:
        "근거 경험이 있는 전략을 만들지 못했어요. 다시 시도하거나 경험을 보충해 주세요.",
    };
  }

  const { data: updated, error: saveError } = await supabase
    .from("analyses")
    .update({ result: { ...stored, strategy } })
    .eq("id", analysisId)
    .select("id");
  if (saveError || updated.length === 0) {
    return {
      error: "지원 전략을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
    };
  }

  revalidatePath(`/analyses/${analysisId}`);
  return {};
}
