-- ==============================================================================
-- TutorBuddy AI — Step 8: ChatGPT-Style Multi-Conversations, Summaries & Feedback
-- ==============================================================================

-- 1. Persistent Chat Conversations Table (supports both document & general chats)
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

-- 2. Extend chat_messages for multi-conversation threads, feedback & OpenAI Responses tracking
alter table public.chat_messages alter column document_id drop not null;
alter table public.chat_messages add column if not exists conversation_id uuid references public.chat_conversations(id) on delete cascade;
alter table public.chat_messages add column if not exists feedback text check (feedback in ('up', 'down'));
alter table public.chat_messages add column if not exists model text;
alter table public.chat_messages add column if not exists response_id text;

-- 3. Indexes
create index if not exists idx_chat_conversations_user_recent
  on public.chat_conversations(user_id, last_message_at desc);

create index if not exists idx_chat_conversations_user_doc_recent
  on public.chat_conversations(user_id, document_id, last_message_at desc);

create index if not exists idx_chat_messages_conv_created
  on public.chat_messages(conversation_id, user_id, created_at asc);

-- 4. Enable Row Level Security (RLS)
alter table public.chat_conversations enable row level security;

-- 5. RLS Policies for chat_conversations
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

-- 6. Allow users to update their own chat messages (for feedback & regenerate)
drop policy if exists "Users can update own chat messages" on public.chat_messages;
create policy "Users can update own chat messages"
  on public.chat_messages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
