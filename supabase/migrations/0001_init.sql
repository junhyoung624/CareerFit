-- ============================================================
-- CareerFit 초기 스키마
-- Supabase 대시보드 > SQL Editor에 전체를 붙여넣고 실행하세요.
-- ============================================================


-- ── 공통: updated_at 자동 갱신 ───────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ── profiles ────────────────────────────────────────────────
-- id가 곧 auth.users.id (1:1). job_category는 온보딩 전까지 null.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  job_category text check (job_category in ('dev', 'design', 'marketing', 'planning', 'sales_office')),
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: 본인만 조회"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: 본인만 수정"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- insert/delete 정책은 두지 않음:
--   생성은 아래 트리거가, 삭제는 auth.users 삭제 시 cascade가 처리.

-- 회원가입(auth.users insert) 시 profiles 행 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ── experiences ─────────────────────────────────────────────
create table public.experiences (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null,
  job_category text not null check (job_category in ('dev', 'design', 'marketing', 'planning', 'sales_office')),
  role         text,
  tools        text[] not null default '{}',
  problem      text,
  solution     text,
  result       text,
  evidence_url text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index experiences_user_id_idx on public.experiences (user_id);

create trigger experiences_set_updated_at
  before update on public.experiences
  for each row execute function public.set_updated_at();


-- ── resumes ─────────────────────────────────────────────────
create table public.resumes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_path      text not null,          -- Storage 경로 (W2-1에서 버킷 생성)
  extracted_text text,                   -- 추출 실패 시 null
  created_at     timestamptz not null default now()
);

create index resumes_user_id_idx on public.resumes (user_id);


-- ── job_postings ────────────────────────────────────────────
-- source: 'manual' = 사용자가 직접 붙여넣은 공고 (external_id 없음)
create table public.job_postings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source      text not null check (source in ('mock', 'saramin', 'rocketpunch', 'manual')),
  external_id text,
  url         text,
  title       text not null,
  company     text,
  summary     jsonb,
  raw_text    text,
  created_at  timestamptz not null default now(),
  -- 같은 사용자가 같은 공고를 중복 저장하지 않도록 (external_id가 null이면 중복 허용)
  unique (user_id, source, external_id)
);

create index job_postings_user_id_idx on public.job_postings (user_id);


-- ── analyses ────────────────────────────────────────────────
-- status: pending(분석 중) → done(성공, result 채워짐) | failed(error 채워짐)
create table public.analyses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_posting_id uuid not null references public.job_postings (id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  result         jsonb,
  error          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index analyses_user_id_idx on public.analyses (user_id);
create index analyses_job_posting_id_idx on public.analyses (job_posting_id);

create trigger analyses_set_updated_at
  before update on public.analyses
  for each row execute function public.set_updated_at();


-- ── RLS: user_id 기반 테이블 공통 정책 ───────────────────────
-- (select auth.uid())로 감싸면 행마다가 아니라 쿼리당 1번만 평가됨 (성능)
do $$
declare
  t text;
begin
  foreach t in array array['experiences', 'resumes', 'job_postings', 'analyses']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy "%1$s: 본인만 조회" on public.%1$I for select to authenticated
         using ((select auth.uid()) = user_id)', t);

    execute format(
      'create policy "%1$s: 본인만 삭제" on public.%1$I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- insert/update는 테이블별로 작성 (analyses는 추가 조건이 있어서)
create policy "experiences: 본인만 추가" on public.experiences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "experiences: 본인만 수정" on public.experiences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "resumes: 본인만 추가" on public.resumes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "resumes: 본인만 수정" on public.resumes for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "job_postings: 본인만 추가" on public.job_postings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "job_postings: 본인만 수정" on public.job_postings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- analyses: 남의 공고 id로 분석 행을 만들 수 없도록 공고 소유자도 확인
create policy "analyses: 본인만 추가" on public.analyses for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.job_postings jp
      where jp.id = job_posting_id and jp.user_id = (select auth.uid())
    )
  );
create policy "analyses: 본인만 수정" on public.analyses for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
