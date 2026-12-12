# CareerFit — 프로젝트 컨텍스트

> 이 파일은 Claude Code가 매 세션 시작 시 읽는 프로젝트 규칙입니다. 레포 루트에 둡니다.

## 서비스 한 줄 정의
사용자의 경험(이력서·프로젝트·업무)을 구조화하고, 채용공고 요구사항과 근거 중심으로 매칭해 지원 전략을 제안하는 AI 취업 지원 웹 서비스.

## 기술 스택 (변경 시 반드시 먼저 물어볼 것)
- Next.js (App Router) + TypeScript (strict)
- Tailwind CSS
- Supabase: Auth, PostgreSQL, Storage (이력서 PDF)
- LLM API: Google Gemini. 서버(Route Handler / Server Action)에서만 호출, 모델명은 `GEMINI_MODEL` 환경변수로 관리
- 검증: zod (폼 입력, API 응답, LLM 출력 모두)
- PDF 텍스트 추출: 서버에서 처리 (unpdf 또는 pdf-parse)
- 채용공고: 사용자가 공고 URL 또는 본문을 직접 입력. 외부 공고 API·크롤링·공고 목록 탐색 없음 (로켓펀치 Open API 반려, 2026-12-01)
- 배포: Vercel

## 폴더 구조
```
src/
  app/
    (auth)/login, signup
    onboarding/            # 직군 선택
    resume/                # 이력서 PDF 업로드 → 글자 추출 → AI가 경험을 바로 만들어 저장
    experiences/           # 경험 목록·등록·수정 (AI 초안 경험은 수정 화면에 이력서 원문 근거)
    jobs/                  # 내 공고 목록 · new(공고 가져오기) · [id] 상세(본문·수정·삭제만)
    analyses/              # 매칭 탭: 공고 골라 매칭(분석 없으면 분석부터) · 매칭 기록 · [id] 결과(매칭 결과 | 지원 전략 탭 + 공고 분석 보기)
    api/                   # Route Handlers
  components/
    ui/                    # 버튼, 인풋, 카드, 스켈레톤, 빈 상태, 에러 박스
  lib/
    supabase/              # client.ts, server.ts
    jobs/                  # 공고 URL fetch · 본문 추출 · 스키마
    llm/                   # LLM 호출, 프롬프트, 출력 스키마
    pdf/                   # PDF 텍스트 추출
  types/
supabase/migrations/       # SQL 마이그레이션
```

