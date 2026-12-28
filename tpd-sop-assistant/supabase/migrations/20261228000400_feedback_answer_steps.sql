-- Keep feedback exports reproducible on fresh environments.
alter table public.sop_feedback
  add column if not exists answer text not null default '',
  add column if not exists best_steps jsonb not null default '[]'::jsonb;

alter table public.sop_feedback
  drop constraint if exists sop_feedback_best_steps_array_check;

alter table public.sop_feedback
  add constraint sop_feedback_best_steps_array_check
  check (jsonb_typeof(best_steps) = 'array');

revoke all on public.sop_feedback from public, anon, authenticated;
grant all on public.sop_feedback to service_role;
