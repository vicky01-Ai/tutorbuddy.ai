-- ==============================================================================
-- TutorBuddy AI — Step 9: PDF Intelligence (Semantic Chunks, Embeddings & Chapters)
-- ==============================================================================

-- 1. Indexed Document Chunks Table (supports lexical + vector cosine similarity)
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  chunk_index integer not null check (chunk_index >= 0),
  section_title text not null default '',
  content text not null,
  keywords text[] not null default '{}',
  embedding jsonb,
  created_at timestamptz not null default now(),
  unique (document_id, page_number, chunk_index)
);

-- 2. Extracted Document Chapters / Sections & Cached Chapter Summaries
create table if not exists public.document_chapters (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_index integer not null check (chapter_index >= 0),
  title text not null,
  start_page integer not null check (start_page > 0),
  end_page integer not null check (end_page >= start_page),
  summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, chapter_index)
);

-- 3. Indexes
create index if not exists idx_document_chunks_doc_user
  on public.document_chunks(document_id, user_id, page_number);

create index if not exists idx_document_chapters_doc_user
  on public.document_chapters(document_id, user_id, chapter_index);

-- 4. Enable Row Level Security
alter table public.document_chunks enable row level security;
alter table public.document_chapters enable row level security;

-- 5. RLS Policies (Strict User Isolation)
drop policy if exists "Users can view own document chunks" on public.document_chunks;
create policy "Users can view own document chunks"
  on public.document_chunks for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own document chunks" on public.document_chunks;
create policy "Users can insert own document chunks"
  on public.document_chunks for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own document chunks" on public.document_chunks;
create policy "Users can delete own document chunks"
  on public.document_chunks for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can view own document chapters" on public.document_chapters;
create policy "Users can view own document chapters"
  on public.document_chapters for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own document chapters" on public.document_chapters;
create policy "Users can insert own document chapters"
  on public.document_chapters for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own document chapters" on public.document_chapters;
create policy "Users can update own document chapters"
  on public.document_chapters for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own document chapters" on public.document_chapters;
create policy "Users can delete own document chapters"
  on public.document_chapters for delete
  using (auth.uid() = user_id);

notify pgrst, 'reload schema';
