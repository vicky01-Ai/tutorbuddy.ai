-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Create profiles table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  xp integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.profiles enable row level security;

-- Drop existing policies if any
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;

-- Policy: users can read their own profile
create policy "Users can view own profile"
  on public.profiles
  for select
  using (auth.uid() = id);

-- Policy: users can insert their own profile
create policy "Users can insert own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id);

-- Policy: users can update their own profile
create policy "Users can update own profile"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Robust trigger function to create profile on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  user_name text;
begin
  -- Safely extract display_name from metadata or email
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
  -- Fail-safe: log warning but never block user registration in auth.users
  raise warning 'handle_new_user trigger warning for user %: %', new.id, sqlerrm;
  return new;
end;
$$;

-- Trigger: fire after user is created in auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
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

-- 7. Private Storage Bucket "documents" (STRICTLY PRIVATE)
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

-- 8. Storage RLS Policies
-- Note: storage.objects already has RLS enabled by default in Supabase.
-- Running "alter table storage.objects enable row level security" causes ERROR 42501
-- because storage.objects is owned by supabase_storage_admin.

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
-- ==============================================================================
-- TutorBuddy AI — Step 3: Chat, Highlights & AI Rate Limiting Migration
-- ==============================================================================

-- 1. Document Highlights Table
create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null check (page_number > 0),
  text text not null,
  color text not null check (color in ('yellow', 'green', 'blue', 'pink', 'purple', 'orange')),
  rects jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Chat Messages Table
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Daily AI Usage Tracking Table (Per-user rate limit)
create table if not exists public.daily_ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  query_count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, usage_date)
);

-- 4. Indexes for fast retrieval
create index if not exists idx_highlights_doc_user on public.highlights(document_id, user_id);
create index if not exists idx_highlights_doc_page on public.highlights(document_id, page_number);
create index if not exists idx_chat_messages_doc_user on public.chat_messages(document_id, user_id, created_at asc);
create index if not exists idx_daily_ai_usage_user_date on public.daily_ai_usage(user_id, usage_date);

-- 5. Enable Row Level Security (RLS)
alter table public.highlights enable row level security;
alter table public.chat_messages enable row level security;
alter table public.daily_ai_usage enable row level security;

-- 6. Highlights Policies
drop policy if exists "Users can view own highlights" on public.highlights;
create policy "Users can view own highlights"
  on public.highlights for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own highlights" on public.highlights;
create policy "Users can insert own highlights"
  on public.highlights for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own highlights" on public.highlights;
create policy "Users can update own highlights"
  on public.highlights for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own highlights" on public.highlights;
create policy "Users can delete own highlights"
  on public.highlights for delete
  using (auth.uid() = user_id);

-- 7. Chat Messages Policies
drop policy if exists "Users can view own chat messages" on public.chat_messages;
create policy "Users can view own chat messages"
  on public.chat_messages for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own chat messages" on public.chat_messages;
create policy "Users can insert own chat messages"
  on public.chat_messages for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own chat messages" on public.chat_messages;
create policy "Users can delete own chat messages"
  on public.chat_messages for delete
  using (auth.uid() = user_id);

-- 8. Daily AI Usage Policies
drop policy if exists "Users can view own daily usage" on public.daily_ai_usage;
create policy "Users can view own daily usage"
  on public.daily_ai_usage for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update own daily usage" on public.daily_ai_usage;
create policy "Users can update own daily usage"
  on public.daily_ai_usage for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can modify own daily usage" on public.daily_ai_usage;
create policy "Users can modify own daily usage"
  on public.daily_ai_usage for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
-- ==============================================================================
-- TutorBuddy AI — Step 4: Quizzes, Quiz Attempts, Flashcards & Spaced Repetition
-- ==============================================================================

-- 1. Quizzes Table
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Quiz Attempts Table
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score integer not null default 0,
  total_questions integer not null default 0,
  answers jsonb not null default '[]'::jsonb,
  xp_earned integer not null default 0,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 3. Flashcards Table with Spaced Repetition fields
create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  front_question text not null,
  back_answer text not null,
  topic text not null default 'General',
  source_page integer not null default 1,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')) default 'medium',
  rating text check (rating in ('needs_review', 'partially_knew', 'knew_it')),
  interval_days integer not null default 1,
  review_count integer not null default 0,
  next_due timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Indexes for fast retrieval
