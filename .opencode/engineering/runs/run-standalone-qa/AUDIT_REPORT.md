# AUDIT_REPORT.md — Rokhsati Fácil Academy

**Prepared by:** QA & Testing Engineer (standalone run; no orchestrator RUN_ID / run.json exists)
**Date:** Wed Dec 23 2026
**Artifact location:** `.opencode/engineering/runs/run-standalone-qa/`
**Companion file:** `BUG_TRACKER.md` (same directory)

---

## Executive Summary

Rokhsati Fácil Academy is a Next.js 16.5.1 App Router application (React 19.3.1, strict TypeScript, Tailwind CSS v4, next-intl ar/es/fr) backed by Supabase (Auth, PostgreSQL, Storage). The backend is fully server-side: browser never talks to Supabase directly; all data access goes through server actions and API routes using a service-role client, with an opaque session cookie and server-side Supabase token store.

**Overall health: needs attention.** The application builds and type-checks cleanly, and the auth/authorization layer is thoughtfully designed (server-derived identity, session versioning, RLS, signed URLs, CSRF origin checks, file-content validation). However, two findings are severe:

1. **Critical** — A hardcoded administrator password (`Admin@Rokhsati2026`) is seeded into `auth.users` inside a committed migration. If this migration runs against any environment, the admin account has a known, discoverable password.
2. **High** — There is **no test runner, no test script, and zero test files** in the repository. Complex authorization, exam scoring, file upload, and session logic is entirely unverified by automated tests.

Additionally, ESLint reports 5 real errors and Prettier reports 54 unformatted files. These are not blockers to build but indicate the codebase is not yet at a clean, verified state.

No production data was touched; all verification was read-only or used the project's own build/lint commands against the local tree.

---

## Testing Methodology

1. **Static code review** of the full backend surface: auth (session, guards, rate-limit, crypto, password), server actions (auth, admin, learning, audio-reviews, admin-content), API routes (playback, progress, upload, thumbnails), Supabase data layer, services (students, roles), and all 6 migrations.
2. **Documentation review:** `SECURITY_REQUIREMENTS.md`, `PROJECT_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ROUTES.md`, `AGENTS.md`, `.env.example`.
3. **Executed project checks** (real commands, real output captured):
   - `npm run lint` → **fail** (5 errors, 8 warnings)
   - `npm run check:messages` → **pass** (catalogs match: ar, es, fr)
   - `npm run format:check` → **fail** (54 files unformatted)
   - `npm run typecheck` → **pass** (`next typegen && tsc --noEmit` clean)
   - `npm run build` → **pass** (production build succeeded, 144 routes)
4. **Test-suite audit:** Searched for `*.test.*`, `*.spec.*`, `tests/**` — **zero matches**. No test runner (vitest/jest/playwright) is configured in `package.json`; no `test` script exists.
5. **No live/database/external testing** was performed (per scope rules: no production data, no migrations, no third-party attacks). All findings are derived from static inspection and executed project tooling.

---

## Features and Components Inspected

| Area | Files inspected | Coverage |
|------|----------------|----------|
| Authentication & sessions | `lib/auth/session.ts`, `lib/auth/guards.ts`, `lib/auth/crypto.ts`, `lib/auth/rate-limit.ts`, `lib/auth/password.ts`, `lib/auth/redirects.ts` | Full |
| Auth server actions | `app/actions/auth.ts` (login, logout, change-password) | Full |
| Admin actions | `app/actions/admin.ts` (students, courses, lessons, roles, status) | Full |
| Learning actions | `app/actions/learning.ts` (start/complete/submit test) | Full |
| Audio review actions | `app/actions/audio-reviews.ts` | Full |
| Admin content actions | `app/actions/admin-content.ts` (vocab, questions, quizzes, simulations, settings, notifications) | Full |
| API routes | `app/api/lessons/[id]/play`, `/progress`, `/thumbnail`; `/api/audio-reviews/[id]/play`; admin upload/video/thumbnail/image routes | Full |
| Data layer | `lib/data/academy.ts`, `learning.ts`, `quizzes.ts`, `simulations.ts`, `results.ts`, `audio-reviews.ts`, `users.ts`, `admin.ts` | Full |
| Services | `lib/services/students.ts`, `lib/services/roles.ts` | Full |
| Supabase client/config | `lib/supabase/config.ts`, `data.ts`, `auth.ts`, `admin.ts`, `profiles.ts`, `storage.ts` | Full |
| Storage validation | `lib/supabase/storage.ts` (video/image/audio container detection, size, path safety) | Full |
| Migrations (RLS, policies, seeds) | `supabase/migrations/*.sql` (6 files) | Full |
| i18n / messages | `messages/ar.json`, `es.json`, `fr.json`; `i18n/routing.ts`, `request.ts`, `navigation.ts` | Full |
| Config | `next.config.ts`, `proxy.ts`, `tsconfig.json` | Full |

