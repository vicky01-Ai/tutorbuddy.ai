# TutorBuddy AI — Bug Log

### Bug 1: create-next-app directory name restriction
- **What it was**: `create-next-app` failed due to directory name `AiBuddy 2` containing spaces and capital letters.
- **How found**: Execution of `create-next-app` in project root during Phase 1.
- **How fixed**: Scaffolded application in temporary URL-friendly directory and moved assets into `d:\AiBuddy 2`.

### Bug 2: Testing dependencies peer resolution
- **What it was**: `npm error ERESOLVE` during installation of vitest, @vitejs/plugin-react, and @testing-library/jest-dom due to peer dependency version bounds on `@types/node`.
- **How found**: Running Phase 1 npm install.
- **How fixed**: Installed with `--legacy-peer-deps` and installed `vite` and `@testing-library/dom` explicitly.

### Bug 3: `next lint` CLI behavior in Next.js 16
- **What it was**: In Next.js 16, `next lint` treated "lint" as a directory argument (`Invalid project directory provided: D:\AiBuddy 2\lint`).
- **How found**: Running `npm run lint:check`.
- **How fixed**: Updated `package.json` script to run `eslint .` directly.

### Bug 4: Synchronous setState in useEffect (`ThemeProvider.tsx`)
- **What it was**: ESLint `react-hooks/set-state-in-effect` error flagged `setTheme(resolved)` executed synchronously in `useEffect`.
- **How found**: Running ESLint.
- **How fixed**: Wrapped `setTheme(resolved)` in `requestAnimationFrame` to avoid cascading render warning while synchronizing theme.

### Bug 5: `OwlLogo` missing `style` prop
- **What it was**: TypeScript error TS2322 when passing `style={{ color: ... }}` to `OwlLogo`.
- **How found**: Running `npm run type:check`.
- **How fixed**: Added `style?: CSSProperties` to `OwlLogo` props definition and bound it to the SVG element.

### Bug 6: Zod 4 `ZodError.errors` deprecated / removed
- **What it was**: TypeScript error TS2339 stating property `errors` does not exist on `ZodError` in Zod 4.6.x.
- **How found**: Running `npm run type:check`.
- **How fixed**: Replaced `error.errors[0]` with `error.issues[0]` in `app/actions/auth.ts` and `tests/unit/auth-schemas.test.ts`.

### Bug 7: Playwright strict mode violation on `getByLabel('Password')`
- **What it was**: `getByLabel('Password')` matched both `<input id="password">` and `<button aria-label="Show password">`.
- **How found**: Running `npm run test:e2e`.
- **How fixed**: Added `{ exact: true }` option to `getByLabel('Password', { exact: true })`.

### Bug 8: Turbopack CSS warning on Tailwind v3 directives
- **What it was**: Turbopack CSS parser issued warnings for `@tailwind` / `@config` directives under Tailwind CSS v4.
- **How found**: WebServer logs during Playwright E2E run.
- **How fixed**: Used `@import "tailwindcss";` and native CSS custom properties in `app/globals.css`.

### Bug 9: Tailwind CSS v4 styling not applied (unstyled HTML elements)
- **What it was**: Pages rendered completely unstyled because Next.js 16 / Turbopack did not process Tailwind v4 without PostCSS configuration, and `tailwind.config.ts` tokens were ignored.
- **How found**: Visual verification by coordinator on http://localhost:3000/signup showing unstyled native inputs and huge SVG logo.
- **How fixed**: Switched to stable `tailwindcss@^3.4.17` with `postcss` and `autoprefixer`. Removed `@tailwindcss/turbopack`. Created `postcss.config.mjs`, configured standard `@tailwind base; @tailwind components; @tailwind utilities;` in `app/globals.css`, and confirmed design tokens in `tailwind.config.ts`. Verified styling via Playwright screenshot generation and test suites.

