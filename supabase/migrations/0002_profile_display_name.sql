-- ============================================================
-- 0002: profiles에 표시 이름(display_name) 추가
-- Supabase 대시보드 > SQL Editor > New query에 전체를 붙여넣고 실행하세요.
-- ============================================================


-- 1) 컬럼 추가 (기존 행은 null로 시작 → 아래 3)에서 채움)
alter table public.profiles
  add column display_name text
  check (char_length(trim(display_name)) between 1 and 50);


-- 2) 가입 트리거 수정: 이름까지 함께 저장
--    - 이메일 가입: signUp({ options: { data: { name } } }) 로 보낸 값 → raw_user_meta_data.name
--    - 구글 로그인: 구글이 보내주는 full_name 또는 name
--    - 둘 다 없으면 null (온보딩에서 입력)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text := nullif(trim(coalesce(
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'full_name'
  )), '');
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(raw_name, 50));
  return new;
end;
$$;
-- (트리거 on_auth_user_created는 그대로 두면 바뀐 함수를 사용합니다)


-- 3) 이미 가입한 계정 채우기: 구글 등으로 이름 정보가 있는 경우만
update public.profiles p
set display_name = left(nullif(trim(coalesce(
      u.raw_user_meta_data ->> 'name',
      u.raw_user_meta_data ->> 'full_name'
    )), ''), 50)
from auth.users u
where u.id = p.id
  and p.display_name is null;
