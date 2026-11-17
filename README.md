# TutorBuddy AI — The Intelligent AI Classroom for Your Study Materials

TutorBuddy AI transforms student textbooks, lecture slides, and notes (PDF, DOCX, TXT) into an interactive personal classroom. The AI tutor provides patient, step-by-step grounded explanations with clickable page citations (`[p. N]`), auto-generates 4-option quizzes with explanations, creates SuperMemo spaced repetition flashcards, tracks notes with 6-color highlights, and calculates real study activity and topic mastery analytics.

---

## Tech Stack
- **Framework**: Next.js 16 (App Router, Turbopack, React 19)
- **Language**: TypeScript Strict Mode
- **Styling**: Tailwind CSS v3 + CSS Variables (Light & Dark data-theme)
- **Backend & Auth**: Supabase (@supabase/ssr, PostgreSQL with RLS, Private Storage)
- **AI Tutoring Engine**: Vercel AI SDK (Gemini / Anthropic provider agnostic)
- **Document Parsing**: Serverless-native `unpdf` (worker-free page text extraction) + `mammoth` (DOCX)
- **Validation**: Strict Zod schemas on all inputs and AI JSON responses
- **Testing**: Vitest (Unit) + Playwright (End-to-End browser QA)

---

## Getting Started

### 1. Clone & Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create `.env.local` in the project root:
```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-public-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

LLM_PROVIDER=gemini
GEMINI_API_KEY=<your-gemini-api-key>
ANTHROPIC_API_KEY=
AI_DAILY_QUERY_LIMIT=50
```

### 3. Database & Storage Setup (Supabase)
In your [Supabase Dashboard](https://supabase.com/dashboard) -> **SQL Editor**, run the database migrations in order, or run the compiled [ALL_MIGRATIONS.sql](file:///d:/AiBuddy%202/supabase/migrations/ALL_MIGRATIONS.sql):

1. `supabase/migrations/001_profiles.sql`: User profile table, fail-safe trigger, and RLS policies.
2. `supabase/migrations/002_documents.sql`: Documents, document pages, private storage bucket, and folder-level storage RLS.
3. `supabase/migrations/003_chat_and_highlights.sql`: Chat messages, highlights, and daily AI rate limiting.
4. `supabase/migrations/004_quiz_and_flashcards.sql`: Quizzes, attempts history, and spaced repetition flashcards.
5. `supabase/migrations/005_notes.sql`: Multi-source personal notes and document cascading deletion.
6. `supabase/migrations/006_dashboard_and_tools.sql`: Study activity heatmap, streaks, and study summaries.

*(Alternatively, run `supabase/migrations/ALL_MIGRATIONS.sql` to execute all 6 migrations in a single query).*

> **Tip**: In Supabase Dashboard -> **Authentication** -> **Providers** -> **Email**, toggle **"Confirm email" OFF** during local development to allow instant signups without email verification delay.

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Testing & Quality Assurance

- **Run Unit Tests**:
  ```bash
  npm run test:unit
  ```
- **Run Playwright E2E Tests**:
  ```bash
  npm run test:e2e
  ```
- **Type Check**:
  ```bash
  npm run type:check
  ```
- **Lint Check**:
  ```bash
  npm run lint:check
  ```
- **Production Build**:
  ```bash
  npm run build
  ```

---

## Security Architecture
See [SECURITY.md](file:///d:/AiBuddy%202/SECURITY.md) for full details on:
- Multi-tenant isolation via PostgreSQL Row Level Security (RLS) on all tables
- Folder-scoped storage isolation (`auth.uid() = (storage.foldername(name))[1]`)
- SSR cookie session protection
- Triple-verified file upload validation (extension, MIME, magic-bytes, 20MB limit)
- XSS prevention (zero `dangerouslySetInnerHTML`)
- AI prompt injection delimiters and strict document-grounded constraint
- HTTP Security Headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options)
