# TutorBuddy AI — Agent Rules (Always On)

## Development Workflow
- One step at a time. After each step: run lint, typecheck, unit tests, Playwright e2e. Fix root cause if anything fails. Never say "done" without all tests green.
- BROWSER TESTING: Run dev server, open http://localhost:3000 via browser agent, click buttons like a real user, capture screenshots/recordings as artifacts. Check console errors.
- Log every bug in BUGS.md: what it was, how found, how fixed.

## Data & Security
- NO FAKE DATA: No hardcoded document IDs, demo users, or mock data in app code.
- NO AUTH BYPASS: No ?test_auth=true or secret routes. Tests use real signup/login.
- Every user's data is theirs only: Supabase Row Level Security (RLS) ON for every table.
- Secrets only in .env.local (gitignored). Service-role key never in browser code.
- Every input validated with Zod. Errors must not leak internal details.
- Security headers: CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame protection.
- Login errors: single generic message (no user enumeration).

## Destructive Operations
- Never run file/folder delete, git reset --hard, or database drop without explicit user approval.

## UI
- UI language: English.
- Design tokens, fonts, icons: see SPEC.md.
