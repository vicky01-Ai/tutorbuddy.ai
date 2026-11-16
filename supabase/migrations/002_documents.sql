-- ==============================================================================
-- TutorBuddy AI — Step 2: Documents & Storage Migration
-- ==============================================================================

-- Enable UUID extension if not enabled
create extension if not exists "uuid-ossp";

-- 1. Documents table
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('pdf', 'docx', 'txt')),
  size integer not null check (size > 0 and size <= 20971520), -- 20MB limit
  storage_path text not null,
  page_count integer not null default 0,
  studied_pages integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Document pages table
create table if not exists public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  content text not null,
  created_at timestamptz not null default now(),
  unique (document_id, page_number)
);

-- 3. Indexes for fast retrieval
create index if not exists idx_documents_user_id on public.documents(user_id);
create index if not exists idx_document_pages_doc_user on public.document_pages(document_id, user_id);
create index if not exists idx_document_pages_doc_page on public.document_pages(document_id, page_number);

-- 4. Enable Row Level Security (RLS)
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;

-- 5. Policies for public.documents
drop policy if exists "Users can view own documents" on public.documents;
create policy "Users can view own documents"
  on public.documents for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own documents" on public.documents;
create policy "Users can insert own documents"
  on public.documents for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own documents" on public.documents;
create policy "Users can update own documents"
  on public.documents for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own documents" on public.documents;
create policy "Users can delete own documents"
  on public.documents for delete
  using (auth.uid() = user_id);

-- 6. Policies for public.document_pages
drop policy if exists "Users can view own document pages" on public.document_pages;
create policy "Users can view own document pages"
  on public.document_pages for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own document pages" on public.document_pages;
create policy "Users can insert own document pages"
  on public.document_pages for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own document pages" on public.document_pages;
create policy "Users can update own document pages"
  on public.document_pages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own document pages" on public.document_pages;
create policy "Users can delete own document pages"
  on public.document_pages for delete
  using (auth.uid() = user_id);

-- 7. Private Storage Bucket "documents"
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

-- 8. Storage RLS Policies (User can only access files in folder named with their user_id)
drop policy if exists "Users can read own documents from storage" on storage.objects;
create policy "Users can read own documents from storage"
  on storage.objects for select
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload own documents to storage" on storage.objects;
create policy "Users can upload own documents to storage"
  on storage.objects for insert
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own documents in storage" on storage.objects;
create policy "Users can update own documents in storage"
  on storage.objects for update
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own documents from storage" on storage.objects;
create policy "Users can delete own documents from storage"
  on storage.objects for delete
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
