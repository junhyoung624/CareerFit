-- ============================================================
-- 0003: 이력서 PDF 저장소 (W2-1)
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
-- ============================================================


-- ── 1) resumes 테이블 보완 ──────────────────────────────────
-- 원래 파일 이름 (화면 표시용). Storage 경로는 {user_id}/{uuid}.pdf라 원래 이름이 남지 않음.
alter table public.resumes add column file_name text;
update public.resumes set file_name = 'resume.pdf' where file_name is null;
alter table public.resumes
  alter column file_name set not null,
  add constraint resumes_file_name_length check (char_length(file_name) between 1 and 255);

-- 사용자당 이력서 1개: 다시 올리면 같은 행을 교체(upsert)합니다.
-- unique 제약이 인덱스를 만들어 주므로 기존 user_id 인덱스는 지웁니다.
alter table public.resumes add constraint resumes_user_id_key unique (user_id);
drop index if exists public.resumes_user_id_idx;


-- ── 2) Storage 버킷 ─────────────────────────────────────────
-- 비공개(public = false): 주소를 알아도 로그인한 본인만 접근 가능
-- 크기·형식 제한을 버킷에도 걸어서, 브라우저 검증을 우회해도 Supabase가 거부합니다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])  -- 5MB
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- ── 3) Storage RLS ──────────────────────────────────────────
-- 경로의 첫 폴더가 내 id인 파일만: resumes/{내 id}/xxx.pdf
-- storage.foldername('abc/x.pdf') → {'abc'}
create policy "resumes storage: 본인 폴더 조회"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "resumes storage: 본인 폴더 업로드"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "resumes storage: 본인 폴더 삭제"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- update 정책은 두지 않음: 교체할 때도 새 이름으로 올리고 옛 파일을 지웁니다.