create index if not exists idx_quizzes_doc_user on public.quizzes(document_id, user_id);
create index if not exists idx_quiz_attempts_doc_user on public.quiz_attempts(document_id, user_id);
create index if not exists idx_flashcards_doc_user on public.flashcards(document_id, user_id);
create index if not exists idx_flashcards_next_due on public.flashcards(user_id, next_due);

-- 5. Enable Row Level Security (RLS)
alter table public.quizzes enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.flashcards enable row level security;

-- 6. Quizzes Policies
drop policy if exists "Users can view own quizzes" on public.quizzes;
create policy "Users can view own quizzes"
  on public.quizzes for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own quizzes" on public.quizzes;
create policy "Users can insert own quizzes"
  on public.quizzes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own quizzes" on public.quizzes;
create policy "Users can delete own quizzes"
  on public.quizzes for delete
  using (auth.uid() = user_id);

-- 7. Quiz Attempts Policies
drop policy if exists "Users can view own quiz attempts" on public.quiz_attempts;
create policy "Users can view own quiz attempts"
  on public.quiz_attempts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own quiz attempts" on public.quiz_attempts;
create policy "Users can insert own quiz attempts"
  on public.quiz_attempts for insert
  with check (auth.uid() = user_id);

-- 8. Flashcards Policies
drop policy if exists "Users can view own flashcards" on public.flashcards;
create policy "Users can view own flashcards"
  on public.flashcards for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own flashcards" on public.flashcards;
create policy "Users can insert own flashcards"
  on public.flashcards for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own flashcards" on public.flashcards;
create policy "Users can update own flashcards"
  on public.flashcards for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own flashcards" on public.flashcards;
create policy "Users can delete own flashcards"
  on public.flashcards for delete
  using (auth.uid() = user_id);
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
-- ==============================================================================
-- TutorBuddy AI — Step 6: Dashboard, Study Activity & Study Tools Migration
-- ==============================================================================

-- 1. Study Activity Table (Tracks daily study consistency, duration, pages, and XP)
create table if not exists public.study_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null default current_date,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  pages_studied integer not null default 0 check (pages_studied >= 0),
  xp_earned integer not null default 0 check (xp_earned >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, activity_date)
);

-- 2. Study Tools Saved Content (Summaries, Mindmaps, Exam Plans)
create table if not exists public.study_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  tool_type text not null check (tool_type in ('summary', 'mindmap', 'plan')),
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, document_id, tool_type)
);

-- 3. Indexes for fast dashboard and tools queries
create index if not exists idx_study_activity_user_date on public.study_activity(user_id, activity_date desc);
create index if not exists idx_study_summaries_user_doc on public.study_summaries(user_id, document_id, tool_type);

-- 4. Enable Row Level Security (RLS)
alter table public.study_activity enable row level security;
alter table public.study_summaries enable row level security;

-- 5. Study Activity Policies (Strict User Isolation)
drop policy if exists "Users can view own study activity" on public.study_activity;
create policy "Users can view own study activity"
  on public.study_activity for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study activity" on public.study_activity;
create policy "Users can insert own study activity"
  on public.study_activity for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own study activity" on public.study_activity;
create policy "Users can update own study activity"
  on public.study_activity for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own study activity" on public.study_activity;
create policy "Users can delete own study activity"
  on public.study_activity for delete
  using (auth.uid() = user_id);

-- 6. Study Summaries Policies
drop policy if exists "Users can view own study summaries" on public.study_summaries;
create policy "Users can view own study summaries"
  on public.study_summaries for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study summaries" on public.study_summaries;
create policy "Users can insert own study summaries"
  on public.study_summaries for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own study summaries" on public.study_summaries;
create policy "Users can update own study summaries"
  on public.study_summaries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own study summaries" on public.study_summaries;
create policy "Users can delete own study summaries"
  on public.study_summaries for delete
  using (auth.uid() = user_id);

-- ==============================================================================
-- TutorBuddy AI — Step 8: ChatGPT-Style Multi-Conversations, Summaries & Feedback
-- ==============================================================================

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  title text not null default 'New Chat',
  summary text not null default '',
  summarized_up_to integer not null default 0,
  message_count integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chat_messages alter column document_id drop not null;
alter table public.chat_messages add column if not exists conversation_id uuid references public.chat_conversations(id) on delete cascade;
alter table public.chat_messages add column if not exists feedback text check (feedback in ('up', 'down'));
alter table public.chat_messages add column if not exists model text;
alter table public.chat_messages add column if not exists response_id text;

