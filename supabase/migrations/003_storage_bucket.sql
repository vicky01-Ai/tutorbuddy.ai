-- ====================================================================
-- TutorBuddy AI — Migration: Storage Bucket, Documents & Profiles
-- Bucket: "documents" (STRICTLY PRIVATE, NO PUBLIC ACCESS)
-- Access Rule: Only authenticated users can access their own folder:
--              {auth.uid()}/{random_filename}.{ext}
-- ====================================================================

-- 0. Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Ensure public.profiles table & trigger exist
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  xp integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  user_name text;
begin
  user_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Student'
  );

  insert into public.profiles (id, display_name)
  values (new.id, user_name)
  on conflict (id) do update
    set display_name = excluded.display_name,
        updated_at = now();

  return new;
exception when others then
  raise warning 'handle_new_user trigger warning for user %: %', new.id, sqlerrm;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Ensure public.documents table exists
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('pdf', 'docx', 'txt')),
  size integer not null default 0,
  storage_path text not null,
  page_count integer not null default 1,
  studied_pages integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.documents enable row level security;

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

-- 3. Ensure public.document_pages table exists
create table if not exists public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null,
  content text not null default '',
  created_at timestamptz not null default now()
);

alter table public.document_pages enable row level security;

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

-- 4. Create Private Storage Bucket "documents" (STRICTLY PRIVATE)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  20971520, -- 20 MB limit
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ];

-- 5. Storage RLS Policies
-- Note: storage.objects already has RLS enabled by default in Supabase.
-- Running "alter table storage.objects enable row level security" causes ERROR 42501
-- because storage.objects is owned by supabase_storage_admin.

-- Drop any existing policies to prevent conflicts
drop policy if exists "Users can read own documents from storage" on storage.objects;
drop policy if exists "Users can view and download own documents from storage" on storage.objects;
drop policy if exists "Users can upload own documents to storage" on storage.objects;
drop policy if exists "Users can update own documents in storage" on storage.objects;
drop policy if exists "Users can delete own documents from storage" on storage.objects;

-- Policy: Read/Download — only user's own folder {auth.uid()}
create policy "Users can view and download own documents from storage"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      name like (auth.uid()::text || '/%')
    )
  );

-- Policy: Upload — only into user's own folder {auth.uid()}
create policy "Users can upload own documents to storage"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      name like (auth.uid()::text || '/%')
    )
  );

-- Policy: Update — only inside user's own folder {auth.uid()}
create policy "Users can update own documents in storage"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      name like (auth.uid()::text || '/%')
    )
  );

-- Policy: Delete — only inside user's own folder {auth.uid()}
create policy "Users can delete own documents from storage"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'documents' and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      name like (auth.uid()::text || '/%')
    )
  );
