/**
 * W3-1b 확인용 스크립트: 이력서 텍스트로 경험 초안을 만들어 봅니다. (화면 없이)
 *
 *   npm run llm:drafts                        → 가상 이력서(scripts/samples/sample-resume.txt)
 *   npm run llm:drafts -- 경로/내이력서.txt    → 직접 준비한 이력서 텍스트
 *
 * 내 이력서 텍스트는 /resume 화면의 "추출 확인용 원문"을 복사해 .txt로 저장하면 됩니다.
 * (실제 이력서 파일은 커밋하지 마세요. 확인 후 지우기)
 */
import { readFileSync } from "node:fs";

import { LlmError } from "@/lib/llm/client";
import { generateExperienceDrafts } from "@/lib/llm/experience-drafts";

process.loadEnvFile(".env.local");

async function main() {
  const file = process.argv[2] ?? "scripts/samples/sample-resume.txt";
  const resumeText = readFileSync(file, "utf8");
  console.log(`━━━ ${file} (${resumeText.length}자) ━━━\n`);

  try {
    const result = await generateExperienceDrafts({ resumeText });

    result.data.forEach((draft, index) => {
      console.log(`\n── 초안 ${index + 1}: ${draft.title}`);
      console.log(`역할: ${draft.role || "(빈칸)"}`);
      console.log(`도구: ${draft.tools.join(", ") || "(없음)"}`);
      console.log(`한 일: ${draft.work || "(빈칸)"}`);
      console.log(`문제: ${draft.problem || "(빈칸)"}`);
      console.log(`해결: ${draft.solution || "(빈칸)"}`);
      console.log(`성과: ${draft.result || "(빈칸)"}`);
      console.log("근거:");
      for (const quote of draft.evidence) console.log(`   "${quote}"`);
      for (const warning of draft.warnings) console.log(`⚠ ${warning}`);
    });

    const warned = result.data.filter((d) => d.warnings.length > 0).length;
    console.log(
      `\n⏱ ${(result.durationMs / 1000).toFixed(1)}초 · 시도 ${result.attempts}회 · 모델 ${result.model}`,
    );
    for (const reason of result.retryReasons) console.log(`↻ ${reason}`);
    console.log("토큰", result.usage);
    console.log(
      `초안 ${result.data.length}개 · 확인 사항이 있는 초안 ${warned}개`,
    );
  } catch (error) {
    const message =
      error instanceof LlmError
        ? `${error.code}: ${error.message}`
        : String(error);
    console.error(`✖ 실패 — ${message}`);
    if (error instanceof Error && error.cause) console.error(error.cause);
  }
}

main();
