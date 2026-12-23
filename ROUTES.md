# Rokhsati Fácil Academy — Route Structure

> **Companion docs:** [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) · [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) · [SECURITY_REQUIREMENTS.md](./SECURITY_REQUIREMENTS.md)

---

## 1. Routing conventions

- **Locales:** `ar` (Arabic, RTL, default) and `es` (Spanish, LTR). Every page URL is prefixed with `/[locale]`.
- **Root:** `/` redirects to `/[locale]` (default `/ar`; may honor the `NEXT_LOCALE` cookie/locale negotiation via `next-intl`).
- **Invalid locale:** any locale segment other than `ar` or `es` returns 404.
- **Routing middleware:** `proxy.ts` (Next.js 16 convention — **not** `middleware.ts`) runs `next-intl` locale routing and lightweight optimistic redirects. It is not the authorization boundary.
- **Route groups:** `app/[locale]/(public)`, `(auth)`, `(student)`, `(admin)` separate layouts without changing URL paths. `app/[locale]/layout.tsx` is the root layout and sets `<html lang dir>`.
- **Route params:** `params` and `searchParams` are awaited in Next.js 16. Route IDs are CUIDs validated with Zod before database lookup.
- **Mutations:** Server Actions or authenticated route handlers (see §7). No GET route mutates data.
- **No unprefixed marketing pages:** `/ar/...` and `/es/...` are the only page prefixes. API/auth routes are not localized.

---

## 2. Access control matrix

| Access level | Meaning | On violation |
| --- | --- | --- |
| **Public** | Accessible without an account; only published content and explicitly trial-flagged content is exposed. | — |
| **Guest-oriented** | Login/activation pages. Logged-in users visiting `/login` are redirected to their role home. | Redirect by role |
| **Student** | Requires `role = STUDENT`, `status = ACTIVE`, valid sessionVersion. | No session → `/[locale]/login`; wrong role/inactive → safe denial (404 or login error) |
| **Admin** | Requires `role = ADMIN`, `status = ACTIVE`, valid sessionVersion. | No session → `/[locale]/login`; non-admin → 404 |
| **Owner-only resource** | Student/admin pages scoped to the authenticated owner's data. | Other user's `attemptId`, `userId`, or profile → 404 (no existence leak) |

Authorization is enforced in server components/actions/route handlers and in the Data Access Layer on **every request**. Hiding navigation is never sufficient.

---

## 3. Public and authentication pages

| Route | Access | Purpose | Key behavior / data |
| --- | --- | --- | --- |
| `/` | Public | Locale redirect | Redirects to `/ar` (or negotiated supported locale). |
| `/[locale]` | Public | Landing page | Header, hero, three-step methodology, License B curriculum preview, why Rokhsati Fácil, enrollment steps, free-trial preview, FAQ, CTAs, footer. All copy localized; no fake stats/testimonials. |
| `/[locale]/trial` | Public | Free trial | Loads one real published lesson flagged `isFreeTrial` with vocabulary cards, Darija explanation, Spanish summary, and five published knowledge-check questions. Interactive quiz; score/completions evaluated server-side on submit. No account creation, no paid content exposure. |
| `/[locale]/join` | Public | Enrollment request | Form: full name, WhatsApp phone, city, preferred language, notes. Zod client + server, duplicate active request protection, rate limit. On success: confirmation + request reference + manual `wa.me` link with prefilled details. Clearly states a message was not sent automatically. |
| `/[locale]/login` | Guest-oriented | Student/admin login | Auth.js Credentials sign-in. Generic errors; rate limiting; safe `callbackUrl` (internal locale paths only). Successful login redirects: `STUDENT` → `/[locale]/dashboard`, `ADMIN` → `/[locale]/admin`. Displays safe localized banners for expired session/account-unavailable without account enumeration. |
| `/[locale]/activate` | Public (token-bearing) | Set password via invitation | Reads `#token=...` from URL fragment client-side only; never expects or accepts `?token=` in server query. Immediately removes fragment from browser history. Form: new password + confirmation. Server action validates token hash, expiry, single-use, pending user, and password policy; atomically activates account and links `JoinRequest`. No automatic login required; redirects to login with success. Invalid/expired/used link shows a safe message without revealing whether an account exists. |
| `/[locale]/forgot-password` | **Not implemented in V1** | — | No public reset flow is specified; do not create a dead link/button. Logged-in students can change password in `/[locale]/profile`. Owner decision required before launch; see architecture gaps. |

