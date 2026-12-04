-- ============================================================
-- 0008: 증빙 링크를 여러 개로 (W3-1b, 2026-12-04)
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
-- 실행 후 터미널에서 npm run db:types 로 타입을 다시 만드세요.
--
-- evidence_url(text 1개)로는 GitHub · 배포 주소 · 노션처럼 여러 링크를 넣을 수 없었습니다.
--   1) evidence_urls(text[]) 추가
--   2) 기존 링크를 옮김
--   3) 옛 칸 삭제 (두 칸에 나눠 두면 어느 쪽이 진짜인지 헷갈리므로)
-- 한 번에 성공하거나 한 번에 실패하도록 트랜잭션으로 묶습니다.
-- ============================================================

begin;

alter table public.experiences
  add column if not exists evidence_urls text[] not null default '{}';

-- 기존 링크 1개 → 목록의 첫 번째로
update public.experiences
set evidence_urls = array[evidence_url]
where evidence_url is not null
  and evidence_url <> ''
  and evidence_urls = '{}';

alter table public.experiences
  drop column if exists evidence_url;

-- 화면 제한(5개)과 같게 DB에서도 보장
alter table public.experiences
  drop constraint if exists experiences_evidence_urls_max;
alter table public.experiences
  add constraint experiences_evidence_urls_max
  check (cardinality(evidence_urls) <= 5);

comment on column public.experiences.evidence_urls is
  '증빙 링크 목록 (GitHub, 배포 주소, 노션 등). 최대 5개';

commit;
