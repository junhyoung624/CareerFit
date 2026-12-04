-- ============================================================
-- 0006: 이력서 → 경험 초안 보관 (W3-1b, 2026-12-04)
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
-- 실행 후 터미널에서 npm run db:types 로 타입을 다시 만드세요.
--
-- AI가 만든 경험 초안을 이력서 행에 함께 둡니다.
--   - 새로고침·나갔다 와도 초안이 남아 있어 AI를 다시 부르지 않음 (무료 한도 절약)
--   - 초안마다 "저장함 / 건너뜀"을 기억해서 나눠서 검토할 수 있음
-- 초안은 이력서에서 나온 것이므로 이력서를 바꾸거나 지우면 함께 비워집니다.
-- 이미 resumes에 RLS(본인 행만)가 있으므로 정책 추가는 필요 없습니다.
-- ============================================================

alter table public.resumes
  add column if not exists drafts jsonb,
  add column if not exists drafts_created_at timestamptz;

comment on column public.resumes.drafts is
  '경험 초안 목록 (W3-1b). 모양은 src/lib/experiences/drafts.ts의 storedDraftsSchema';
comment on column public.resumes.drafts_created_at is
  '경험 초안을 만든 시각. 이력서 교체 시 null';
