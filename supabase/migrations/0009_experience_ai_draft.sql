-- ============================================================
-- 0009: AI 초안으로 만든 경험의 원문 근거 · 확인 여부 (W3-1b 개편, 2026-12-08)
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
-- 실행 후 터미널에서 npm run db:types 로 타입을 다시 만드세요.
-- 되돌리기: supabase/rollbacks/0009_down.sql
--
-- 이력서를 올리면 AI 초안이 바로 경험으로 저장됩니다 (검토 화면 없음).
-- 대신 경험마다 "이력서 어디에서 나왔는지"와 "사용자가 확인했는지"를 남겨
-- 수정 화면에서 원문 근거를 보여주고, 목록에 "AI 초안 · 확인 전"을 표시합니다.
--   - null: 직접 등록한 경험
--   - { version, evidence[], warnings[], reviewedAt } : AI 초안으로 만든 경험
-- 모양은 src/lib/experiences/ai-draft.ts의 aiDraftSchema (읽을 때 zod로 검사)
-- resumes.drafts에 두면 이력서를 다시 올릴 때 비워져 근거가 사라지므로 경험 행에 둡니다.
-- 칸 추가만 하므로 기존 데이터는 바뀌지 않습니다. RLS는 기존 정책(본인 행만) 그대로.
-- ============================================================

alter table public.experiences
  add column if not exists ai_draft jsonb;

comment on column public.experiences.ai_draft is
  'AI 초안으로 만든 경험의 원문 근거·경고·확인 시각. 직접 등록이면 null (src/lib/experiences/ai-draft.ts)';
