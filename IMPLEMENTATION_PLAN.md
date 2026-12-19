# Rokhsati Fácil Academy — Implementation Plan

> **Current state:** Prompt 01 (architecture) only. No application feature is implemented yet.
> **Rule:** Execute one phase at a time. Do not start a phase until the previous phase's exit criteria pass. Every phase must leave the project building with strict TypeScript, passing lint, and no fake/placeholder functionality.

---

## 1. Delivery rules

1. **Preserve the working baseline.** Keep `next.config.ts` (`cacheComponents`, `partialPrefetching`, Turbopack CSS rule, `agentFeedback`), strict `tsconfig.json`, existing scripts, lint config, and `AGENTS.md`. Check Next.js 16 docs under `node_modules/next/dist/docs/` before using APIs that changed in v16.
2. **No fake functionality or data.** No dead buttons, simulated payments, fake students/attempts/statistics, invented DGT claims, or "message sent" claims without real delivery (none in V1).
3. **Pin compatible package versions.** Never install `prisma@latest` without checking alignment; keep Prisma CLI/client/adapter on the same stable 7.x version. Pin an exact Auth.js beta verified against Next 16/React 19.
4. **Server is authoritative.** Auth, validation, scoring, timing, readiness, enrollment, activation, and admin mutations run on the server through guards/services/transactions.
5. **Cache Components discipline.** Do not read cookies/headers/session outside Suspense; do not cache user-specific data in shared caches. User data stays uncached unless explicitly keyed by `userId` + `sessionVersion`.
6. **No secrets in code.** `.env*` secrets are never committed; `.env.example` contains placeholders only.
7. **Version control prerequisite:** the workspace currently has no Git repository. Initialize or otherwise establish version control and backups before destructive refactors so each phase is reviewable and reversible.
8. **Verify, don't claim.** Each phase runs its listed checks; a phase is "done" only when its exit criteria are evidenced (commands/tests/manual checks in both `ar` and `es`).

### Definition of Done (applies to every phase)

- [ ] Scope implemented in both Arabic (RTL) and Spanish (LTR), including loading, empty, and error states for touched screens.
- [ ] All server inputs validated with Zod; all protected operations guarded server-side; ownership checks where applicable.
- [ ] No TypeScript errors, ESLint errors, or failing tests; production build succeeds.
- [ ] Keyboard, focus states, labels, contrast, and mobile layout verified for touched UI.
- [ ] No secrets, tokens, passwords, or personal data written to logs/audit metadata.
- [ ] New migrations applied and schema constraints tested; seed remains free of fake user activity.
- [ ] Phase-specific tests/checks listed below pass before moving on.

---

## 2. Phase roadmap

| Phase | Prompt | Focus | Depends on |
| --- | --- | --- | --- |
| 0 | 01 | Architecture, database design, routes, security requirements, this plan | — |
| 1 | 02 | Foundation, design system, bilingual app shell, shared components | 0 |
| 2 | 03 | PostgreSQL/Prisma schema, auth, activation token backend, rate limiting | 1 |
| 3 | 04 | Public website, free trial, enrollment, login/activation UI, WhatsApp handoff | 1–2 |
| 4 | 05 | Student workspace shell, dashboard, profile, security settings | 2–3 |
| 5 | 06 | LMS: courses, lessons, vocabulary, knowledge checks, progress | 4 |
| 6 | 07 | Examination engine: topic practice, full simulations, results, history | 4–5 |
| 7 | 08 | Readiness evaluator, analytics dashboard, weak topics, recommendations | 5–6 |
| 8 | 09 | Complete admin dashboard: enrollment, students, content, questions, readiness config, audit | 2–7 |
| 9 | 11 | Professional Spanish driving theory content audit/expansion & provenance | 5–6, 8 |
| 10 | 10 | Production audit, full testing, security/DB/a11y/perf/SEO fixes, deployment setup | 1–9 |
| 11 | 12 | Premium product polish & UX refinement without breaking functionality | 1–10 |

> Prompt 11 (content) intentionally follows Prompt 09 (admin) so the content team can use the final CMS and review workflow. Minimal reviewed seed content is created earlier to make features testable; it is explicitly academy-authored practice material.

