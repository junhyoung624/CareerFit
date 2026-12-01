-- ============================================================
-- 0005: 공고 PDF 업로드 (W2-2, 2026-12-01)
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
--
-- 대부분의 채용 사이트가 서버 fetch로는 본문이 안 나오고(JS 렌더링·차단) 복사도 막혀 있어서,
-- 사용자가 공고 페이지를 "인쇄 → PDF로 저장"해서 올리는 경로를 추가합니다.
-- ============================================================


-- ── 1) job_postings.source 값 추가 ──────────────────────────
--   pdf   : 공고 PDF에서 글자를 추출해 저장
--   image : 공고 이미지·캡처를 AI로 읽어 저장 (W3-1 이후 예정, 값만 미리 허용)
alter table public.job_postings
  drop constraint if exists job_postings_source_check;

alter table public.job_postings
  add constraint job_postings_source_check
  check (source in ('url', 'paste', 'pdf', 'image', 'sample'));


-- ── 2) Storage 버킷: 공고 PDF 임시 보관 ─────────────────────
-- 서버가 글자를 추출하면 원본 PDF는 바로 지웁니다. (인쇄 PDF에는 로그인한 사용자 이름 등이 찍힐 수 있음)
-- 인쇄 PDF는 페이지가 많아 이력서(5MB)보다 넉넉하게 10MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-pdfs', 'job-pdfs', false, 10485760, array['application/pdf'])  -- 10MB
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- ── 3) Storage RLS: 경로 첫 폴더가 내 id인 파일만 ───────────
create policy "job-pdfs storage: 본인 폴더 조회"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'job-pdfs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "job-pdfs storage: 본인 폴더 업로드"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-pdfs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "job-pdfs storage: 본인 폴더 삭제"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'job-pdfs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
