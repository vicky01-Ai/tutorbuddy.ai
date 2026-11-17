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