---

## 3. Detailed phases

### Phase 0 — Project analysis & architecture (Prompt 01) — ✅ complete upon approval of these documents

Deliverables: `PROJECT_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ROUTES.md`, `IMPLEMENTATION_PLAN.md`, `SECURITY_REQUIREMENTS.md`. No app code changed.

---

### Phase 1 — Foundation & design system (Prompt 02)

**Goal:** Working bilingual foundation, visual system, and reusable components before any business feature.

**Tasks**
- Install and pin: `next-intl` v4, shadcn/ui + Radix primitives via CLI, `lucide-react`, `zod`, `react-hook-form`, `@hookform/resolvers`, Prettier (+ Tailwind plugin), and helper scripts (`typecheck`, `format`, `format:check`). Keep existing Next/React/Tailwind versions.
- Configure `next-intl` (`i18n/routing.ts`, `i18n/navigation.ts`, `i18n/request.ts`, `proxy.ts` with `localePrefix: 'always'`, locales `ar`/`es`, default `ar`). Ensure `/` redirects to a locale and invalid locales 404.
- Restructure starter `app/layout.tsx`/`app/page.tsx` into `app/[locale]/layout.tsx` and `app/[locale]/(public)/page.tsx`. Set `<html lang dir>`; load Cairo/IBM Plex Sans Arabic + Inter/Plus Jakarta Sans with `next/font`; preserve global CSS entry.
- Define Tailwind v4 design tokens from Prompt 02 (navy `#06264d`, `#10294a`, yellow `#ffc900`, background `#f3f5f8`, surface, text, borders), typography scale, radii, spacing, shadows, focus ring, states. No gradients/glass/blobs/emoji decoration.
- Build shared components: Button, Input, Select, Textarea, Dialog, AlertDialog/Confirmation, DropdownMenu, Tooltip, Toast/Sonner, Form, Skeleton, EmptyState, ErrorState, Progress, StatCard, DataTable shell, Pagination, Breadcrumbs, PageHeader, Navigation sidebar, MobileNav, LocaleSwitcher, Bilingual/SpanishText/ArabicText wrappers.
- Build localized preview route `/[locale]/preview` (design-system showcase, noindex, not part of production navigation/sitemap; uses neutral component previews, not fabricated student statistics) for both locales. Create skeleton public header/footer placeholders only if functional; otherwise keep landing minimal and real.
- Create `messages/ar.json` and `messages/es.json` with matching keys, plus a key-parity check script (test/CI).
- Configure security headers baseline where appropriate in `proxy.ts`/`next.config.ts` (CSP finalized/verified in Phase 10).

**Verification**
- `npm run lint`, `npm run typecheck`, `npm run build` pass.
- `/[locale]` and `/[locale]/preview` render correctly in Arabic RTL and Spanish LTR at mobile/tablet/desktop widths; no horizontal overflow with long text.
- Keyboard navigation/focus visible on interactive controls; dialogs trap focus; reduced-motion respected.
- Language switch preserves route; message parity check fails on missing keys.
- No business logic or fake DB statistics added.

---

### Phase 2 — Database, authentication & account activation backend (Prompt 03)

**Goal:** Production-shaped PostgreSQL schema, secure Auth.js foundation, activation token workflow, rate limiting, and reusable DAL/services — verified by integration tests before UI wiring.