---

## Tests Executed and Results

| Check | Command | Status | Output summary |
|-------|---------|--------|----------------|
| Lint | `npm run lint` | **FAIL** | 13 problems: 5 errors, 8 warnings (exit code 1) |
| Messages | `npm run check:messages` | **PASS** | "Message catalogs match: ar, es, fr." |
| Format | `npm run format:check` | **FAIL** | 54 files with code style issues (exit code 1) |
| Typecheck | `npm run typecheck` | **PASS** | Types generated; `tsc --noEmit` clean |
| Build | `npm run build` | **PASS** | Production build succeeded; 144 routes rendered |
| Unit/integration/e2e tests | (none configured) | **NOT RUN** | No test runner, no test script, zero test files |

Lint errors (real, exit-code-blocking):
- `components/voice/audio-waveform-player.tsx:47` — `react-hooks/set-state-in-effect` (setState synchronously in effect → cascading renders)
- `hooks/use-voice-message-transcription.ts:59` — `react-hooks/set-state-in-effect`
- `lib/data/admin.ts:770` — `@next/next/no-assign-module-variable` (assigning to reserved `module`)
- `lib/data/learning.ts:253` — `@next/next/no-assign-module-variable`
- `supabase/functions/transcribe-audio/index.ts:1` — `@typescript-eslint/ban-ts-comment` (`@ts-nocheck`)

---

## Confirmed Bugs

### BUG-004 — Simulation `question_count` forced to >= 1 even with zero questions (Medium)
**File:** `lib/data/simulations.ts:458`
**Evidence:** `setSimulationQuestions` ends with `update({ question_count: Math.max(1, ids.length), ... })`. When `ids` is `[]` (all questions removed), `question_count` is written as `1` although the simulation has zero linked questions. A simulation can then report `question_count: 1` with no questions — data inconsistency and potential division/attempt issues.
**Root cause:** `Math.max(1, ids.length)` clamps the count to a minimum of 1 instead of persisting the actual count (`0`).
**Fix:** Persist `ids.length` (allow 0) or reject empty question sets with a `validation` error when publishing.
**Regression test:** Insert simulation → `setSimulationQuestions(simId, [])` → assert `question_count === 0` (not 1).

### BUG-005 — Student test questions ordered by `created_at` instead of admin `sort_order` (Medium)
**File:** `lib/data/learning.ts:820`
**Evidence:** `getStudentTestDetail` builds `orderedQuestions` from `test_questions` links (which carry `sort_order`), but then sorts by `String(a.created_at).localeCompare(...)` rather than by the link's `sort_order`. The admin-configured question sequence is not honored in the student-facing test.
**Root cause:** Wrong sort key in `orderedQuestions.sort(...)`.
**Fix:** Sort by the sort_order captured from `links` (already available via `questionOrder` map used elsewhere in `submitTestAttempt`), not `created_at`.
**Regression test:** Create test with questions A,B,C assigned sort_order 3,1,2 → fetch student test detail → assert question order is B,C,A.

### BUG-006 — Prettier format check fails on 54 files (Medium)
**Evidence:** `npm run format:check` exit code 1; 54 files listed (pages, actions, API routes, components, lib, supabase function).
**Root cause:** Code not formatted to project Prettier config (`prettier-plugin-tailwindcss`).
**Fix:** Run prettier on the listed files (scoped; do not rewrite unrelated logic).
**Note:** Formatting is cosmetic but the volume (54 files) suggests the project has not passed its own `check` gate (`npm run check` = messages + typecheck + lint + format:check).

### BUG-007 — `isSameOriginRequest` fails open when Origin is absent (Low)
**File:** `lib/http/api.ts:34-56`
**Evidence:** If the `origin` header is missing, the function returns `true` (line 39). SameSite=Lax cookies remain the primary CSRF boundary, but the extra Origin check — intended as defense-in-depth for upload/progress endpoints — provides no protection for same-site requests that omit Origin (e.g., some non-browser clients or same-origin navigations).
**Fix:** Fail closed or require explicit same-origin match when Origin is present; document the cookie boundary as primary.
**Severity:** Low — SameSite=Lax is still enforced by the browser; this is a defense-in-depth gap, not an exploitable bypass by itself.

---

## Confirmed Security Vulnerabilities

