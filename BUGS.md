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