**Tasks**
- Compatibility spike first: install pinned `next-auth` v5 beta and confirm Credentials/JWT route handler works with Next 16.5.1 + React 19.3.1. Do **not** add `@auth/prisma-adapter`.
- Install/pin: `prisma`, `@prisma/client`, `@prisma/adapter-pg` (same stable 7.x), `bcryptjs`, `tsx`, `dotenv`; `server-only`; optional test tooling (Vitest + test DB setup) decided here and used consistently.
- Create `prisma.config.ts`, `prisma/schema.prisma` per `DATABASE_DESIGN.md`, initial migration plus custom SQL for checks/partial unique indexes (§5 of database design). Verify constraints with direct SQL/integration tests.
- Create `lib/db.ts` singleton with `PrismaPg` adapter; `lib/env.ts` server env validation; `.env.example` with placeholders (DB URL, Auth.js secret/URL, token TTL, rate-limit pepper, academy WhatsApp number, timezone, media storage settings). Include optional direct DB URL for migrations if the hosting provider requires a non-pooled URL for `prisma migrate deploy`; document it in `.env.example`.
- Implement server-only auth:
  - `auth.ts` with Credentials provider, JWT strategy (8h max age), secure cookie settings, generic failures, dummy bcrypt compare, login rate limit + lockout, `lastLoginAt` update, no login for `PENDING`/`SUSPENDED`.
  - `server/auth/guards.ts`: `getCurrentActor()`, `requireStudent()`, `requireAdmin()` — re-read `role`, `status`, `sessionVersion` from DB every request; never trust JWT role alone.
  - `sessionVersion` increment on activation, password change, suspension/reactivation, role changes.
- Implement `server/services/` + `server/domain/` (pure status transition rules) for:
  - Join request creation with phone normalization, duplicate-active protection, rate limiting, manual WhatsApp link helper (no sending).
  - Admin actions: mark contacted, confirm manual payment, reject/reopen, create pending student account + issue token, reissue token (revoke old), suspend/reactivate student.
  - Activation: token hash lookup, expiry/used/revoked/single-use checks, password policy (min 12 chars, max 72 bytes), bcrypt cost 12 outside transaction, atomic activation + token use + JoinRequest `ACTIVATED` + `sessionVersion` bump. Full tokens: 32 random bytes base64url; store SHA-256 hex only; never log.
  - Profile password change (current password check) and permitted profile update service.
  - Audit helper writing `AuditLog` in the mutation transaction with sanitized metadata.
  - `RateLimitBucket` service using atomic increments/upserts and HMAC-hashed keys.
  - `storage/` adapter interface stub and `MediaAsset` service foundation (upload route can land in Phase 8 with UI; schema is ready).
- Seed script (`prisma/seed.ts`): idempotent `ReadinessConfig` default (`minCompletedLessons=0` documented), base modules/test templates as applicable, no fake student data. Dev/prod admin creation CLI (`npm run admin:create`) with hidden password input/secret env and bcrypt 12; no default credentials.
- Route handler `/api/auth/[...nextauth]/route.ts`. Auth UI is wired in Phase 3; server actions for profile/activation can be integrated and tested directly here.
- Tests on real PostgreSQL test DB: migration + constraints; account create/token issue (plaintext only returned, hash stored); activation happy path/idempotent replay/expired/revoked/reissue; PENDING cannot login; suspend blocks session via DAL; password change invalidates other sessions via `sessionVersion`; rate limit lockout; duplicates; audit rows; no secrets in logs.

**Verification**
- `prisma migrate deploy` on clean test DB succeeds; all custom constraints present.
- Integration tests pass; `npm run build` passes.
- Manual/automated test proves complete registration → approval → token → activation → login → logout lifecycle at service/action level (admin UI arrives in Phase 8; CLI/service tests cover lifecycle).
- `git grep`/secret scan finds no committed real credentials.

---

### Phase 3 — Public website, free trial & enrollment (Prompt 04)

**Goal:** Complete public-facing academy site, real trial lesson/quiz, enrollment request + manual WhatsApp handoff, login and activation pages.

**Tasks**
- Build localized public layout/header/footer, landing page sections per Prompt 04 (hero, three-step methodology, License B curriculum preview, why Rokhsati Fácil, how enrollment works, free-trial preview, FAQ, final CTA, footer). Copy must be honest; no fabricated stats/testimonials.
- Seed minimal **reviewed** free-trial content: one published trial module/lesson (`isFreeTrial = true`) with vocabulary cards and exactly/at least 5 published approved academy-authored questions; `isOfficialDgt = false`. Seed content is explicitly marked academy practice material.
- Implement `/[locale]/trial`: server-rendered lesson/vocabulary; interactive 5-question quiz. Fetch trial questions server-side without keys; submit answers to a rate-limited server action that evaluates, returns score + explanations. Reject if trial content missing/unpublished.
- Implement `/[locale]/join`: RHF + Zod form, bilingual validation messages, duplicate-active-request handling, success confirmation with request reference and prefilled `wa.me` link (academy number env). Explicit copy: message is not sent automatically; student must open WhatsApp. No automatic send claim.
- Wire `/[locale]/login`: credentials form, safe errors, safe internal `callbackUrl`; role redirects. Wire `/[locale]/activate`: parse fragment token, clear fragment from history immediately, password + confirmation form, server activation action, success → login. Never place tokens in query/server logs; render `Referrer-Policy` safe defaults and avoid third-party scripts on activation page.
- Localized metadata, canonical/hreflang for public pages, noindex for login/activate, sitemap/robots baseline; Open Graph metadata.
- `proxy.ts` optimistic cookie checks (UX only) alongside locale routing; server-side guards remain authoritative.

