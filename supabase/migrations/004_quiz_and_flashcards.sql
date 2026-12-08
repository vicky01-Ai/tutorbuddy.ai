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
