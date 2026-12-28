-- Replace paid vector embeddings with built-in Postgres full-text search.
-- Keep the old nullable vector column temporarily so existing data remains intact.
alter table public.sop_chunks alter column embedding drop not null;

alter table public.sop_chunks
  add column if not exists search_vector tsvector
  generated always as (
    setweight(to_tsvector('english', coalesce(section_title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(content, '')), 'B')
  ) stored;

create index if not exists sop_chunks_search_vector_idx
  on public.sop_chunks using gin (search_vector);

create or replace function public.search_sop_chunks(query_text text, match_count integer default 5)
returns table (
  chunk_id bigint,
  document_id uuid,
  part text,
  version text,
  page_number integer,
  section_title text,
  content text,
  rank real
)
language sql stable
set search_path = ''
as $$
  with terms as (
    select websearch_to_tsquery('english', query_text) as phrase_query,
           websearch_to_tsquery(
             'english',
             coalesce((
               select string_agg(token, ' OR ')
               from regexp_split_to_table(lower(query_text), '[^a-z0-9]+') as token
               where length(token) >= 3
             ), '')
           ) as any_query
  ), matches as (
    select c.id, d.id as doc_id, d.part, d.version, c.page_number,
           c.section_title, c.content,
           ts_rank_cd(c.search_vector, t.phrase_query) as phrase_rank,
           ts_rank_cd(c.search_vector, t.any_query) as any_rank,
           (c.search_vector @@ t.phrase_query) as phrase_match
    from public.sop_chunks c
    join public.sop_documents d on d.id = c.document_id
    cross join terms t
    where d.status = 'published'
      and (c.search_vector @@ t.phrase_query or c.search_vector @@ t.any_query)
  )
  select m.id, m.doc_id, m.part, m.version, m.page_number, m.section_title,
         m.content, greatest(m.phrase_rank, m.any_rank)
  from matches m
  order by m.phrase_match desc, greatest(m.phrase_rank, m.any_rank) desc, m.page_number
  limit least(greatest(match_count, 1), 10)
$$;

revoke all on function public.search_sop_chunks(text, integer) from public, anon, authenticated;
grant execute on function public.search_sop_chunks(text, integer) to service_role;
