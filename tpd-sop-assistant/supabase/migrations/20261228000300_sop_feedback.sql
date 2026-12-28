-- Store team feedback for answer quality review without collecting identities.
create table if not exists public.sop_feedback (
  id uuid primary key default gen_random_uuid(),
  rating text not null check (rating in ('helpful','not_helpful')),
  question text not null check (char_length(question) between 3 and 1200),
  summary text not null default '',
  source_refs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists sop_feedback_created_at_idx
  on public.sop_feedback (created_at desc);

alter table public.sop_feedback enable row level security;
revoke all on public.sop_feedback from public, anon, authenticated;
grant all on public.sop_feedback to service_role;