**Verification**
- Full public flow in `ar` and `es`: landing → trial (score, explanations) → join (DB row NEW, duplicate blocked, WhatsApp link correct, no auto-send claim) → admin creates account (service/CLI in this phase) → activation link opens with fragment, activation succeeds once, replay/expired fails safely → login role redirect → logout.
- Trial route cannot expose non-trial lessons/questions; incomplete token missing fragment shows safe state.
- Accessibility, keyboard, RTL/LTR visual/mobile checks pass. No dead CTAs/links.

---

### Phase 4 — Student dashboard & learning workspace shell (Prompt 05)

**Goal:** Secure student workspace with real dashboard data, navigation, profile, and session controls.

**Tasks**
- Build `StudentShell`: desktop sidebar, top bar, mobile sheet navigation, language selector, profile menu, logout action. Session-dependent shell regions stream under Suspense. Navigation entries are enabled only when their destination is functional; later phases activate Courses, Lessons, Practice, Simulations, Readiness as those routes ship (no dead links at any point).
- Implement guards on all student routes; pending/suspended/wrong-role behavior per `ROUTES.md`.
- Dashboard real queries: completed published lessons / total published lessons, curriculum completion %, average exam score (valid submitted attempts; show "no attempts yet" when none), passed simulations count, recent study activity (completion + submission events), streak from actual activity dates in configured academy timezone, recommended next action (basic until readiness lands in Phase 7; must derive from real state), recent attempts. Use efficient aggregate queries and Suspense skeletons.
- Profile page: view details; update full name and preferred language (guarded action); email/phone read-only in V1; change password form (current + new, bcrypt 12, `sessionVersion` bump, audit, clear/re-login UX handled safely).
- Loading/empty/error/suspended states localized; dashboard must show honest empty states for a new student.
- Tests: route authorization (student vs admin vs pending/suspended), profile mass-assignment blocked, real stats queries with fixture data in test DB only, streak boundary/timezone, password change invalidates other sessions.

**Verification**
- New active student with no data sees honest zero/empty states and no fake numbers.
- Updated name/language/password persist; session invalidation verified.
- Mobile/desktop keyboard and RTL/LTR checks; no dead navigation items.

---

### Phase 5 — Learning management & interactive lessons (Prompt 06)

**Goal:** Full License B learning experience with structured lessons, vocabulary cards, Darija explanations, knowledge checks, and persisted progress.

**Tasks**
- Implement `/[locale]/courses`, `/[locale]/courses/[moduleId]`, `/[locale]/lessons`, `/[locale]/lessons/[lessonId]` with server-rendered content from DB and safe markdown rendering (`DirectionalMarkdown`), using `SpanishText`/`ArabicText`.
- Lesson experience:
  - Section A: vocabulary cards (Spanish term LTR + pronunciation + Darija + Arabic + optional image).
  - Section B: Darija explanation + Spanish summary (+ Arabic explanation when present) and illustration; practical examples.
  - Section C: knowledge check pulling published approved questions linked to the lesson; immediate feedback, correct indication, explanations (Darija + Spanish), server-side score; prevents tampering with correct-answer scoring; options/keys never sent before answer.