### Bug 10: Filename traversal regex left consecutive dots
- **What it was**: `validateDocumentFile` stripped directory separators `/` and `\` from `../../etc/passwd<script>.pdf`, leaving `....etcpasswdscript.pdf` which still contained `..`.
- **How found**: Unit test `tests/unit/file-validation.test.ts`.
- **How fixed**: Updated `validateDocumentFile` to use `path.basename` to extract base filename and added `.replace(/\.{2,}/g, '.')` to strip consecutive dots.

### Bug 11: Playwright skipped test condition in `documents.spec.ts`
- **What it was**: `documents.spec.ts` evaluated `process.env.NEXT_PUBLIC_SUPABASE_URL` which was undefined in the test process runner, causing `!undefined` to evaluate to `true` and attempting live signup without credentials.
- **How found**: Running `npm run test:e2e`.
- **How fixed**: Added `.env.local` reader using `fs.readFileSync` matching `auth.spec.ts`, and moved `test.skip(!isRealSupabase)` into the test body.

### Bug 12: Phosphor icons context error in Next.js Server Components
- **What it was**: Production build `npm run build` failed during page data collection on `/chat` with `TypeError: (0 , b.createContext) is not a function` because `@phosphor-icons/react` imports React Context which is disallowed in Server Components without `'use client'`.
- **How found**: Running `npm run build`.
- **How fixed**: Converted `app/(app)/chat/page.tsx` and `app/(app)/quiz/page.tsx` to client components with `'use client'`, using `useSearchParams` inside `<Suspense>` boundaries.

### Bug 13: `UploadModal` variable hoisting violation in ESLint
- **What it was**: `startUpload` was referenced in `handleFiles` before its declaration, triggering `react-hooks/immutability` ESLint error.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Declared `startUpload` before `handleFiles` and wrapped in `useCallback`.

### Bug 14: Cascading render warning in `DocumentProvider.tsx`
- **What it was**: ESLint `react-hooks/set-state-in-effect` flagged `setCurrentDocIdState` called directly inside `useEffect`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Wrapped `setCurrentDocIdState` updates inside `requestAnimationFrame`.

### Bug 15: Vercel AI SDK `LanguageModelV1` type export change
- **What it was**: TypeScript TS2724 error: `"ai"` has no exported member named `LanguageModelV1`.
- **How found**: Running `npm run type:check`.
- **How fixed**: Updated import in `lib/ai/provider.ts` to use `import type { LanguageModel } from 'ai'`.

### Bug 16: Vercel AI SDK StreamText response method
- **What it was**: TypeScript TS2551 error: `toDataStreamResponse` does not exist on `StreamTextResult`.
- **How found**: Running `npm run type:check`.
- **How fixed**: Used `result.toTextStreamResponse()` in `app/api/chat/route.ts`.

### Bug 17: React 19 pure render violation with `Math.random`
- **What it was**: ESLint flagged `Math.random()` in `ChatPanel.tsx` with `react-hooks/purity` error.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Created safe `generateId()` utility function using `crypto.randomUUID()`.

### Bug 18: Stream chunk accumulator immutability warning
- **What it was**: Modifying string variable across loop iterations in component scope triggered `react-hooks/immutability`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Maintained a local string buffer inside the streaming async reader loop and updated state via immutable `setMessages`.

### Bug 19: Synchronous page state update on citation click
- **What it was**: `setCurrentPage(targetPage)` called directly inside `useEffect` in `DocumentViewer.tsx` triggered `react-hooks/set-state-in-effect`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Wrapped `setCurrentPage(targetPage)` update in `requestAnimationFrame`.

### Bug 20: Synchronous fetch triggers cascading render in QuizArena and FlashcardDeck
- **What it was**: Calling `fetchWeakTopics` in `QuizArena.tsx` and `fetchFlashcards` in `FlashcardDeck.tsx` directly inside `useEffect` triggered ESLint `react-hooks/set-state-in-effect`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Wrapped both fetch invocations in `requestAnimationFrame` with cleanup callbacks returning `cancelAnimationFrame(raf)`.

### Bug 21: Explicit `any` in difficulty and question count select handlers
- **What it was**: Type casting `as any` in difficulty and question count `<select>` elements in `QuizArena.tsx` and `FlashcardDeck.tsx` caused `@typescript-eslint/no-explicit-any` ESLint errors.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Replaced with strict union types: `as 'easy' | 'medium' | 'hard'` and `as 5 | 10 | 15`.

### Bug 22: Unused variables and untested flashcard Zod schemas
- **What it was**: `NotePencil` was imported but unused in `FlashcardDeck.tsx`, and flashcard schemas were imported without test assertions in `quiz-schemas.test.ts`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Removed unused icon import, wired `isLoading` state to feedback UI, and added unit tests covering flashcard schema validation rules and size limits.

### Bug 23: Explicit `any` in notes mapper and API routes
- **What it was**: ESLint flagged `row: any` in `app/(app)/notes/page.tsx` and `app/api/notes/route.ts` with `@typescript-eslint/no-explicit-any`.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Created and exported strongly typed `NoteDbRow` interface in `lib/schemas/note.ts` and updated mapping functions to eliminate all `any` usages.

### Bug 24: Unused Phosphor icon in NotesManager
- **What it was**: `Funnel` icon was imported into `components/notes/NotesManager.tsx` but not rendered.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Removed `Funnel` from the import list.

### Bug 25: AI Provider export mismatch in study-tools-generator
- **What it was**: TypeScript TS2305 error: `getAiModel` was imported from `@/lib/ai/provider` instead of `getLLMModel`.
- **How found**: Running `npm run type:check`.
- **How fixed**: Updated import to `getLLMModel` and consumed `llm.model` across all study tools generator functions.

### Bug 26: `prefer-const` ESLint violation in streak calculator
- **What it was**: ESLint flagged `let checkDate = new Date(...)` in `lib/dashboard/streak.ts` as never reassigned.
- **How found**: Running `npm run lint:check`.
- **How fixed**: Changed `let checkDate` to `const checkDate`.

### Bug 27: `react-hooks/set-state-in-effect` in `Hero3DScene.tsx`
- **What it was**: Calling `setReducedMotion` and `setHasWebGL` synchronously within `useEffect` during initial render in React 19 triggered ESLint and Next.js compiler warnings.
- **How found**: `npm run lint:check` caught synchronous setState in effect.
- **How fixed**: Initialized state values using lazy state initializers (`useState(() => window.matchMedia(...).matches)`) and guarded context probe with `requestAnimationFrame`.

### Bug 28: Playwright Strict Mode Violation in `tests/e2e/landing.spec.ts`
- **What it was**: `page.getByRole('link', { name: /Start Studying Free/i })` resolved to two matching anchor tags: the Hero section CTA and the Pricing tier CTA.
- **How found**: `npx playwright test tests/e2e/landing.spec.ts` failed on test 1.
- **How fixed**: Updated locator in `tests/e2e/landing.spec.ts` to `page.getByRole('link', { name: /Start Studying Free/i }).first()`.

### Bug 29: Playwright Strict Mode Collision with Next.js Route Announcer
- **What it was**: Next.js automatically injects `<div role="alert" id="__next-route-announcer__">` into the DOM for accessibility, causing `getByRole('alert')` to resolve to 2 elements when our custom alert was displayed.
- **How found**: `tests/e2e/ui-theme.spec.ts` strict mode violation.
- **How fixed**: Targeted alerts using `page.getByText(...)` and unique text matcher patterns.

### Bug 30: Permissions-Policy Blocked Microphone Web Speech Input
- **What it was**: `Permissions-Policy: camera=(), microphone=(), geolocation=()` prevented browser microphone access required for the Voice/Mic chat input feature.
- **How found**: Security header audit in Step 8.
- **How fixed**: Changed policy to `camera=(), microphone=(self), geolocation=()` in `next.config.ts`.

### Bug 31: Missing HSTS Header in Security Configuration
- **What it was**: `Strict-Transport-Security` header was missing from `next.config.ts`.
- **How found**: Automated security audit in `tests/e2e/security.spec.ts`.
- **How fixed**: Added `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.

