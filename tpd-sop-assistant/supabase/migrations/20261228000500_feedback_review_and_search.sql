-- Feedback review workflow, filtered exports, and stronger SOP search metadata.
alter table public.sop_feedback
  add column if not exists feedback_note text not null default '',
  add column if not exists review_status text not null default 'new',
  add column if not exists review_note text not null default '',
  add column if not exists reviewed_at timestamptz;

alter table public.sop_feedback drop constraint if exists sop_feedback_review_status_check;
alter table public.sop_feedback add constraint sop_feedback_review_status_check check (review_status in ('new','search_issue','answer_issue','sop_gap','resolved'));

drop function if exists public.search_sop_chunks(text, integer);
create or replace function public.search_sop_chunks(query_text text, match_count integer default 5)
returns table (
  chunk_id bigint, document_id uuid, part text, version text, page_number integer,
  section_title text, content text, published_at timestamptz, rank real
)
language sql stable set search_path = '' as $$
  with terms as (
    select websearch_to_tsquery('english', query_text) as phrase_query,
           websearch_to_tsquery('english', coalesce((select string_agg(token, ' OR ') from regexp_split_to_table(lower(query_text), '[^a-z0-9]+') as token where length(token) >= 3), '')) as any_query
  ), matches as (
    select c.id,d.id as doc_id,d.part,d.version,c.page_number,c.section_title,c.content,d.published_at,
           ts_rank_cd(c.search_vector,t.phrase_query) as phrase_rank,
           ts_rank_cd(c.search_vector,t.any_query) as any_rank,
           ts_rank_cd(to_tsvector('english',c.section_title),t.phrase_query) as section_rank,
           (c.search_vector @@ t.phrase_query) as phrase_match
    from public.sop_chunks c join public.sop_documents d on d.id=c.document_id cross join terms t
    where d.status='published' and (c.search_vector @@ t.phrase_query or c.search_vector @@ t.any_query)
  )
  select m.id,m.doc_id,m.part,m.version,m.page_number,m.section_title,m.content,m.published_at,
         greatest(m.phrase_rank + m.section_rank * 2,m.any_rank + m.section_rank * 2)
  from matches m
  order by m.phrase_match desc,greatest(m.phrase_rank + m.section_rank * 2,m.any_rank + m.section_rank * 2) desc,m.page_number
  limit least(greatest(match_count,1),10)
$$;
revoke all on function public.search_sop_chunks(text,integer) from public,anon,authenticated;
grant execute on function public.search_sop_chunks(text,integer) to service_role;
