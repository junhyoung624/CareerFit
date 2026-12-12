/**
 * W4-1 확인용 스크립트: 예시 공고 × 가상 경험으로 실제 Gemini 지원 전략을 만들어 봅니다. (화면·DB 없음)
 *
 *   npm run llm:strategy
 *
 * 공고마다 ① 공고 분석 → ② 매칭 → ③ 지원 전략을 실행하고,
 * 전략 항목·근거 경험·후처리가 뺀 개수, ③의 걸린 시간·토큰을 출력합니다.
 * "면접 질문을 지원 전략과 한 번에 만들어도 느리지 않은지"(40초 기준) 판단용 표를 마지막에 출력합니다.
 */
import { buildRequirements } from "@/lib/analyses/match";
import {
  STRATEGY_SECTION_LABEL,
  STRATEGY_SECTIONS,
  strategyItemToText,
} from "@/lib/analyses/strategy";
import { LlmError } from "@/lib/llm/client";
import { analyzeJobPosting } from "@/lib/llm/job-analysis";
import { matchExperiences } from "@/lib/llm/job-match";
import { createStrategy } from "@/lib/llm/strategy";
import { SAMPLE_JOBS } from "@/lib/jobs/samples";
import { SAMPLE_EXPERIENCES } from "./samples/sample-experiences";

process.loadEnvFile(".env.local");

type Row = {
  label: string;
  counts: string;
  coverChars: number | string;
  supplements: number | string;
  gaps: number | string;
  notes: string;
  seconds: string;
  attempts: number | string;
  prompt: number | string;
  thoughts: number | string;
  output: number | string;
  total: number | string;
};

async function main() {
  const rows: Row[] = [];
  let model = process.env.GEMINI_MODEL ?? "";

  for (const job of Object.values(SAMPLE_JOBS)) {
    console.log(`\n━━━ ${job.id} ━━━`);
    try {
      const analysis = await analyzeJobPosting(job);
      const matched = await matchExperiences({
        requirements: buildRequirements(analysis.data),
        experiences: SAMPLE_EXPERIENCES,
        toolNames: analysis.data.tools.map((t) => t.item),
      });
      const result = await createStrategy({
        mainTasks: analysis.data.mainTasks,
        matchItems: matched.data,
        experiences: SAMPLE_EXPERIENCES,
      });
      model = result.model;

      for (const section of STRATEGY_SECTIONS) {
        console.log(`\n## ${STRATEGY_SECTION_LABEL[section]}`);
        for (const item of result.data[section]) {
          console.log(`\n${strategyItemToText(section, item)}`);
          if (item.detail) console.log(`  (이유·의도) ${item.detail}`);
          if (section !== "portfolio") {
            console.log(
              `  (근거) ${item.experiences.map((e) => e.title).join(", ") || "관련 경험 없음"}`,
            );
          }
          for (const warning of item.warnings) console.log(`  ⚠ ${warning}`);
          if (item.requirementIds.length > 0) {
            console.log(`  (요구사항 ${item.requirementIds.join(", ")})`);
          }
        }
      }
      console.log("\n## 경험을 보충하면 좋은 곳");
      for (const sup of result.data.supplements) {
        console.log(
          `- ${sup.experienceTitle} · ${sup.field}: ${sup.suggestion}`,
        );
      }
      for (const note of result.data.notes) console.log(`\n⚠ ${note}`);
      console.log(
        `\n⏱ ${(result.durationMs / 1000).toFixed(1)}초 · 시도 ${result.attempts}회 · 토큰`,
        result.usage,
      );
      for (const reason of result.retryReasons) console.log(`↻ ${reason}`);

      rows.push({
        label: job.id,
        counts: STRATEGY_SECTIONS.map((s) => result.data[s].length).join(" / "),
        coverChars: result.data.coverLetterTopics
          .map((t) => t.body.length)
          .join(", "),
        supplements: result.data.supplements.length,
        gaps: result.data.interviewQuestions.filter((q) => q.gap).length,
        notes: result.data.notes.join(" ") || "-",
        seconds: (result.durationMs / 1000).toFixed(1),
        attempts: result.attempts,
        prompt: result.usage.promptTokens,
        thoughts: result.usage.thoughtsTokens,
        output: result.usage.outputTokens,
        total: result.usage.totalTokens,
      });
    } catch (error) {
      const message =
        error instanceof LlmError
          ? `${error.code}: ${error.message}`
          : String(error);
      console.error(`✖ 실패 — ${message}`);
      rows.push({
        label: job.id,
        counts: "-",
        coverChars: "-",
        supplements: "-",
        gaps: "-",
        notes: "-",
        seconds: "-",
        attempts: "실패",
        prompt: "-",
        thoughts: "-",
        output: "-",
        total: "-",
      });
    }
  }

  console.log(`\n━━━ 요약 (모델: ${model}) ━━━\n`);
  console.log(
    "| 공고 | 강조 / 포트폴리오 / 자소서 / 면접 | 자소서 글자 수 | 보충 안내 | 보완 질문(경험 없음) | 후처리 | 시간(초) | 시도 | 입력 토큰 | 생각 토큰 | 출력 토큰 | 합계 |",
  );
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    console.log(
      `| ${r.label} | ${r.counts} | ${r.coverChars} | ${r.supplements} | ${r.gaps} | ${r.notes} | ${r.seconds} | ${r.attempts} | ${r.prompt} | ${r.thoughts} | ${r.output} | ${r.total} |`,
    );
  }
}

main();
