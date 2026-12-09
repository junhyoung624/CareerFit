import { describe, expect, it } from "vitest";
import type { JobAnalysis } from "@/lib/llm/schemas";
import {
  createEvidenceChecker,
  isCurrentJobAnalysis,
  JOB_ANALYSIS_LOGIC_VERSION,
  parseStoredJobAnalysis,
} from "./analysis";

const POSTING = `[자격 요건]
- React와 TypeScript로 웹 서비스를 개발해 본 경험
- Git을 사용한   협업 경험

문의: 담당자 홍길동 (hr@example.com)`;

describe("createEvidenceChecker", () => {
  const isInSource = createEvidenceChecker(POSTING);

  it("원문에 그대로 있는 문장은 통과", () => {
    expect(isInSource("React와 TypeScript로 웹 서비스를 개발해 본 경험")).toBe(
      true,
    );
  });

  it("공백·줄바꿈 차이는 무시", () => {
    expect(isInSource("Git을 사용한 협업 경험")).toBe(true);
    expect(isInSource("- React와 TypeScript로\n웹 서비스를")).toBe(true);
  });

  it("AI가 바꿔 쓴 문장은 실패", () => {
    expect(isInSource("React·TypeScript 웹 개발 능력")).toBe(false);
  });

  it("가린 표시([이름]·[이메일])가 들어간 근거는 나머지 조각이 원문에 있으면 통과", () => {
    expect(isInSource("문의: 담당자 [이름] ([이메일])")).toBe(true);
    expect(isInSource("문의: 채용팀 [이름]")).toBe(false);
  });

  it("빈 문장·가린 표시만 있는 근거는 실패", () => {
    expect(isInSource("   ")).toBe(false);
    expect(isInSource("[이메일]")).toBe(false);
  });
});

const analysis: JobAnalysis = {
  mainTasks: [],
  requiredSkills: [
    { item: "React 개발 경험", evidence: "React와 TypeScript로" },
  ],
  preferredSkills: [],
  tools: [],
  experience: { level: "entry", minYears: null, evidence: null },
};

describe("parseStoredJobAnalysis", () => {
  const valid = {
    version: 1,
    analysis,
    model: "gemini-test",
    analyzedAt: "2026-12-07T01:23:45.678Z",
  };

  it("올바른 저장값은 그대로 읽음", () => {
    expect(parseStoredJobAnalysis(valid)).toEqual(valid);
  });

  it("비어 있으면 null (아직 분석 안 함)", () => {
    expect(parseStoredJobAnalysis(null)).toBeNull();
  });

  it("버전이 다르거나 모양이 깨지면 null", () => {
    expect(parseStoredJobAnalysis({ ...valid, version: 2 })).toBeNull();
    expect(
      parseStoredJobAnalysis({ ...valid, analysis: { mainTasks: [] } }),
    ).toBeNull();
  });
});

describe("isCurrentJobAnalysis", () => {
  const stored = {
    version: 1 as const,
    analysis,
    model: "gemini-test",
    analyzedAt: "2026-12-07T01:23:45.678Z",
  };

  it("지금 분석 방식 번호면 true", () => {
    expect(
      isCurrentJobAnalysis({
        ...stored,
        logicVersion: JOB_ANALYSIS_LOGIC_VERSION,
      }),
    ).toBe(true);
  });

  it("번호가 없거나(옛 분석) 다르거나 분석이 없으면 false → 매칭 전에 다시 분석", () => {
    expect(isCurrentJobAnalysis(stored)).toBe(false);
    expect(
      isCurrentJobAnalysis({
        ...stored,
        logicVersion: JOB_ANALYSIS_LOGIC_VERSION - 1,
      }),
    ).toBe(false);
    expect(isCurrentJobAnalysis(null)).toBe(false);
  });
});
