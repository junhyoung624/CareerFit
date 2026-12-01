-- W2-2: 공고 탐색(외부 공고 API) 제거 → 사용자가 공고 URL·본문을 직접 가져오는 구조 (2026-12-01)
-- source 값
--   url    : 공고 URL에서 서버가 본문을 추출해 저장
--   paste  : 사용자가 본문을 직접 붙여넣어 저장 (URL은 있을 수도, 없을 수도)
--   sample : 예시 공고(가상)를 내 공고로 복사 (W2-4)

alter table public.job_postings
  drop constraint if exists job_postings_source_check;

-- 예전 값(mock / saramin / rocketpunch / manual)으로 저장된 행이 있다면 paste로 정리
update public.job_postings
  set source = 'paste'
  where source not in ('url', 'paste', 'sample');

alter table public.job_postings
  add constraint job_postings_source_check
  check (source in ('url', 'paste', 'sample'));