- Progress: upsert `LessonProgress` on start/view; "Mark complete" idempotent; updating lastViewedAt on review without clearing `completedAt`; unique `(userId, lessonId)`; no progress on unpublished/archived/foreign content; free-trial modules do not unlock paid content.
- Enable Courses/Lessons links in StudentShell and connect dashboard stats/recommendations to real lesson data.
- Add content validation/publish helper services used by seed now and admin UI later (bilingual checks, lesson knowledge-check minimum 3, trial 5).
- Structured seed content for initial License B modules/lessons/vocabulary/questions from `prisma/seed/content/` (academy-authored, review approved explicitly in seed, no official claims). Keep content files separate from components.

**Verification**
- Student can browse modules, open lesson, see vocab/Darija/Spanish, complete quiz, mark complete, reload/re-login and see persisted progress.
- Duplicate progress prevented; reviewing completed lesson keeps completion; knowledge-check keys not visible before answering; scoring server-side.
- Trial isolation verified; RTL/LTR + long Arabic/Spanish text checked on mobile.
- Integration tests for progress/quiz/authorization; unit tests for publish validation.

---

### Phase 6 — Examination engine & simulations (Prompt 07)

**Goal:** Secure practice and 30-question full simulation engine with persistent snapshots, corrections, and history.

**Tasks**
- Seed/config default tests: `full-simulation-b` (30 questions, 30 minutes, max 3 incorrect, `END_OF_TEST`, randomized) and per-module `TOPIC_PRACTICE` (seed 10 questions, untimed, `passed=NULL`, feedback configurable; seed default `END_OF_TEST`). Publish only when pool-size validation passes.
- Implement pure domain logic + services for: test validation, question selection, attempt snapshot creation/resume, answer saving (immediate lock vs end-of-test hidden keys), server timing/expiry, finalization/scoring (unanswered = incorrect; `passed` only when `maxIncorrectAnswers != null`), duplicate-submit idempotency, voiding/restarting untimed practice.
- Build `/[locale]/practice` and `/[locale]/simulations`: list templates, start/resume actions, recent attempts. Starting action creates attempt and redirects to `/[locale]/attempts/[attemptId]`.
- Build exam runner: question number, text, image, options, prev/next, navigation grid, remaining time (server-derived `expiresAt`, periodic sync, auto-submit at expiry), selection indicators, submit confirmation dialog, save-on-select with error recovery (e.g., retry/offline notice; no silent loss).
- Build result page and corrections: passed/failed or practice-completed, correct/incorrect/unanswered, percentage, time used, per-question original text, selected answer, correct answer, Darija + Spanish explanations, provenance note. Show score and pass rule distinctly.
- Build `/[locale]/history`: paginated own attempts with filters/trends link. Enable Practice/Simulations/History navigation.
- Security/integrity: server never sends correct positions/explanations early; DAL DTOs strip keys; ownership enforced; no client score/timer trust; DB constraints and row locks.

**Verification**
- Unit tests for scoring (all correct, 3 errors pass, 4 errors fail, blanks count as incorrect, percentage rounding, practice `passed=NULL`), expiry/manual finalization, immediate feedback lock.
- Integration tests: full start→answer→change answer in simulation→submit→result; duplicate submit returns same result; late answer after expiry rejected; concurrent submits finalize once; one in-progress per user+test; key leakage tests (DTO/network payload inspection); foreign attempt blocked; question edit after start does not change attempt snapshot; timer-expired auto-submit.
- Both locales, mobile exam navigation usable, timer does not rely on client clock; accessible question navigation and confirmation dialog.

---

### Phase 7 — Exam readiness evaluation & student analytics (Prompt 08)

**Goal:** Transparent, configurable readiness score with honest states, weak-topic detection, recommendations, and accessible analytics.

**Tasks**
- Implement pure `evaluateReadiness(input, config)` in `server/domain/readiness/` exactly as specified in `DATABASE_DESIGN.md` §8:
  - gates (90% curriculum default, 5 passed simulations default, 80% recent simulation pass rate default, configurable min completed lessons seeded 0);
  - six weighted score components; state precedence; insufficient-data handling;
  - weak/strong topic thresholds and per-module aggregation from snapshot data; recommendations using real lessons/tests;
  - composite deterministic tests for edge cases: no data, only practice, only simulations, partial data, unpublished/archived modules, voided/in-progress exclusion, config changes.