Both locales use the same route segments (`/ar/dashboard`, `/es/dashboard`, etc.). `next-intl` localized pathname variants are intentionally not used in V1 to keep administration, documentation, and tests unambiguous.

**Phase 1 foundation preview:** `/[locale]/preview` exists only as a design-system preview required by Prompt 02. It is `noindex`, excluded from navigation and sitemap, uses neutral component previews (no fabricated student statistics), and is removed or gated as a non-production route before launch in Phase 10.

---

## 4. Student workspace routes

All student routes require **ACTIVE STUDENT** and render inside `StudentShell` (desktop sidebar + top bar + main; mobile compact header + sheet navigation; language selector; profile menu; logout action).

| Route | Purpose | Key data and behavior |
| --- | --- | --- |
| `/[locale]/dashboard` | Student overview | Real data: completed lessons / total published lessons, curriculum completion %, average examination score, passed simulations count, recent study activity, study streak (derived from real completion/submission dates in academy timezone), recommended next action, recent attempts list, quick links. Empty states for new students. |
| `/[locale]/courses` | My courses | Published non-archived modules in order with title, description, lesson count, completion %, availability. Visitors never reach this route; active students can open all published modules (no artificial sequential locks). |
| `/[locale]/courses/[moduleId]` | Module detail | Module metadata, ordered lessons with individual completion status, lesson links, and module topic-practice CTA/status. Invalid/unpublished/archived module → 404. |
| `/[locale]/lessons` | Lesson library | All published lessons grouped by published modules; optional module/status filter via search params; links to lesson detail. |
| `/[locale]/lessons/[lessonId]` | Interactive lesson | Server-rendered lesson sections: **A. Spanish vocabulary** (cards: Spanish term `lang="es" dir="ltr"`, pronunciation, Darija meaning, Arabic meaning, optional illustration), **B. Darija explanation** + Spanish regulatory summary (and Arabic explanation when present), **C. Knowledge check** (published questions linked to lesson; immediate feedback, explanations, score). "Mark complete" action persists idempotent `LessonProgress`; revisit allowed. Trial lessons never bypass paid content for non-trial lessons. Unpublished/archived lesson → 404. |
| `/[locale]/practice` | Topic practice | Lists published `TOPIC_PRACTICE` templates (module, question count, feedback mode, duration if any), recent practice attempts for this student, and start/resume buttons. Starting a new attempt uses a server action and redirects to the runner; if a valid in-progress attempt exists it resumes. |
| `/[locale]/simulations` | Full simulations | Explains the 30-question / 30-minute / max-3-incorrect format as academy practice rules (not official DGT claims). Shows start/resume full simulation, latest simulation results (passed/failed, correct/incorrect, percentage, time), and history link. |
| `/[locale]/attempts/[attemptId]` | Examination runner | Owner-only. If attempt is `IN_PROGRESS`, renders timed/untimed exam interface: question number, localized question text, image when available, multiple-choice options, previous/next, question navigation grid, remaining time (server-derived; client countdown), answer selection indicators, submit button + confirmation dialog. Answers persisted via server actions. Server auto-finalizes expired attempts; UI redirects to result with notice. If `SUBMITTED`, redirects to result; `VOIDED`/foreign → 404. No answer keys/explanations before allowed release. |
| `/[locale]/attempts/[attemptId]/result` | Attempt result & corrections | Owner-only, `SUBMITTED` only (in-progress redirects to runner). Shows passed/failed (or "Practice completed" when `passed` is null), correct/incorrect/unanswered counts, percentage, time used, submission reason, and per-question corrections: original question (snapshot), selected answer, correct answer, Darija explanation, Spanish explanation, provenance note. |
| `/[locale]/history` | Attempt history | Unified paginated history of the student's attempts (date, type, title/module, score, pass/fail/null, time used), filters by type/result via search params, links to results. Performance trends are shown in readiness and summaries. |
| `/[locale]/readiness` | Readiness dashboard | Real derived data only: readiness state, composite score with component breakdown, gate checklist and progress, curriculum completion, simulation pass rate, recent attempt performance, topic-level strengths/weaknesses with insufficient-data states, progress trend charts (accessible), and next-action recommendations. Clearly explains academy indicator, not a passing guarantee. |
| `/[locale]/profile` | Profile & security | View personal details (name, email, phone, role/status read-only, preferred language). Edit permitted fields: full name and preferred language (email/phone changes handled by admin in V1 to avoid unverified contact changes). Change password form: current password + new + confirmation; bumps `sessionVersion` (other sessions invalidated) and is audited. Logout is an action in the profile menu/sidebar, not a page. |

