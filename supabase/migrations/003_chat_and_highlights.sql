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