### Bug 32: Playwright Environment Variable Resolution in E2E Runner
- **What it was**: In standalone Playwright execution, `process.env.NEXT_PUBLIC_SUPABASE_URL` was undefined in the test process unless explicitly read from `.env.local`, causing `isRealSupabase` to mis-evaluate.
- **How found**: `tests/e2e/full-journey.spec.ts` skipped check failure.
- **How fixed**: Synchronized `.env.local` parsing logic using `fs.readFileSync` matching `documents.spec.ts`.

### Bug 33: Signup "Could not create account" Root Cause & Trigger Resilience
- **What it was**: Submitting `/signup` returned *"Could not create account. Please try again."* because `NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co` in `.env.local` causes Node.js DNS/network resolution to fail (`[AUTH_SIGNUP_ERROR] { message: 'fetch failed', status: 0 }`). Additionally, the `001_profiles.sql` trigger lacked `on conflict` handling, explicit `INSERT` RLS policy, and exception isolation, risking PostgreSQL transaction aborts (`"Database error saving new user"`).
- **How found**: Added server error logger in `app/actions/auth.ts` and submitted test account (`test1@example.com`, `Tutor1234`) via Browser Agent.
- **How fixed**:
  1. Added safe terminal logging in `app/actions/auth.ts` for `error.message`, `error.status`, and `error.code` (strictly zero passwords or tokens logged).
  2. Hardened `supabase/migrations/001_profiles.sql` with fallback `'Student'` for empty names, `on conflict (id) do update`, explicit `INSERT` policy, and an `exception when others then` fail-safe block.
  3. Added support for `data.user && !data.session` in `signup` and UI to inform user if Supabase email confirmation is required.