### 4.1 Student route groups and file mapping

```text
app/[locale]/(student)/
  layout.tsx                 # StudentShell; session UI streamed under Suspense
  dashboard/page.tsx
  courses/page.tsx
  courses/[moduleId]/page.tsx
  lessons/page.tsx
  lessons/[lessonId]/page.tsx
  practice/page.tsx
  simulations/page.tsx
  attempts/[attemptId]/page.tsx
  attempts/[attemptId]/result/page.tsx
  history/page.tsx
  readiness/page.tsx
  profile/page.tsx
```

Loading states use localized skeleton `loading.tsx` files; errors use localized `error.tsx` boundaries with retry and safe messages.

---

## 5. Administrator routes

All admin routes require **ACTIVE ADMIN** and render in `AdminShell` with a professional responsive sidebar, breadcrumbs, page header, real data tables (URL-driven search/filter/sort/pagination), dialogs, loading/empty/error states. Every mutation is authorized server-side and audited.

| Route | Purpose | Key features / real data |
| --- | --- | --- |
| `/[locale]/admin` | Overview | Real database metrics: total students (all STUDENT accounts), active students, pending enrollment requests (`NEW`+`CONTACTED`+`PAID`), new requests (`NEW`), payments awaiting verification (`NEW`+`CONTACTED`, i.e., not yet marked `PAID`), average readiness score across active students with at least one activity (computed with active config; not-started count shown separately), recent student activity, recent submitted examination attempts. Zero/empty states when no data. |
| `/[locale]/admin/requests` | Enrollment management list | Search by name/phone/city, filter by status, sort by createdAt, paginated. Row actions/links to detail. |
| `/[locale]/admin/requests/[requestId]` | Request detail & lifecycle | Full request info, status timeline/timestamps, internal admin notes (list/add), actions: mark contacted, confirm manual payment (PAID), reject (reason, confirm), create pending student account (from PAID; email required, names/phone prefilled), show/copy activation link once, reissue invitation (new link, old invalidated; confirm). Explains manual WhatsApp handoff. `ACTIVATED` only after real activation. |
| `/[locale]/admin/students` | Student management list | Search by name/email/phone, filter by status, paginated. Shows status badges, enrollment date, maybe readiness state (derived). No password data. |
| `/[locale]/admin/students/[userId]` | Student detail | Profile, enrollment request link, curriculum progress summary, lesson progress, test history, readiness state/score/gates/topic breakdown, teacher/admin-visible notes via request, suspend/reactivate actions with confirmation and audit. Never exposes password hash or tokens. |
| `/[locale]/admin/content` | Curriculum overview | Modules ordered with lesson counts, publish/archive state; actions to reorder/publish/unpublish/create; lessons summary and validation warnings (e.g., missing questions). Deletion only when safe; otherwise archive/unpublish. |
| `/[locale]/admin/content/modules/new` | Create module | Bilingual title/description, slug/order (auto/manual), free-trial flag, publish validation. |
| `/[locale]/admin/content/modules/[moduleId]` | Edit module | Edit metadata, reorder, publish/unpublish, archive/delete-if-safe, lesson list, create lesson link. |
| `/[locale]/admin/content/modules/[moduleId]/lessons/new` | Create lesson | Bilingual titles, Darija explanation, Spanish summary, optional Arabic explanation, illustration upload, publish/review fields. |
| `/[locale]/admin/content/modules/[moduleId]/lessons/[lessonId]` | Lesson editor | Edit lesson content, media, vocabulary items (add/edit/remove/reorder: Spanish term, pronunciation, Darija meaning, Arabic meaning, optional example/image), provenance/source/review panel, validation checklist, publish/unpublish, archive/delete-if-unreferenced. Editing published content requires re-approval. |
| `/[locale]/admin/questions` | Question bank | Search/filter by module, lesson, status, provenance; paginated. Shows validation state. |
| `/[locale]/admin/questions/new` | Create question | Bilingual question text, module, optional lesson (must belong to module), 2–4 bilingual options with single correct answer, Darija + Spanish explanations, optional image, provenance/review fields; preview; save draft/publish (if valid). |
| `/[locale]/admin/questions/[questionId]` | Edit/preview question | Edit all fields, preview in both locales, publish/unpublish, archive/delete-if-unused, provenance panel. Editing published content requires re-approval. |
| `/[locale]/admin/readiness` | Readiness configuration | Edit thresholds, windows, weights (sum 100), state thresholds, weak/strong topic thresholds, minimum completed lessons; live example/preview from real aggregate data if available; validation + audit. Explains readiness is academy indicator. |
| `/[locale]/admin/audit` | Audit log (read-only) | Paginated table of sensitive admin actions (date, actor, action, entity, safe metadata). Supports filters. Never shows secrets/tokens. |