## 핵심 데이터 모델
- `profiles` (id = auth.uid, display_name, job_category, created_at) — 회원가입 시 트리거로 자동 생성 (이름: 이메일 가입 폼 또는 구글 계정). 이름·직군이 없으면 /onboarding
- `experiences` (id, user_id, title, job_category, role, tools text[], work, problem, solution, result, evidence_urls text[], ai_draft jsonb, created_at, updated_at) — work = 한 일(매칭의 핵심 근거), problem·solution = 문제 해결 사례(선택). 마이그레이션 0007·0008·0009. ai_draft = AI 초안으로 만든 경험의 `{ version, evidence(이력서 원문 근거), warnings, reviewedAt }` (직접 등록은 null, reviewedAt null = "AI 초안 · 확인 전", 수정 화면에서 저장하면 확인함. `src/lib/experiences/ai-draft.ts`). 되돌리기 SQL: `supabase/rollbacks/0009_down.sql`
- `resumes` (id, user_id unique, file_path, file_name, extracted_text, drafts jsonb, drafts_created_at, created_at) — 사용자당 1개, 다시 올리면 교체(초안도 비움). drafts = 예전 초안 검토 방식의 칸(0006, 2026-12-08부터 안 씀·되돌릴 수 있게 남겨 둠), drafts_created_at = 이 이력서로 경험을 만든 시각. 원본 PDF는 비공개 Storage 버킷 `resumes`의 `{user_id}/{uuid}.pdf`, 브라우저가 Storage로 직접 업로드(Vercel 4.5MB 요청 제한 때문)
- `job_postings` (id, user_id, source, external_id, url, title, company, summary jsonb, raw_text, created_at) — source: `url`(URL에서 본문 추출) / `pdf`(공고 인쇄 PDF에서 추출) / `paste`(직접 붙여넣기) / `image`(이미지 OCR, 보류: 2026-12-07 MVP에서 제외) / `sample`(예시 공고). 마이그레이션 0004·0005. 공고 PDF는 비공개 버킷 `job-pdfs`에 임시 업로드 후 글자 추출 즉시 삭제
- 공고 분석(W3-2) 결과는 매칭 버튼이 매칭 전에 필요할 때 만들어 `job_postings.summary`에 `{ version, logicVersion, analysis, model, analyzedAt }`로 저장 (`src/lib/jobs/analysis.ts`). 본문을 수정하면 비움. **공고 분석 프롬프트를 고치면 `JOB_ANALYSIS_LOGIC_VERSION`을 올릴 것** (번호가 다른 분석은 매칭 전에 다시 분석)
- `analyses` (id, user_id, job_posting_id, status(pending|done|failed), result jsonb, error, created_at, updated_at)
- 경험 매칭(W3-3) 결과는 `analyses.result`에 `{ version, logicVersion, items, experiences(id·title·updatedAt), model, jobAnalyzedAt, matchedAt }`로 저장 (`src/lib/analyses/match.ts`). 요구사항은 서버가 공고 분석의 필수·우대 역량으로 만들고(r1…), AI는 번호별 판정만 함. 후처리: 없는 경험 id·경험에 없는 인용은 버리고, 근거 없거나 요구 기술이 근거 경험에 없는 confirmed는 needs_check
- 지원 전략(W4-1)은 같은 행의 `analyses.result.strategy`에 `{ version: 2, logicVersion, resumePoints, portfolio, coverLetterTopics, interviewQuestions, supplements(경험 보충 안내), notes, model, createdAt }`로 저장 (`src/lib/analyses/strategy.ts`, 마이그레이션 없음). 결과 화면 "지원 전략" 탭의 버튼으로 만들고, 매칭 뒤 경험이 바뀌었으면 다시 매칭부터. 후처리: 근거 경험 없는 항목은 버림(예외: 확인 필요·정보 부족 요구사항을 묻는 면접 보완 질문 → "관련 경험 없음 · 준비 필요"), 보완 질문의 경험은 매칭 근거 경험만, 근거 경험에 없는 수준 단어("주도" 등)는 경고. 쉬운 말로 바로 쓸 내용(이력서 문장 예시·자기소개서 세 문단 초안·면접 답변 순서) 중심, 경험에 없는 내용은 [대괄호 빈칸]. 화면에서 근거는 작은 글씨 한 줄(자세한 근거는 매칭 결과 탭). 자기소개서·포트폴리오의 대상 경험과 순서는 서버가 매칭 점수로 정함(`planStrategyTargets`: 자기소개서는 경험마다 하나씩 최대 5개, 포트폴리오는 근거 있는 경험만). **지원 전략 프롬프트나 후처리를 고치면 `STRATEGY_LOGIC_VERSION`을 올릴 것**
- `job_category` 코드: `dev` / `design` / `marketing` / `planning` / `sales_office` (`src/types/job-category.ts`)
- 모든 테이블에 RLS: `user_id = auth.uid()` 인 행만 읽기/쓰기