### Bug 34: Next.js Turbopack Fake Worker Failure on Server-Side PDF Parsing
- **What it was**: Uploading a PDF failed with: *"Failed to parse document: Setting up fake worker failed: Cannot find module '...\.next\dev\server\chunks\pdf.worker.mjs' imported from '...\1_uc_pdfjs-dist_legacy_build_pdf_mjs_...js'"*. `pdf-parse` / `pdfjs-dist` attempted to dynamically resolve `pdf.worker.mjs` within server chunks, which does not exist in Turbopack's bundled output.
- **How found**: User attempted uploading a PDF document on `/documents`.
- **How fixed**:
  1. Migrated server-side PDF extraction from `pdf-parse` to `unpdf`, a modern standalone engine designed for Node.js / serverless that extracts text page-by-page without web workers.
  2. Configured `serverExternalPackages: ['unpdf', 'pdfjs-dist']` in `next.config.ts`.
  3. Kept viewer code cleanly isolated on the client side while server extraction runs exclusively in `lib/parsers/document-parser.ts`.
  4. Verified page extraction for multi-page PDFs, special character names (`Module_1_DA&DV.pdf`), large PDFs (~15MB), DOCX, and TXT files.

### Bug 35: Storage Bucket Not Found on Document Upload
- **What it was**: Document upload failed with *"Failed to upload document to storage: Bucket not found"* because the Supabase storage bucket `documents` and associated tables (`public.documents`, `public.document_pages`) were not initialized in the remote Supabase project.
- **How found**: User encountered `Bucket not found` on uploading a document.
- **How fixed**:
  1. Audited storage upload code in `app/api/documents/upload/route.ts` and confirmed path format: strictly `{user_id}/{random_uuid}.{ext}`.
  2. Created focused migration `supabase/migrations/003_storage_bucket.sql` creating private bucket `documents` (`public = false`, 20MB limit) and strict folder-scoped RLS policies on `storage.objects` (`(storage.foldername(name))[1] = auth.uid()::text`).
  3. Added unit tests in `tests/unit/storage-security.test.ts` and e2e tests in `tests/e2e/storage-isolation.spec.ts`.

### Bug 38: Gemini 2.0 Flash Deprecated by API
- **What it was**: Calls to Google Gemini failed with error: `This model models/gemini-2.0-flash is no longer available. Please update your code to use models/gemini-3.8-flash / gemini-3.5-flash-lite`.
- **How found**: Smoke test execution using `GEMINI_API_KEY`.
- **How fixed**: Updated `lib/ai/provider.ts` to use `gemini-3.5-flash-lite`, which is active, supported, and responsive in live testing.

### Bug 39: Deprecated Chat Strict Refusal Rule Migrated to Document-First Hybrid Architecture
- **What it was**: Old chat system prompt strictly answered solely from documents and returned hard refusal for out-of-document topics.
- **How found**: Architectural specification update to Document-First Hybrid teaching.
- **How fixed**:
  1. Updated `AGENTS.md` and `SPEC.md` to reflect the Document-First Hybrid specification.
  2. Implemented `analyzeQueryRelevance` in `lib/ai/prompts.ts` returning `DOCUMENT_MATCH: full / partial / none` and relevant pages.
  3. Structured 3 cases in system prompt:
     - Case 1: Grounded in document with `[p. N]` citations + `### Aur asaan bhasha me` section. Badge: `📄 Document se` (green).
     - Case 2: Document citations first + `### Bahar ke gyaan se baaki jaankari:` section for external concepts. Badge: `📄+💡 Document + extra explanation` (blue).
     - Case 3: First line: *"Ye topic aapke document me nahi mila, isliye general knowledge se samjha raha hoon:"*, zero citations, Sources cited bar hidden. Badge: `💡 General knowledge se` (yellow/orange).
  4. Updated `ChatPanel.tsx` with dynamic badges, hybrid welcome greeting, and note saving with badge metadata.
  5. Updated `NotesManager.tsx` to parse and render badge tags on saved notes.
  6. Generated 45-page `Module_1_DA&DV.pdf` fixture for multi-page citation verification.
  7. Added unit tests in `tests/unit/ai-prompts.test.ts` and `tests/unit/chat-panel.test.tsx` (100% pass) and live Gemini smoke test `scripts/smoke-hybrid.js` (100% pass).