### 5.1 Admin route file mapping

```text
app/[locale]/(admin)/
  layout.tsx                                     # AdminShell (session UI streamed under Suspense)
  admin/page.tsx
  admin/requests/page.tsx
  admin/requests/[requestId]/page.tsx
  admin/students/page.tsx
  admin/students/[userId]/page.tsx
  admin/content/page.tsx
  admin/content/modules/new/page.tsx
  admin/content/modules/[moduleId]/page.tsx
  admin/content/modules/[moduleId]/lessons/new/page.tsx
  admin/content/modules/[moduleId]/lessons/[lessonId]/page.tsx
  admin/questions/page.tsx
  admin/questions/new/page.tsx
  admin/questions/[questionId]/page.tsx
  admin/readiness/page.tsx
  admin/audit/page.tsx
```

---

## 6. Public file mapping

```text
app/
  [locale]/
    layout.tsx                                   # Root layout, <html lang dir>, fonts, providers
    (public)/
      page.tsx                                   # /[locale]
      trial/page.tsx
      join/page.tsx
    (auth)/
      login/page.tsx
      activate/page.tsx
  api/
    auth/[...nextauth]/route.ts
    admin/media/route.ts
    media/[mediaId]/route.ts
  robots.ts
  sitemap.ts
```

---

## 7. Route handlers and server actions

### 7.1 Route handlers (non-localized under `/api`)

| Endpoint | Methods | Access | Purpose |
| --- | --- | --- | --- |
| `/api/auth/[...nextauth]` | `GET`, `POST` | Public/Auth.js | Auth.js Credentials sign-in, session, callback, sign-out endpoints. Secure cookie handled by Auth.js. |
| `/api/admin/media` | `POST` | `requireAdmin()` | Multipart image upload. Validates MIME + magic bytes + size (PNG/JPEG/WebP; no SVG/HTML), re-encodes/strips metadata when supported, stores through `StorageAdapter`, creates `MediaAsset`, audits upload. CSRF/origin check. |
| `/api/media/[mediaId]` | `GET` | Public for assets referenced by published/trial content; otherwise `requireAdmin()` | Controlled media delivery with correct `Content-Type`, `X-Content-Type-Options: nosniff`, cache headers, no directory path from user input. Draft assets are not public. |

No other REST endpoints are required. All form mutations use Server Actions (with built-in origin checks + explicit guard/Zod/service), including:

- Public: submit join request; submit trial quiz; activate account.
- Auth/profile: login/logout actions; update profile; change password.
- Learning: mark lesson started/viewed/completed; submit knowledge-check answers (server evaluates).
- Exam: start/resume attempt; save answer; submit attempt; void/restart untimed practice.
- Admin: every request/student/content/question/readiness/media mutation and invitation issuance/reissue.

**Server action rules:** every action starts with `requireStudent()` / `requireAdmin()` (or public rate-limit for join/trial/activation), validates input with the shared Zod schema, returns typed localized field/safe errors, never accepts `role`, `status`, `userId`, or score fields from the client, and writes an audit entry for admin/security-relevant operations.

---

## 8. Redirects, access failures, and error states