### BUG-001 — Hardcoded administrator password in committed migration (Critical)
**File:** `supabase/migrations/20261219000000_supabase_only_app.sql`
**Lines:** 416 (UPDATE path) and 452 (INSERT path)
**Evidence:** Both branches set `('encrypted_password', $v$crypt('Admin@Rokhsati2026', gen_salt('bf'))$v$)`.
**Vulnerability explanation:** The administrator account (`admin@rokhsati.com`, uuid `9b1d4c2e-...`) is provisioned with a known plaintext password embedded in source control. Anyone with repository access (or who obtains the migration file) can derive the admin password. If this migration is applied to production/staging, the admin account is effectively pre-compromised: an attacker can log in as the academy administrator and manage students, courses, content, roles, and status.
**Attack scenario:** Attacker reads the migration from the repo, learns the admin password `Admin@Rokhsati2026`, authenticates via `/[locale]/login` as `admin@rokhsati.com`, gains full administrative access (role management, student suspension/deletion, content publication, settings).
**Severity:** Critical — unauthenticated/low-privilege takeover of the administrator account; direct compromise of core admin controls.
**CWE:** CWE-798 (Use of Hard-coded Credentials), CWE-255 (Credentials Management).
**Remediation:** Remove the hardcoded `crypt('Admin@Rokhsati2026', ...)` from the migration. Provision the administrator through a secure out-of-band flow (e.g., a one-time setup command, invite-only registration, or manual Supabase Auth creation) and never commit plaintext or hashed seed passwords to version control.
**Suggested priority:** P0; suggested assignee: backend-engineer (with database-engineer for the migration).

---

## Potential Risks Requiring Further Investigation

| Risk | Area | Why it needs investigation |
|------|------|---------------------------|
| Login rate-limit TOCTOU / brute-force race | `lib/auth/rate-limit.ts` + `app/actions/auth.ts` | `checkLoginRateLimit` (read) and `recordLoginFailure` (read-modify-write) are separate Supabase calls without a transaction/advisory lock. Concurrent login attempts for the same `ip|identifier` could both read `failures < MAX` before either writes, allowing more than `MAX_FAILURES` attempts within a window. Needs concurrency testing or a single atomic increment. |
| Session token cookie `SameSite=lax` (not `strict`) | `lib/auth/session.ts:357` | Session cookie uses `sameSite: "lax"`. CSRF state-changing endpoints (`/api/lessons/progress`, upload routes) add an Origin check, but lax permits the cookie on top-level navigations. Defense-in-depth is reasonable; verify no state-changing action is reachable via a simple GET top-level navigation. |
| Supabase `auth.users` access via service-role client | `lib/supabase/data.ts` | All app data access uses the service-role client which bypasses RLS. This is by design (server-only), but any future code path that exposes the service client or accepts user-controlled IDs without ownership checks becomes an IDOR vector. Audit ownership checks in `students.ts`/`roles.ts` (they do check `role === 'student'` / `isActiveAdmin` — verified present). |
| `authorizeLessonPlayback` lets any active student play a non-free (locked) lesson | `lib/data/academy.ts:1176-1178` | For a non-free published lesson with a ready video, any `viewerRole === "student"` is allowed (line 1177). The route comment says "LOCKED lesson: students and admins only," so this may be intentional (locked = paid/enrolled). Confirm whether "locked" should additionally require enrollment/purchase; otherwise any student can play any locked lesson. |
| Temporary passwords shown once | `lib/auth/password.ts`, `lib/services/students.ts` | `generateTemporaryPassword` (12 chars, ~71 bits) is returned to the admin in `createStudentAccount` / `resetStudentPassword`. Not stored recoverably. Confirm delivery channel to the student is secure (the password is only shown to admin at creation time). |

---

## Performance Findings

None confirmed via measurement (no production traffic, no profiling run). Observations from static review:

- `lib/data/learning.ts:loadLessonRows` loads all published modules + all published lessons + progress in a few queries; fine for modest catalogs but could paginate for large catalogs.
- `lib/data/results.ts:listStudentResults` fetches ALL quiz_attempts, ALL simulation_attempts, and up to 1000 lesson_progress rows without student filtering, then aggregates in memory. For large student bases this is an O(n) memory/scan cost per admin results page. Consider server-side aggregation/filtering.
- `lib/data/audio-reviews.ts:getPublishedAudioReviews` mints a signed URL per review (up to 100) sequentially via `Promise.all` — acceptable but each is a Storage round-trip.
- Lint `set-state-in-effect` errors in `audio-waveform-player.tsx` and `use-voice-message-transcription.ts` can cause cascading re-renders (client-side performance).

---

## Architecture and Maintainability Findings

**Strengths:**
- Strict TypeScript throughout; `server-only` boundaries respected; Zod v4 validation on server inputs; explicit field allowlists.
- Server-derived identity everywhere (session cookie → DB; browser never supplies user IDs).
- RLS + least-privilege grants + service_role only on server; private Storage buckets with signed URLs.
- Session versioning + revocation on password change / suspension / email change; rate limiting on login; safe next-path (open-redirect protection).
- Audit logging (`lib/data/audit.ts`) wired into admin mutations.