create index if not exists idx_chat_conversations_user_recent
  on public.chat_conversations(user_id, last_message_at desc);

create index if not exists idx_chat_conversations_user_doc_recent
  on public.chat_conversations(user_id, document_id, last_message_at desc);

create index if not exists idx_chat_messages_conv_created
  on public.chat_messages(conversation_id, user_id, created_at asc);

alter table public.chat_conversations enable row level security;

drop policy if exists "Users can view own chat conversations" on public.chat_conversations;
create policy "Users can view own chat conversations"
  on public.chat_conversations for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own chat conversations" on public.chat_conversations;
create policy "Users can insert own chat conversations"
  on public.chat_conversations for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own chat conversations" on public.chat_conversations;
create policy "Users can update own chat conversations"
  on public.chat_conversations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own chat conversations" on public.chat_conversations;
create policy "Users can delete own chat conversations"
  on public.chat_conversations for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can update own chat messages" on public.chat_messages;
create policy "Users can update own chat messages"
  on public.chat_messages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ==============================================================================
-- TutorBuddy AI — Step 8: ChatGPT-Style Multi-Conversations, Summaries & Feedback
-- ==============================================================================

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  title text not null default 'New Chat',
  summary text not null default '',
  summarized_up_to integer not null default 0,
  message_count integer not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chat_messages alter column document_id drop not null;
alter table public.chat_messages add column if not exists conversation_id uuid references public.chat_conversations(id) on delete cascade;
alter table public.chat_messages add column if not exists feedback text check (feedback in ('up', 'down'));
alter table public.chat_messages add column if not exists model text;
alter table public.chat_messages add column if not exists response_id text;

create index if not exists idx_chat_conversations_user_recent
  on public.chat_conversations(user_id, last_message_at desc);

create index if not exists idx_chat_conversations_user_doc_recent
  on public.chat_conversations(user_id, document_id, last_message_at desc);

create index if not exists idx_chat_messages_conv_created
  on public.chat_messages(conversation_id, user_id, created_at asc);

alter table public.chat_conversations enable row level security;

drop policy if exists "Users can view own chat conversations" on public.chat_conversations;
create policy "Users can view own chat conversations"
  on public.chat_conversations for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own chat conversations" on public.chat_conversations;
create policy "Users can insert own chat conversations"
  on public.chat_conversations for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own chat conversations" on public.chat_conversations;
create policy "Users can update own chat conversations"
  on public.chat_conversations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own chat conversations" on public.chat_conversations;
create policy "Users can delete own chat conversations"
  on public.chat_conversations for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can update own chat messages" on public.chat_messages;
create policy "Users can update own chat messages"
  on public.chat_messages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ==============================================================================
-- TutorBuddy AI — Step 9: PDF Intelligence (Semantic Chunks, Embeddings & Chapters)
-- ==============================================================================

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

create index if not exists idx_document_chunks_doc_user
  on public.document_chunks(document_id, user_id, page_number);

create index if not exists idx_document_chapters_doc_user
  on public.document_chapters(document_id, user_id, chapter_index);

alter table public.document_chunks enable row level security;
alter table public.document_chapters enable row level security;

drop policy if exists "Users can view own document chunks" on public.document_chunks;
create policy "Users can view own document chunks" on public.document_chunks for select using (auth.uid() = user_id);
drop policy if exists "Users can insert own document chunks" on public.document_chunks;
create policy "Users can insert own document chunks" on public.document_chunks for insert with check (auth.uid() = user_id);
drop policy if exists "Users can delete own document chunks" on public.document_chunks;
create policy "Users can delete own document chunks" on public.document_chunks for delete using (auth.uid() = user_id);

drop policy if exists "Users can view own document chapters" on public.document_chapters;
create policy "Users can view own document chapters" on public.document_chapters for select using (auth.uid() = user_id);
drop policy if exists "Users can insert own document chapters" on public.document_chapters;
create policy "Users can insert own document chapters" on public.document_chapters for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update own document chapters" on public.document_chapters;
create policy "Users can update own document chapters" on public.document_chapters for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete own document chapters" on public.document_chapters;
create policy "Users can delete own document chapters" on public.document_chapters for delete using (auth.uid() = user_id);

notify pgrst, 'reload schema';