## 공고 본문 확보 규칙
1. 사용자가 공고 URL 입력 → 서버에서 그 URL 1건만 fetch (사용자 요청 시에만, 자동 수집·반복 요청 없음)
2. fetch 안전 장치: http/https만 허용, 내부·사설 IP 차단(SSRF 방지), 타임아웃, 응답 크기 제한
3. URL 실패(대부분의 사이트: JS 렌더링·접속 차단·요약만 제공) → 공고 PDF 업로드 안내 (Ctrl+P → PDF로 저장). 2026-12-01 테스트: URL로 본문이 나오는 곳은 원티드·점핏뿐
4. PDF: unpdf로 글자 추출 → 쪽마다 반복되는 줄(머리말·사이드바) 제거 → 이어 붙은 다른 공고 잘라냄 → 로그인 이름 가림. 글자가 없으면(이미지 공고) 직접 입력 안내
5. 복사가 되는 공고는 붙여넣기도 가능 (보조 경로)
6. 사용자가 본문을 확인·수정한 뒤 `job_postings`에 저장. 저장된 공고는 본인만 볼 수 있음(RLS), 다른 사용자에게 노출하지 않음

## AI 분석 원칙 (가장 중요)
- 매칭 결과는 반드시 3단계로 구분: `confirmed`(확인된 근거) / `needs_check`(추가 확인 필요) / `missing`(정보 부족)
- `confirmed`에는 반드시 근거(어떤 경험의 어떤 내용인지)를 포함
- 합격 가능성 점수·단정 표현 금지
- LLM 출력은 JSON으로 받고 zod로 검증, 실패 시 1회 재시도 후 에러 상태 표시
- `temperature`는 지정하지 않음 (Gemini 3 공식 권장: 기본값 1.0 유지, 낮추면 반복·품질 저하 위험). 대신 매칭은 공고 분석·경험이 지난 매칭과 같으면 AI를 다시 부르지 않고 지난 결과를 보여줌 (같은 입력 = 같은 결과). **매칭 프롬프트나 후처리를 고치면 `MATCH_LOGIC_VERSION`(src/lib/analyses/match.ts)을 올릴 것** (안 올리면 고치기 전 결과가 계속 재사용됨)
- 경험 확보 기본 흐름: 이력서 업로드 → AI가 경험 초안 생성 → **바로 `experiences`에 저장**("AI 초안 · 확인 전" 표시, 수정 화면에 이력서 원문 근거·경고) → 사용자가 수정 화면에서 확인·저장하면 확인함. 제목이 비슷한 경험이 있으면 건너뜀. 직접 입력은 보조 경로 (2026-12-08 변경, plan-revisions #14: 예전엔 확인·수정한 것만 저장)
- 초안에는 이력서에 없는 내용을 만들어내지 않음 (모르면 비워둠)
- 매칭·지원 전략은 저장된 `experiences` 기준 (공고마다 이력서 전체를 다시 보내지 않음)

## 코딩 규칙
- `any` 금지. 타입은 `src/types` 또는 zod 스키마에서 추론
- API 키·Supabase secret key는 서버 전용. `NEXT_PUBLIC_` 접두사에 비밀값 금지
- 환경변수 이름은 `.env.example` 기준 (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `JOB_SOURCE` 등). 새 변수는 `.env.local`과 `.env.example`에 함께 추가
- 서버 전용 모듈(`lib/llm` 등)은 파일 맨 위에 `import "server-only"`
- 모든 비동기 화면에 로딩 / 에러 / 빈 상태 3가지 UI를 구현
- 모바일(375px)부터 반응형
- 컴포넌트는 작게, 서버 컴포넌트 기본, 상호작용 필요한 곳만 `"use client"`

## 작업 방식
- 한 번에 PLAN.md의 태스크 하나만 진행
- 작업 전 변경할 파일 목록과 계획을 먼저 보여주고 확인받기
- 작업 후: `npm run lint`, `npm run test`, `npm run build` 통과 확인 → PLAN.md 체크박스 체크 → 커밋 메시지 제안
- 커밋 형식: `feat: ...`, `fix: ...`, `chore: ...`, `docs: ...`
- 노션 정리를 요청받으면 `docs/notion-log-guide.md` 형식 그대로 (개발 일지 · 트러블슈팅 · 결정 기록 3곳, 기존 디자인 유지, "코드로 설명하기" 포함)