**Doc/code drift (report as finding, do not "correct" code):**
- `PROJECT_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and parts of `SECURITY_REQUIREMENTS.md` describe an older Prisma/Auth.js plan. The implemented backend uses Supabase. This drift is known and documented in `RULES.md`; do not revert working code to obsolete docs.

**Maintainability concerns:**
- No test infrastructure (see BUG-002) — the largest gap for long-term maintainability and refactoring safety.
- 54 files fail Prettier; 5 lint errors — the project's own `npm run check` gate is red.
- `lib/data/academy.ts` is 1702 lines and mixes catalog, authorization, and admin mutations; consider splitting into domain modules.
- Several "isUuidLike" (lenient: length 8-80, alnum/dash/underscore) vs "isUuid" (strict UUID) ID validators are used interchangeably in admin actions; prefer strict UUID validation for DB keys.

---

## Senior SWE Review and Decisions

This standalone QA run did not pass through the full 8-agent orchestration (no orchestrator RUN_ID was created). Per the engineering workflow, the following reviews are still required before any fix is considered complete:

1. **Senior Software Architect** — independent correctness/architecture review per finding (`handoffs/<F-ID>-architect.json`).
2. **Senior Production Engineer** — independent production-readiness/performance review (`handoffs/<F-ID>-production.json`).
3. **Security Engineer** — security retest of BUG-001 (and any other security findings) (`handoffs/<F-ID>-security-retest.json`).

The gate order per finding is: Developer fix → QA tests pass → Architect approves → Production approves → Security retest passes → `resolved`. No finding may be marked resolved without QA executing real tests and recording actual output.

---

## Prioritized Remediation Roadmap

| Priority | ID | Severity | Action | Owner (suggested) |
|----------|----|----------|--------|-------------------|
| P0 | BUG-001 | Critical | Remove hardcoded admin password from migration; provision admin out-of-band | backend-engineer + database-engineer |
| P1 | BUG-002 | High | Add test runner + test script + initial test suite (authz, playback, scoring, uploads) | qa-testing-engineer (runner/script via devops, needs user approval) |
| P1 | BUG-003 | High | Fix 5 ESLint errors (set-state-in-effect ×2, no-assign-module-variable ×2, ban-ts-comment) | frontend-engineer / backend-engineer |
| P2 | BUG-004 | Medium | Fix simulation `question_count` zero handling | backend-engineer |
| P2 | BUG-005 | Medium | Fix test question ordering to honor `sort_order` | backend-engineer |
| P2 | BUG-006 | Medium | Prettier-format the 54 listed files (scoped) | any (formatting only) |
| P3 | BUG-007 | Low | Review/fail-closed `isSameOriginRequest` Origin-absent path | backend-engineer |

**Fix P0 and P1 before lower-priority work.** P0 (BUG-001) blocks release: a committed admin credential must not reach production.

---

## Verification Evidence (actual command output)

All outputs below were captured by executing the commands in the repository root on Wed Dec 23 2026.

```
$ npm run lint
> eslint

✖ 13 problems (5 errors, 8 warnings)
Exit code: 1
```

```
$ npm run check:messages
> node scripts/check-messages.mjs

Message catalogs match: ar, es, fr.
Exit code: 0
```

```
$ npm run format:check
> prettier --check .

Code style issues found in 54 files. Run Prettier with --write to fix.
Exit code: 1
```

```
$ npm run typecheck
> next typegen && tsc --noEmit

Generating route types...
✓ Types generated successfully
Exit code: 0
```

```
$ npm run build
> next build

✓ Compiled successfully in 2.1s
✓ Running TypeScript ... Finished TypeScript in 11.3s
✓ Generating static pages ... (144/144)
Exit code: 0
```

**Test execution:** Not attempted — no test runner or test files exist (see BUG-002). No test output can be claimed.

---

## Limitations

- No orchestrator run exists, so `run.json`, `run gate`, and ledger ingestion were not used; artifacts are written directly under `.opencode/engineering/runs/run-standalone-qa/`.
- No live database, Supabase project, or production environment was accessed; all database/RLS claims are static migration review only.
- No runtime/end-to-end tests were executed (none exist).
- Secrets: no `.env*` values were read or printed (only `.env.example`, which contains no secrets).

---

## Next Suggested Action

1. Orchestrator creates a run (`run create`) so the formal 8-agent workflow, ledger, and gating apply.
2. Triage BUG-001 (P0) and BUG-002/BUG-003 (P1) first.
3. Route missing test-runner/test-script need to the DevOps Engineer (requires explicit user approval per RULES.md).
4. QA to add tests and verify each fix with executed commands and real output before any finding is marked resolved.
