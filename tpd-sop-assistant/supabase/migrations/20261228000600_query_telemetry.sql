-- Self-contained query telemetry for the Admin operations snapshot.
create table if not exists public.sop_query_events (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 3 and 1200),
  confidence text not null default 'low' check (confidence in ('high','medium','low')),
  source_refs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists sop_query_events_created_at_idx on public.sop_query_events(created_at desc);
alter table public.sop_query_events enable row level security;
revoke all on public.sop_query_events from public, anon, authenticated;
grant all on public.sop_query_events to service_role;
