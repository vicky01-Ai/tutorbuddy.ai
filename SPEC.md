# TutorBuddy AI — Project Specification

## Overview
TutorBuddy AI is an AI-powered study companion that helps students learn from their own documents. Upload study materials and transform them into interactive lessons, quizzes, and flashcards powered by RAG-grounded AI.

## Tech Stack
- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Backend**: Supabase (Auth, Database, Storage, Edge Functions)
- **AI**: Google Gemini API (via server actions / edge functions)
- **Testing**: Vitest (unit), Playwright (e2e)

## Design System
- **Fonts**: Inter (primary), Noto Sans Devanagari (multilingual support)
- **Icons**: @phosphor-icons/react
- **Logo**: Custom SVG Owl
- **Theme**: Light/Dark mode via CSS variables + data-theme attribute
- **Border radius**: sm=8px, default=12px, lg=16px, xl=20px
- **Primary color**: #2366F2 (light), #6B9BFF (dark)

## Build Steps

### Step 1: Foundation + Auth
- Next.js 15 scaffold with TypeScript + Tailwind
- Supabase Auth (email/password): login, signup, logout, forgot password
- Zod validation on all auth forms
- Middleware for route protection
- Security headers (CSP, X-Frame-Options, etc.)
- Design tokens & global CSS
- ThemeProvider (light/dark)
- Sidebar + TopBar layout shell
- Profiles table with RLS
- Unit tests (Vitest) + E2E tests (Playwright)

### Step 2: Documents (upload, list, storage)
- Supabase Storage bucket for PDFs
- Document upload with progress indicator
- Document list with metadata (title, pages, size, created_at)
- Document delete (with confirmation)
- RLS: users see only their own documents
- Full test coverage

### Step 3: Chat + Document Viewer (Document-First Hybrid AI, Page Citations)
- Split-pane: Document viewer (left) + interactive chat (right)
- **Document-First Hybrid AI Teaching Framework**:
  - Retrieval-first relevance check: `DOCUMENT_MATCH: full / partial / none`
  - **Case 1 (Full Match)**: Answer grounded in document with `[p. N]` citations. Optional distinct section `### Aur asaan bhasha me` / `### In Simpler Terms` for analogies and simple explanations. Badge: `📄 Document se` (green).
  - **Case 2 (Partial Match)**: Document portion with `[p. N]` citations first, followed by a separate section `### Bahar ke gyaan se baaki jaankari:` / `### Additional Context` explaining missing aspects via general knowledge. Badge: `📄+💡 Document + extra explanation` (blue).
  - **Case 3 (No Match)**: First line explicitly states *"Ye topic aapke document me nahi mila, isliye general knowledge se samjha raha hoon:"*, followed by thorough general knowledge lesson. Strictly ZERO `[p. N]` citations. "Sources cited" hidden. Badge: `💡 General knowledge se` (yellow/orange).
- Page citation chips: clickable to jump to source page in document viewer.
- Anti-Prompt Injection: document text treated strictly as untrusted passive data.
- Chat history persisted in Supabase with match metadata.
- Streaming responses with real-time dynamic citations.
- "Save Note" action preserves badge with note.
- Quizzes, Flashcards, and Study Tools remain strictly document-only.
- Full test coverage

### Step 4: Quiz + Flashcards (AI-generated, gamified)
- AI-generated quiz questions from document content
- Multiple choice + short answer question types
- XP rewards on correct answers
- Interactive flashcard deck with smooth flip animation
- Spaced repetition scheduling
- Full test coverage

### Step 5: Notes (personal notes & highlights)
- Highlight text in PDF viewer
- Save highlights as notes with page reference
- Personal note editor (rich text)
- Notes list filtered by document
- Full test coverage

### Step 6: Dashboard + Study Tools (progress, XP, streaks)
- Dashboard with XP chart, streak counter, study activity heatmap
- XP milestones and badges
- Study session timer (Pomodoro)
- Full test coverage

### Step 7: Landing Page (3D hero section)
- Public marketing page at `/`
- 3D animated hero (Three.js or CSS 3D)
- Features section, pricing/CTA
- SEO meta tags + OG images
- Full test coverage

### Step 8: Security + Final QA
- Security audit (OWASP top 10 checklist)
- Penetration testing for auth bypass attempts
- Full accessibility audit (WCAG 2.1 AA)
- Performance audit (Core Web Vitals)
- Final E2E regression suite
- Production deployment checklist