- Data service gathers all inputs in batched queries; exclude incomplete/voided attempts; handle no published curriculum; no fabricated averages.
- Build `/[locale]/readiness` dashboard: state, composite score with transparent component breakdown/weights, gate checklist progress, curriculum completion, simulation pass rate, recent performance, topic performance, progress over time, weak topics and "not enough data" states, next-action recommendation. Accessible charts with text/table fallback. Explicit disclaimer: academy indicator, not a guarantee or official DGT criterion.
- Wire readiness summary into dashboard real data (replace Phase 4 basic recommendation with full evaluator).
- Tests for domain evaluator and data gathering; verify config changes recalc states without data migration; verify admin average can reuse evaluator later.

**Verification**
- Test DB fixtures covering each state (`NOT_STARTED`, `LEARNING_IN_PROGRESS`, `NEEDS_IMPROVEMENT`, `ALMOST_READY`, `READY`) with exact gate outputs; READY only when all gates met; practice-only and insufficient-data students are handled correctly.
- UI matches computed values, accessible chart fallback, no misleading claims, RTL/LTR and mobile.
- Owner input recorded for initial `minCompletedLessons` before readiness is considered launch-ready (0 stays safe default until then).

---

### Phase 8 — Complete administration dashboard (Prompt 09)

**Goal:** Operational admin panel covering enrollment, students, curriculum, questions, media, readiness configuration, real overview metrics, and audit history.

**Tasks**
- Build `AdminShell` with professional sidebar, responsive layouts, breadcrumbs, data tables (URL search/filter/sort/pagination), dialogs, loading/empty/error states. Session UI under Suspense.
- Admin overview with real DB metrics per `ROUTES.md` §5; average readiness computed from real active students with activity (not started counted separately); recent activity/attempts from real rows; efficient aggregate queries.
- Enrollment management:
  - list + detail routes; internal notes; transitions NEW→CONTACTED→PAID→ACTIVATED, rejection/reopen with confirmation/reason;
  - create pending account from PAID request (email required, validation, duplicate email/phone check);
  - issue activation link (shown once, copy button, fragment URL) and reissue invitation (revoke old, confirm, copy new); manual WhatsApp guidance; no auto-send claims.
- Student management: list/detail (profile, request link, progress, attempt history, readiness derived), suspend/reactivate with confirmation + audit.
- Curriculum management: modules/lessons CRUD with reorder, publish/unpublish, validation checklist, archive/delete-if-safe, vocabulary editor, media upload route `/api/admin/media` + storage adapter:
  - validate MIME + magic bytes + size; allow PNG/JPEG/WebP (no SVG/HTML); re-encode/strip metadata; random storage key; audit;
  - implement local filesystem adapter for dev; configure production adapter decision. Controlled delivery `/api/media/[mediaId]` (public only when referenced by published/trial content; drafts admin-only).
  - text/link fields validated (sourceUrl http/https only, safe Markdown rendering).
- Question bank: list/filter/create/edit/preview, options editor with single correct validation, bilingual fields, explanations, image, provenance/review panel, publish/unpublish, archive/delete-if-unused. Preview both locales. Editing published content resets to `NEEDS_REVIEW`/unpublished after confirmation.
- Readiness config page: edit all fields with Zod + live sum of weights, validation, audit, immediate effect; explanation of each criterion and disclaimer.
- Audit log read-only page (paginated, filterable) from `AuditLog`; ensure every sensitive admin action writes audit in the same transaction.
- Enable admin links in navigation; ensure all admin route handlers/actions guarded by `requireAdmin()` and tested for non-admin access.

**Verification**
- Critical end-to-end admin flow: create/approve/activate student entirely through UI; suspend/reactivate; content create→validate→publish→student sees it; editing published content unpublishes pending re-review; question lifecycle; upload validation (reject SVG/HTML/oversized/fake MIME); readiness settings validation + recalculation; every mutation persists and is audited.
- Security tests: non-admin/student/suspended admin cannot invoke any admin action or route handler; IDOR checks; note/audit/preview do not leak password/token hashes; delete guards for referenced content.
- Real overview values match direct DB queries; empty DB states show zero honestly.
- Responsive tables/dialogs/keyboard/RTL/LTR checks.