| Situation | Behavior |
| --- | --- |
| `/` | Redirect to `/[locale]` (default `/ar`). |
| Locale switch | Same logical route/params/query under the other locale; session cookie unchanged; in-progress attempt state remains server-side under the same `attemptId`. |
| Unauthenticated accessing student/admin page | Redirect to `/[locale]/login?callbackUrl=<relative locale path>`; after login, callback accepted only if it is an internal path beginning with `/ar/` or `/es/` and not `/login`/`/activate`. Admin login ignores callback if role mismatch. |
| Authenticated user visits `/login` | Redirect to role home (`/dashboard` or `/admin`). |
| Wrong role (student visits admin or admin visits student route) | `notFound()` (localized 404) — no resource existence details. |
| Pending/suspended/invalid-sessionVersion user | DAL rejects; redirect to login with safe "account unavailable" message. |
| Foreign `attemptId`, foreign student ID, unpublished/archived lesson/module/question | `notFound()` (404). |
| Submitted attempt opened at runner URL | Redirect to `/[locale]/attempts/[attemptId]/result`. |
| In-progress attempt opened at result URL | Redirect to runner (if still valid) or finalized result if expired. |
| Expired attempt on answer/submit/read | Server finalizes as `SUBMITTED` / `TIMER_EXPIRED`; client sees expired state and is sent to result with a clear notice. No late answer accepted. |
| Invalid/expired/used/revoked activation link | Stay on activation page with safe localized error ("This activation link is invalid or has expired. Contact the academy."). Never disclose account details. |
| Public duplicate join request | Neutral localized message that a request for this number is already being processed; no second DB row. |
| Unexpected server error | Localized error boundary with retry; generic safe message; no stack traces/secrets. Logged server-side with correlation ID. |

### 8.1 Language switch behavior details

- `next-intl` `Link`/`usePathname`/`useRouter` navigation helpers keep the current pathname and dynamic params when switching locale.
- Route handlers and Server Actions derive locale/messages server-side from the URL locale or request cookie; action revalidation paths include the locale.
- Switching language during an exam does not reset timer or answers; the runner remounts localized labels using the same persisted attempt state.

---

## 9. SEO and indexing

| Route group | Indexing | Metadata |
| --- | --- | --- |
| `/[locale]`, `/[locale]/trial` | Indexable | Localized title/description, Open Graph, canonical, `hreflang` alternates (`ar`, `es`, `x-default` → `ar`). |
| `/[locale]/join`, `/[locale]/login`, `/[locale]/activate` | Noindex | `robots: { index: false, follow: false }`; not in sitemap. |
| Student routes (`dashboard`, `courses`, `lessons`, `practice`, `simulations`, `attempts`, `history`, `readiness`, `profile`) | Noindex | Private metadata; excluded from sitemap and disallowed in `robots.txt`. |
| Admin routes (`/admin/**`) | Noindex | Private metadata; excluded from sitemap and disallowed in `robots.txt`. |
| `/robots.txt`, `/sitemap.xml` | — | Sitemap lists public landing/trial/join (localized alternates) only; robots rules are not a security control. |

- `sitemap.ts` reads only static public route list; no private IDs.
- `robots.txt` disallows `/ar/admin`, `/es/admin`, and private student segments while keeping pages accessible to authenticated users (no `noindex` conflict: use noindex meta rather than blocking crawlers from pages you want deindexed, and still disallow admin/private). Implementation in Phase 10 verifies actual headers/metadata.
- Private pages never include sensitive details in `<title>` or Open Graph tags.

---

## 10. Route coverage against the roadmap

| Prompt requirement | Route(s) |
| --- | --- |
| Landing `/` | `/` → `/[locale]` |
| Free trial `/trial` | `/[locale]/trial` |
| Join `/join` | `/[locale]/join` |
| Login `/login` | `/[locale]/login` |
| Activate `/activate` | `/[locale]/activate` |
| Student dashboard `/dashboard` | `/[locale]/dashboard` |
| Courses `/courses` | `/[locale]/courses`, `/[locale]/courses/[moduleId]` |
| Lessons `/lessons/[id]` | `/[locale]/lessons`, `/[locale]/lessons/[lessonId]` |
| Practice tests | `/[locale]/practice` + runner `/[locale]/attempts/[attemptId]` |
| Full simulations | `/[locale]/simulations` + runner/result |
| Attempt history & corrections | `/[locale]/history`, `/[locale]/attempts/[attemptId]/result` |
| Readiness `/readiness` | `/[locale]/readiness` |
| Profile | `/[locale]/profile` |
| Admin overview `/admin` | `/[locale]/admin` |
| Enrollment management `/admin/requests` | `/[locale]/admin/requests`, `/[locale]/admin/requests/[requestId]` |
| Student management | `/[locale]/admin/students`, `/[locale]/admin/students/[userId]` |
| Curriculum management `/admin/content` | `/[locale]/admin/content/**` |
| Question bank | `/[locale]/admin/questions/**` |
| Readiness configuration `/admin/readiness` | `/[locale]/admin/readiness` |
| Audit log (supporting admin security) | `/[locale]/admin/audit` |
