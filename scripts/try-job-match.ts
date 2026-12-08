/**
 * W3-3 확인용 스크립트: 예시 공고 × 가상 경험으로 실제 Gemini 매칭을 돌려봅니다. (화면·DB 없음)
 *
 *   npm run llm:match
 *
 * 공고마다 ① 공고 분석(JobAnalysis) → ② 매칭(MatchResult + 후처리)을 실행하고
 * 요구사항별 판정, 후처리가 고친 내용, 걸린 시간·토큰을 출력합니다.
 * 마지막에 docs/llm-measurements.md에 붙여넣을 표를 출력합니다.
 *
 * 경험은 scripts/samples/sample-resume.txt(가상 이력서)를 사람이 정리한 것입니다. (W3-1b 초안을 저장했다고 가정)
 * "내 경험에 없는 기술(Vue·Figma 등)이 confirmed로 나오지 않는지"가 핵심 확인 포인트입니다.
 */
import {
  buildRequirements,
  countByStatus,
  type MatchExperience,
} from "@/lib/analyses/match";
import { LlmError } from "@/lib/llm/client";
import { analyzeJobPosting } from "@/lib/llm/job-analysis";
import { matchExperiences } from "@/lib/llm/job-match";
import { SAMPLE_JOBS } from "@/lib/jobs/samples";

process.loadEnvFile(".env.local");

const SAMPLE_EXPERIENCES: MatchExperience[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    title: "초록마켓 프론트엔드 개발 인턴",
    role: "프론트엔드 개발 인턴",
    tools: ["React", "TypeScript"],
    work: "판매자용 정산 대시보드 화면 개발 (React, TypeScript). 정산 내역 표의 필터·정렬 기능 구현. 주문 목록 페이지 무한 스크롤 적용.",
    problem: null,
    solution: null,
    result: "첫 화면 로딩 시간 3.2초 → 1.1초 단축",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    title: "우리동네 분리수거 알림 앱",
    role: "프론트엔드 리드, 알림 설정 화면 담당 (팀 프로젝트, 4명)",
    tools: ["Next.js", "Tailwind CSS", "Firebase Cloud Messaging"],
    work: "지역별 분리수거 요일을 알려주는 모바일 웹. 알림 설정 화면 개발.",
    problem: "요일 데이터가 구청마다 형식이 달랐다.",
    solution: "정규화 스크립트 작성",
    result: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    title: "개인 블로그 리뉴얼",
    role: null,
    tools: ["Astro"],
    work: "기존 블로그를 Astro로 옮김",
    problem: null,
    solution: null,
    result: null,
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    title: "멋쟁이 코딩 동아리 운영진",
    role: "운영진",
    tools: ["HTML", "CSS"],
    work: "신입 부원 대상 HTML/CSS 스터디 진행",
    problem: null,
    solution: null,
    result: null,
  },
];

type Row = {
  label: string;
  requirements: number | string;
  counts: string;
  downgraded: number | string;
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
      const requirements = buildRequirements(analysis.data);
      const toolNames = analysis.data.tools.map((t) => t.item);

      const result = await matchExperiences({
        requirements,
        experiences: SAMPLE_EXPERIENCES,
        toolNames,
      });
      model = result.model;

      for (const item of result.data) {
        const changed =
          item.aiStatus !== item.status ? ` (AI: ${item.aiStatus})` : "";
        console.log(
          `\n[${item.status}${changed}] ${item.kind === "required" ? "필수" : "우대"} · ${item.requirement}`,
        );
        if (item.comment) console.log(`  ${item.comment}`);
        for (const e of item.evidence) {
          console.log(`  └ ${e.experienceTitle}: "${e.quote}"`);
        }
        for (const note of item.notes) console.log(`  ⚠ ${note}`);
      }

      const counts = countByStatus(result.data);
      const downgraded = result.data.filter(
        (item) => item.aiStatus !== null && item.aiStatus !== item.status,
      ).length;
      console.log(
        `\n⏱ ${(result.durationMs / 1000).toFixed(1)}초 · 시도 ${result.attempts}회 · 토큰`,
        result.usage,
      );
      for (const reason of result.retryReasons) console.log(`↻ ${reason}`);

      rows.push({
        label: job.id,
        requirements: requirements.length,
        counts: `${counts.confirmed} / ${counts.needs_check} / ${counts.missing}`,
        downgraded,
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
        requirements: "-",
        counts: "-",
        downgraded: "-",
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
    "| 공고 | 요구사항 | 확인됨 / 확인 필요 / 정보 부족 | 후처리로 바뀜 | 시간(초) | 시도 | 입력 토큰 | 생각 토큰 | 출력 토큰 | 합계 |",
  );
  console.log("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    console.log(
      `| ${r.label} | ${r.requirements} | ${r.counts} | ${r.downgraded} | ${r.seconds} | ${r.attempts} | ${r.prompt} | ${r.thoughts} | ${r.output} | ${r.total} |`,
    );
  }
}

main();