---

### Phase 9 — Professional Spanish driving theory content (Prompt 11)

**Goal:** Audit and expand License B content to a high educational standard, with verified regulatory references and natural Darija.

**Tasks**
- Audit existing seeded modules/lessons/vocabulary/questions against current verified Spanish DGT sources (e.g., official DGT publications referenced with citation and access date). Do not invent laws, limits, penalties, or rules.
- Expand curriculum across the ten License B areas (signals, road markings, circulation rules, priority, speed, maneuvers, road safety, lighting/signaling, vehicle documentation, basic safety/maintenance) using structured, importable content files with validation.
- For each lesson provide: Spanish terminology/vocabulary with pronunciation, Darija meaning + MSA Arabic meaning, natural Moroccan Darija explanation (not literal MSA translation), modern/standard Arabic meaning, Spanish regulatory explanation, practical driving examples, relevant road-sign illustrations, knowledge-check questions with detailed answers in Darija and Spanish, and flagged items needing expert review.
- Populate provenance fields for every lesson/question: `ACADEMY_AUTHORED` or `ADAPTED_VERIFIED_SOURCE` with source title/URL/access date; only `OFFICIAL_LICENSED` with verified authorization can set `isOfficialDgt = true`. In absence of verification, keep `isOfficialDgt = false` and UI labels practice material.
- Use admin review workflow (or seed/review service) to mark reviewed content `APPROVED` before publishing; flag unreviewed items for human review; ensure published lessons meet question minimums and full-simulation pool ≥ 30 approved questions across modules.
- Import/seed content idempotently; keep content source files in repository separate from components; no machine-translated Darija.
- QA: run content validation scripts, check bilingual completeness, broken links (source URLs), image alt text, publish states, and spot-check quiz scoring/corrections.

**Verification**
- Every published lesson and question has complete bilingual/Darija fields, provenance, reviewer, and approval; none labelled official DGT without verified licensed provenance.
- Full simulation can draw 30 varied approved questions; each module has published lesson(s) with ≥3 knowledge-check questions; trial content has ≥5.
- Content review checklist signed by human reviewer for regulatory accuracy and Darija naturalness; flagged items listed honestly.

---

### Phase 10 — Production audit, testing, deployment (Prompt 10)

**Goal:** Verify and harden the whole product; prepare real production deployment and honest audit deliverables.

