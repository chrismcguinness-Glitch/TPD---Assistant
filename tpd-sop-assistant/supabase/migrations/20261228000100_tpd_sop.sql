-- TPD SOP knowledge base. Uploaded PDFs are stored in a PRIVATE Storage bucket.
create extension if not exists vector with schema extensions;

create table if not exists public.sop_documents (
  id uuid primary key default gen_random_uuid(),
  part text not null check (part in ('part1','part2')),
  filename text not null,
  version text not null,
  effective_date date,
  storage_path text not null unique,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists sop_documents_part_status_idx on public.sop_documents(part,status);

create table if not exists public.sop_pages (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.sop_documents(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  body text not null,
  unique(document_id,page_number)
);
create index if not exists sop_pages_document_page_idx on public.sop_pages(document_id,page_number);

create table if not exists public.sop_chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.sop_documents(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  section_title text not null default 'SOP guidance',
  content text not null,
  embedding extensions.vector(1536) not null
);
create index if not exists sop_chunks_document_idx on public.sop_chunks(document_id);
create index if not exists sop_chunks_embedding_idx on public.sop_chunks using hnsw (embedding extensions.vector_cosine_ops);

alter table public.sop_documents enable row level security;
alter table public.sop_pages enable row level security;
alter table public.sop_chunks enable row level security;
revoke all on public.sop_documents, public.sop_pages, public.sop_chunks from anon, authenticated;
grant all on public.sop_documents, public.sop_pages, public.sop_chunks to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Called only by Edge Functions using the server-only service role key.
create or replace function public.match_sop_chunks(
  query_embedding extensions.vector(1536),
  match_count integer default 6,
  minimum_similarity double precision default 0.18
)
returns table (
  chunk_id bigint,
  document_id uuid,
  part text,
  version text,
  page_number integer,
  section_title text,
  content text,
  similarity double precision
)
language sql stable
set search_path = ''
as $$
  select c.id, d.id, d.part, d.version, c.page_number, c.section_title, c.content,
         (1 - (c.embedding OPERATOR(extensions.<=>) query_embedding))::double precision
  from public.sop_chunks c
  join public.sop_documents d on d.id = c.document_id
  where d.status = 'published'
    and (1 - (c.embedding OPERATOR(extensions.<=>) query_embedding)) >= minimum_similarity
  order by c.embedding OPERATOR(extensions.<=>) query_embedding
  limit least(greatest(match_count,1),12)
$$;
revoke all on function public.match_sop_chunks(extensions.vector,integer,double precision) from public, anon, authenticated;
grant execute on function public.match_sop_chunks(extensions.vector,integer,double precision) to service_role;

-- Atomic publication: only one live version per SOP part after each publish.
create or replace function public.publish_sop_document(p_document_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare v_part text;
begin
  select part into v_part from public.sop_documents where id = p_document_id and status = 'draft' for update;
  if v_part is null then raise exception 'Draft SOP document not found'; end if;
  update public.sop_documents set status='archived' where part=v_part and status='published';
  update public.sop_documents set status='published', published_at=now() where id=p_document_id;
end;
$$;
revoke all on function public.publish_sop_document(uuid) from public, anon, authenticated;
grant execute on function public.publish_sop_document(uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sop-pdfs','sop-pdfs',false,26214400,array['application/pdf'])
on conflict (id) do update set public=false,file_size_limit=26214400,allowed_mime_types=array['application/pdf'];

-- The Edge Function validates the owner code before issuing a short-lived
-- signed upload URL. No Storage RLS policy is added for this bucket. Existing
-- policies for other buckets are left untouched.
