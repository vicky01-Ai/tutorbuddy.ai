-- ==============================================================================
-- TutorBuddy AI — Step 5: Personal Notes & Highlights Migration
-- ==============================================================================

-- 1. Notes Table
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  color text not null default 'yellow' check (color in ('yellow', 'green', 'blue', 'pink', 'purple', 'orange')),
  source_page integer not null default 1 check (source_page > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Indexes for fast retrieval and document grouping
create index if not exists idx_notes_user_created on public.notes(user_id, created_at desc);
create index if not exists idx_notes_doc_user on public.notes(document_id, user_id);
create index if not exists idx_notes_doc_page on public.notes(document_id, source_page);

-- 3. Enable Row Level Security (RLS)
alter table public.notes enable row level security;

-- 4. Notes Policies (Strict User Isolation)
drop policy if exists "Users can view own notes" on public.notes;
create policy "Users can view own notes"
  on public.notes for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notes" on public.notes;
create policy "Users can insert own notes"
  on public.notes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notes" on public.notes;
create policy "Users can update own notes"
  on public.notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notes" on public.notes;
create policy "Users can delete own notes"
  on public.notes for delete
  using (auth.uid() = user_id);