**Tasks**
- Functional testing across public/student/admin workflows (manual + E2E), in both locales and mobile/tablet/desktop.
- Security audit per `SECURITY_REQUIREMENTS.md` and Prompt 10: auth/session/activation token/password hashing/input validation/SQLi/XSS/CSRF/rate limiting/API/file upload/sensitive exposure/env handling; attempt unauthorized access to admin/student routes; verify students cannot access others' data. Fix all critical/high issues before claiming readiness.
- Database audit: referential integrity, constraints/indexes, migration consistency from clean DB, query performance/explain plans for heavy queries, transaction handling, deletion behavior; backup strategy and restore test.
- UI/accessibility audit: RTL/LTR, long text, keyboard, focus, dialogs, forms, loading/empty/error states, horizontal overflow at all breakpoints.
- Performance: server rendering, query efficiency/pagination, image optimization, font loading, bundle/client JS, prefetch/Suspense behavior; Core Web Vitals checks where feasible.
- SEO: titles, descriptions, canonical, Open Graph, sitemap, robots, noindex private routes; verify actual output.
- Production setup: Vercel (or chosen Next-compatible host) deployment, production PostgreSQL with pooled runtime connection and direct migration connection if required, Prisma `migrate deploy` + generate build step, env vars documented without secrets, HTTPS/domain, production admin creation procedure (no default credentials), storage provider configured, backups, error monitoring, logs. CI checks on a clean checkout.
- Deliverables: `PRODUCTION_AUDIT.md`, `SECURITY_AUDIT.md`, `TEST_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `ENVIRONMENT_VARIABLES.md`. Report all failed tests/unresolved issues honestly; do not declare production-ready if critical issues remain.

**Verification**
- Clean-environment install → migrate → build → start works using documented env variables.
- Automated test suites, lint, typecheck, production build pass.
- Backup/restore drill performed; security negative tests pass; all critical/high findings fixed or documented with no false readiness claim.
- All five audit/deployment deliverables complete and linked to evidence.

---

### Phase 11 — Premium product polish & UX refinement (Prompt 12)

**Goal:** Commercial-launch quality without redesigning the approved brand or breaking functionality.

**Tasks**
- Full UX/visual audit across public, auth, student, exam, readiness, and admin screens: visual consistency, typography (Arabic + Spanish), spacing, hierarchy, navigation, mobile experience, empty/loading/error states, forms, dialogs, tables, exam runner, dashboards.
- Remove unnecessary elements, repeated information, decorative clutter, generic AI design patterns, inconsistent spacing, unnecessary animation, nonfunctional controls (and ensure no fake stats remain).
- Refine student clarity: immediately understand how to learn, practice, and measure progress. Improve onboarding empty states, next-action guidance, readiness explanations, exam focus, and admin efficiency.
- Verify Arabic RTL mirroring and Spanish LTR typography; truncation/bidi issues; touch targets; focus visibility.
- Regression check after polish (E2E critical paths, build, lint, typecheck); do not break existing functionality; update docs if behavior/labels change.

**Verification**
- Before/after review notes confirming issues fixed without functional regression.
- Full critical-path E2E, lint, typecheck, build pass; manual RTL/LTR/mobile audit signed off.
- No dead controls, no fake data, no unresolved critical accessibility issues.

---

## 4. Testing and verification strategy by layer

| Layer | Tooling (chosen in Phase 1–2) | Scope |
| --- | --- | --- |
| Static | TypeScript strict, ESLint, Prettier check, message key parity | Every phase |
| Unit | Vitest (or equivalent runner pinned in Phase 2) | Pure domain: scoring, attempt finalization/expiry conditions, readiness evaluator, state transitions, token/password policy helpers, formatters |
| Integration | Test runner against real PostgreSQL test DB + transactions/constraints | Prisma services, auth/activation, rate limit, admin operations, attempt snapshotting/finalization, readiness queries, audit |
| End-to-end | Playwright (or equivalent) | Public, auth, student learning, exams, admin critical paths in `ar` and `es` |
| Security | Negative tests + manual audit checklist | Authorization matrix, IDOR, answer-key leakage, timer/score manipulation, token replay, upload validation, CSRF/origin, headers, secrets scan |
| Accessibility/visual | Manual keyboard/screen reader checks, responsive viewport matrix, optional axe tooling | Every UI phase; full audit in Phase 10–11 |

Tests use separate test data/fixtures and **never** seed production databases with fake student activity.

---

## 5. Decision gates (owner inputs)

| When | Decision needed | Safe default until then |
| --- | --- | --- |
| Before Phase 2 | Auth.js pinned beta approved; test/prod DB and secrets provisioning approach | Use local Postgres + `.env.example` placeholders; do not use real credentials |
| Before Phase 3 launch testing | Academy WhatsApp number and enrollment copy | Configurable env placeholder; join screen must not display a broken/invalid number in production |
| Before Phase 7 launch readiness | Initial `minCompletedLessons` and confirmation of readiness defaults/windows | Seed `minCompletedLessons = 0`; other defaults per Prompt 08 (90%, 5, 80%, window 5) |
| Before Phase 8 production media | Production media storage provider and upload limits | Local filesystem adapter only for dev; no production launch with ephemeral local storage |
| Before Phase 10 production | Self-service password-reset policy, privacy/terms content, retention windows, hosting/domain | No forgot-password route; no invented legal copy; document gap honestly |
| Before promoting readiness | Review wording that it is an academy indicator, not a passing guarantee or official DGT rule | Required disclaimer already in architecture/UI copy |

---

## 6. What happens next

Prompt 01 ends with the five architecture documents. **Do not begin application implementation yet.** After review and approval of these documents, the next operation is **Phase 1 (Prompt 02): Foundation & Design System**, starting with pinned dependency setup, `next-intl` routing, the locale-aware root layout, design tokens, shared components, and the localized preview route.
