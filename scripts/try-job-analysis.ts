/**
 * W3-1 확인용 스크립트: 공고를 실제로 Gemini에 보내 JobAnalysis를 받아봅니다. (화면 없음)
 *
 *   npm run llm:try                       → 예시 공고 3개(개발·디자인·마케팅) 분석
 *   npm run llm:try -- 경로/공고.txt ...   → 직접 준비한 공고 텍스트 파일 분석
 *
 * 공고마다 결과 JSON, 걸린 시간, 토큰 사용량, "원문에 없는 근거 문장" 개수를 출력하고
 * 마지막에 docs/llm-measurements.md에 붙여넣을 표를 출력합니다.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";

import { LlmError } from "@/lib/llm/client";
import { analyzeJobPosting } from "@/lib/llm/job-analysis";
import type { JobAnalysis } from "@/lib/llm/schemas";
import { SAMPLE_JOBS } from "@/lib/jobs/samples";

process.loadEnvFile(".env.local");

type Target = {
  label: string;
  title?: string;
  company?: string;
  rawText: string;
};

function loadTargets(): Target[] {
  const files = process.argv.slice(2);
  if (files.length > 0) {
    return files.map((file) => ({
      label: basename(file),
      rawText: readFileSync(file, "utf8"),
    }));
  }
  return Object.values(SAMPLE_JOBS).map((job) => ({
    label: job.id,
    title: job.title,
    company: job.company,
    rawText: job.rawText,
  }));
}

/** 공백·줄바꿈 차이는 무시하고 비교 */
function normalize(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

/** evidence가 공고 원문에 글자 그대로 있는지: AI가 근거를 지어냈는지 1차 확인 */
function findUnquotedEvidence(analysis: JobAnalysis, rawText: string) {
  const source = normalize(rawText);
  const evidences = [
    ...analysis.mainTasks,
    ...analysis.requiredSkills,
    ...analysis.preferredSkills,
    ...analysis.tools,
  ].map((r) => r.evidence);
  if (analysis.experience.evidence)
    evidences.push(analysis.experience.evidence);

  return {
    total: evidences.length,
    missing: evidences.filter((e) => !source.includes(normalize(e))),
  };
}

type Row = {
  label: string;
  chars: number;
  seconds: string;
  attempts: number | string;
  prompt: number | string;
  thoughts: number | string;
  output: number | string;
  total: number | string;
  evidence: string;
};

async function main() {
  const targets = loadTargets();
  const rows: Row[] = [];
  let model = process.env.GEMINI_MODEL ?? "";

  for (const target of targets) {
    console.log(`\n━━━ ${target.label} (${target.rawText.length}자) ━━━`);
    try {
      const result = await analyzeJobPosting(target);
      model = result.model;
      const check = findUnquotedEvidence(result.data, target.rawText);

      console.log(JSON.stringify(result.data, null, 2));
      console.log(
        `\n⏱ ${(result.durationMs / 1000).toFixed(1)}초 · 시도 ${result.attempts}회 · 토큰`,
        result.usage,
      );
      for (const reason of result.retryReasons) console.log(`↻ ${reason}`);
      if (check.missing.length > 0) {
        console.log(`⚠ 원문에서 찾지 못한 근거 ${check.missing.length}개:`);
        for (const e of check.missing) console.log(`   - ${e}`);
      }

      rows.push({
        label: target.label,
        chars: target.rawText.length,
        seconds: (result.durationMs / 1000).toFixed(1),
        attempts: result.attempts,
        prompt: result.usage.promptTokens,
        thoughts: result.usage.thoughtsTokens,
        output: result.usage.outputTokens,
        total: result.usage.totalTokens,
        evidence: `${check.total - check.missing.length}/${check.total}`,
      });
    } catch (error) {
      const message =
        error instanceof LlmError
          ? `${error.code}: ${error.message}`
          : String(error);
      console.error(`✖ 실패 — ${message}`);
      if (error instanceof Error && error.cause) console.error(error.cause);
      rows.push({
        label: target.label,
        chars: target.rawText.length,
        seconds: "-",
        attempts: "실패",
        prompt: "-",
        thoughts: "-",
        output: "-",
        total: "-",
        evidence: "-",
      });
    }
  }

  console.log(`\n━━━ 요약 (모델: ${model}) ━━━\n`);
  console.log(
    "| 공고 | 글자 수 | 시간(초) | 시도 | 입력 토큰 | 생각 토큰 | 출력 토큰 | 합계 | 원문 일치 근거 |",
  );
  console.log("|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    console.log(
      `| ${r.label} | ${r.chars} | ${r.seconds} | ${r.attempts} | ${r.prompt} | ${r.thoughts} | ${r.output} | ${r.total} | ${r.evidence} |`,
    );
  }
}

main();
