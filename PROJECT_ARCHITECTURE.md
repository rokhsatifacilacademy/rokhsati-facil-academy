# Rokhsati Fácil Academy — Project Architecture

> **Status:** Prompt 01 architecture baseline — awaiting approval before implementation. No application feature is implemented by this document.
> **Scope:** V1 only — Spanish driving licence **Permiso B (category B)** preparation for Moroccan and Arabic-speaking students.
> **Companion documents:** [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) · [ROUTES.md](./ROUTES.md) · [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) · [SECURITY_REQUIREMENTS.md](./SECURITY_REQUIREMENTS.md)

---

## 1. Product identity and non-negotiable rules

**Rokhsati Fácil Academy** is a bilingual educational web platform built around one methodology:

> **Spanish driving terminology → Moroccan Darija explanation → examination practice**

| Area | V1 decision |
| --- | --- |
| Licence scope | Spanish **Permiso B / category B** only. No other categories. |
| Languages | Arabic (`ar`, RTL) and Spanish (`es`, LTR). Both complete and mirrored. |
| Arabic content roles | UI chrome and question translations use Modern Standard Arabic; lesson explanations use **natural Moroccan Darija**, kept separate from Arabic translations. |
| Payments | Coordinated manually through WhatsApp. No gateway, checkout, subscription billing, or fake payment states. |
| Invitations | Admin generates and copies an activation link. Nothing claims that WhatsApp or email was sent automatically. |
| Content claims | Practice questions are academy content unless verified, licensed provenance is recorded. The UI must never imply that practice questions are official DGT exam questions without that provenance. |
| Platforms | Responsive web only. No native Android/iOS applications. |
| Data honesty | Every statistic, chart, progress value, streak, and readiness state is derived from persisted data. No seeded "fake student" activity in production and no placeholder controls. |
| Readiness | An academy preparation indicator based on configurable rules. Never presented as a guarantee of passing the official examination or as official DGT criteria. |

### 1.1 Core product capabilities

1. Public landing page, methodology explanation, trial preview, and enrollment request.
2. Free trial using real seeded content: one complete sample lesson, vocabulary cards, and a five-question quiz evaluated on the server.
3. Manual enrollment workflow: request → contact → payment confirmed manually → pending student account → single-use activation link → password created → active account.
4. Authenticated student workspace with learning progress, topic practice, full simulations, corrections, history, profile, and readiness analytics.
5. License B curriculum organized into modules and lessons with:
   - Spanish vocabulary cards: Spanish term, pronunciation, Darija meaning, Arabic meaning, optional illustration;
   - Spanish regulatory summary;
   - Darija explanation;
   - knowledge-check quiz with immediate feedback.
6. Examination engine:
   - `TOPIC_PRACTICE`: module-scoped, flexible practice, nullable `passed`;
   - `FULL_SIMULATION`: 30 questions, 30 minutes, maximum 3 incorrect answers, server-authoritative timing, detailed corrections.
7. Configurable readiness dashboard with transparent gates, weighted composite score, weak-topic detection, and next-action recommendations.
8. Complete admin dashboard for enrollment requests, students, curriculum, vocabulary, questions, test templates, readiness settings, and audit history.

---

## 2. Repository baseline and what is preserved

The repository currently contains a fresh Next.js scaffold with only framework dependencies. There is no database, authentication, i18n, or feature code yet. The five root deliverables from the earlier draft were inconsistent and are replaced by this document set.

### 2.1 Preserve unchanged in this phase

| Path | Reason |
| --- | --- |
| `next.config.ts` | Already enables `cacheComponents: true`, `partialPrefetching: true`, `experimental.agentFeedback`, and Tailwind Turbopack CSS handling. Architecture accounts for these flags. |
| `tsconfig.json` | Strict mode already enabled; `@/*` maps to the repository root. |
| `package.json` scripts and core versions | Next.js `16.5.1`, React `19.3.1`, Tailwind CSS `4.3.3`, TypeScript `^5`, ESLint `^10`. |
| `eslint.config.mjs`, `.gitignore` | Existing lint and ignore baseline; extended, not replaced wholesale. |
| `app/globals.css` | Style entry point; expanded with design tokens in Phase 1. |
| `prompts/` | Product roadmap source of truth. |
| `AGENTS.md` | Next.js agent/version guidance. |
| `public/` | Static asset directory. |

### 2.2 Starter files intentionally replaced later

`app/layout.tsx` and `app/page.tsx` are untouched in the architecture phase. They are starter placeholders (`lang="en"`, generic welcome page) and will be replaced in **Phase 1** by the locale-aware root layout and public home page under `app/[locale]/`. This is a planned replacement, not an accidental overwrite.

### 2.3 Files created/updated by this phase

- `PROJECT_ARCHITECTURE.md`
- `DATABASE_DESIGN.md`
- `ROUTES.md`
- `IMPLEMENTATION_PLAN.md`
- `SECURITY_REQUIREMENTS.md`

No application code, dependency, database migration, or environment secret is added in Prompt 01.

---

## 3. Technology stack and version policy

All packages are installed in their designated phase using **exact pinned versions** (or tightly pinned minor versions where appropriate). `latest` tags must not be used blindly.

| Layer | Technology | Version policy / notes |
| --- | --- | --- |
| Framework | Next.js App Router | Existing `16.5.1`. Uses `proxy.ts` (not `middleware.ts`), async request APIs, Cache Components, Partial Prefetching. |
| UI runtime | React | Existing `19.3.1`. |
| Language | TypeScript | Strict mode already enabled. No `any` escapes in application code. |
| Styling | Tailwind CSS v4 | Existing `4.3.3` with `@tailwindcss/turbopack`. Logical properties for RTL/LTR. |
| Components | shadcn/ui + Radix UI | Components are copied into `components/ui/` and owned by the project. |
| Icons | Lucide React | `lucide-react`, pinned at installation. |
| i18n | `next-intl` v4 | Pin exact v4 release compatible with Next.js 16 (v4.17.x verified as supporting Next 16 in registry/docs research). |
| Validation | Zod | v4.x pinned. Shared client/server schemas. |
| Forms | React Hook Form | v7.x pinned, with Zod resolver. |
| Database | PostgreSQL | Managed production instance; local development via Docker or local Postgres. |
| ORM | Prisma ORM v7 | Pin `prisma`, `@prisma/client`, and `@prisma/adapter-pg` to the **same stable 7.x** version (currently `7.10.1`). Do not install `prisma@latest`, which may resolve to an 8.x release candidate. Use `prisma-client` generator with explicit `output` and `prisma.config.ts`. |
| Auth | Auth.js (`next-auth`) | Credentials provider + JWT session strategy. Pin an exact v5 beta release verified against Next.js 16/React 19 in a Phase 2 compatibility check. No Auth.js adapter and no Auth.js session/account tables are required with Credentials + JWT. |
| Password hashing | `bcryptjs` | Pure-JS bcrypt, cost factor **12**. (Node-native `bcrypt` is an acceptable alternative only if the deployment runtime is verified; behaviour and cost remain the same.) |
| Media images | Storage adapter + image inspection | Filesystem adapter for local development; production provider is an explicit pre-production decision. Optional `sharp` for decode/re-encode validation. |
| Lint/format | ESLint + Prettier | Prettier added in Phase 1 with Tailwind class sorting. |

### 3.1 Known compatibility risks

- **Auth.js v5 beta**: Credentials + JWT App Router integration must be smoke-tested early in Phase 2 against Next.js 16 and React 19. Pin exact beta version. Do not use `@auth/prisma-adapter` (its peer range stops at Prisma 6 and is unnecessary here).
- **Prisma 7 breaking changes**: datasource URL lives in `prisma.config.ts`; generator is `prisma-client` with required `output`; runtime client requires a driver adapter (`@prisma/adapter-pg`). Keep CLI, client, and adapter versions aligned.
- **Next.js 16 Cache Components**: authenticated/session data that reads request headers or cookies must render inside `<Suspense>` boundaries or be explicitly uncached. User-specific data must never be placed in a global cache.
- **Partial Prefetching**: navigations may prefetch static shells; dynamic auth/data regions stream into Suspense boundaries. This is beneficial, but requires deliberate loading skeletons and no authorization decisions in client components.

---

## 4. System context

```mermaid
flowchart LR
  Student[Student / Visitor<br/>Arabic or Spanish browser] -->|HTTPS| Web[Next.js App Router<br/>UI, Server Actions, Route Handlers]
  Admin[Academy Administrator] -->|HTTPS| Web
  Web -->|Prisma 7 + adapter-pg| DB[(PostgreSQL)]
  Web -->|StorageAdapter| Media[(Media storage<br/>local dev / object storage prod)]
  Web -.->|manual enrollment handoff link| WA[WhatsApp client / academy number]
  Admin -.->|manual copy of activation link| WA
  Web -.->|optional future adapter; NOT in V1| Email[No automated email or WhatsApp sending]
```

**Architectural style:** a modular monolith inside one Next.js application. Business domains are separated by folders and server-only modules, not by separate deployable services.

**No automated messaging in V1.** The enrollment confirmation exposes a `wa.me` link with a prefilled message and request reference. The student must open WhatsApp and send it. Activation links are displayed/copied by the administrator and sent manually.

### 4.1 Trust boundaries

| Boundary | Rule |
| --- | --- |
| Browser → Next.js server | All input untrusted. Validate with Zod on the server; authorize in every server action, route handler, and data-access call. |
| Client UI → exam engine | Client never receives correct-answer positions or explanations before they are allowed by the attempt state and feedback mode. Scoring and timing are server-side. |
| Next.js server → PostgreSQL | Only server-only modules access Prisma. Database credentials never reach the client bundle. |
| Next.js server → media storage | Private storage credentials server-side only. Uploads are admin-only and validated by content, not just extension. |
| Proxy → authorization | `proxy.ts` handles locale routing and optimistic cookie presence checks only. It is **not** an authorization boundary. |

---

## 5. Layered architecture and directory plan

```text
app/
  [locale]/
    layout.tsx                  # Root layout: <html lang dir>, fonts, NextIntlClientProvider
    page.tsx                    # Landing page
    (public)/                   # trial, join, activate, login
    (student)/                  # dashboard, courses, lessons, practice, simulations, attempts, readiness, profile
    (admin)/admin/              # admin dashboard and management screens
  api/
    auth/[...nextauth]/route.ts # Auth.js handlers
    admin/media/route.ts        # Admin image upload (authenticated)
    media/[mediaId]/route.ts    # Controlled media delivery
  globals.css
proxy.ts                        # next-intl locale routing + optimistic cookie checks only
auth.ts                         # Auth.js configuration (server-only)
prisma.config.ts
prisma/
  schema.prisma
  migrations/
  seed.ts
  seed/content/                 # Structured, importable seed content (not official DGT claims)
messages/
  ar.json
  es.json
i18n/
  routing.ts
  navigation.ts
  request.ts
lib/
  env.ts                        # Server env validation (Zod)
  db.ts                         # PrismaClient singleton with @prisma/adapter-pg
  validation/                   # Shared Zod schemas (form + server)
  generated/prisma/             # Generated Prisma client (ignored by git)
  utils.ts
server/
  auth/                         # Auth.js helpers and DAL guards (requireStudent, requireAdmin)
  data/                         # Prisma data-access functions (the only DB entry point)
  services/                     # Transactional use cases (enrollment, activation, attempts, admin)
  domain/                       # Pure domain logic: exam rules, readiness evaluator, status transitions
  audit.ts
  rate-limit.ts
  storage/                      # StorageAdapter interface + filesystem/object implementations
  errors.ts                     # Safe error model and localization keys
features/
  public/                       # Landing, trial, enrollment components
  auth/                         # Login, activation, password forms
  learning/                     # Courses, lessons, vocabulary, knowledge checks, progress
  exam/                         # Runner, timer, navigation, results, corrections, history
  readiness/                    # Readiness cards, gates, topic analytics, accessible charts
  admin/                        # Requests, students, content, questions, readiness config, audit
components/
  ui/                           # shadcn/ui primitives
  layout/                       # Public header/footer, student shell, admin shell, locale switcher
  shared/                       # BilingualText, DataTable, EmptyState, ErrorState, ConfirmDialog, etc.
```

### 5.1 Layer responsibilities

| Layer | Owns | Must not do |
| --- | --- | --- |
| `app/` routes | Composition, layout, metadata, Suspense boundaries, calling services/DAL | Contain scoring formulas or raw database queries |
| `features/` components | Feature UI, local interactions, forms | Import Prisma or server secrets; compute authoritative results |
| `server/domain/` | Pure TypeScript rules (scoring, readiness, status transitions, token rules) | Touch DB, cookies, or React |
| `server/data/` | Prisma reads/writes, ownership filters, transactions | Accept raw unvalidated input or make UI decisions |
| `server/services/` | Orchestrate validation, auth guards, domain logic, transactions, audit | Trust caller-supplied role/status |
| `server/auth/` | Session verification and server-side guards | Cache authorization decisions across requests |
| `i18n/` + `messages/` | Locale routing, UI message catalogs, formatting | Store educational content (content lives in DB) |

Dependency direction: `app` → `features` → (server actions / services) → `server/services` → `server/domain` + `server/data` → Prisma. Server-only modules import `server-only`; no client component may import `lib/db.ts`, `auth.ts`, or `server/**`.

---

## 6. Rendering, caching, and Next.js 16 conventions

1. **Locale is always explicit in the URL** (`/ar/...`, `/es/...`). `proxy.ts` handles `next-intl` routing. `/` redirects to a supported locale (default `ar`; may honor the locale preference cookie).
2. **Root layout lives under `app/[locale]/layout.tsx`**. It validates the locale, calls `setRequestLocale`, sets `<html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>`, and loads locale-appropriate fonts.
3. **Auth is read through `auth()` in server-only code**, then the user's role/status/sessionVersion are re-read from PostgreSQL in the DAL. Adding or changing role/status takes effect immediately; a JWT claim is never the final authority.
4. **Cache Components compatibility:** authenticated shells and any component calling `auth()`, `cookies()`, or `headers()` are wrapped in `<Suspense>` with meaningful skeletons. Static public sections can be prerendered. `cacheComponents` remains enabled; `force-dynamic` is not used as a blanket workaround.
5. **Caching rules:**
   - Public curriculum content may use `'use cache'` with locale parameters and cache tags (`modules`, `lessons`, `questions`), invalidated when admins publish/unpublish. Never cache private or user-scoped data in a shared cache entry.
   - Readiness and exam data are always evaluated per authenticated `userId` from live rows.
   - If a cached helper is ever used for user data, its cache key must include `userId` and `sessionVersion`; default is no cache.
6. **Partial Prefetching:** links to student/admin areas may prefetch static layout shells. Sidebars and session-dependent regions stream under Suspense; unauthorized users are rejected on the server even if a shell was prefetched.
7. **Route handlers vs Server Actions:**
   - Auth.js owns `app/api/auth/[...nextauth]/route.ts`.
   - Media upload and controlled media delivery use route handlers.
   - All other mutations (enrollment, activation, profile, lesson progress, exam answers/submission, admin actions) are Server Actions or authenticated route handlers that share the same Zod schema, guard, service, and audit path.
   - No GET request mutates state.
8. **Next.js 16 APIs:** route `params`/`searchParams` are awaited; `cookies()`/`headers()` are async; `proxy.ts` replaces `middleware.ts`.

---

## 7. Authentication and authorization architecture

### 7.1 Authentication

- **Provider:** Auth.js Credentials (email + password).
- **Session strategy:** JWT, stored in an `HttpOnly`, `Secure` (production), `SameSite=Lax` cookie. Maximum age: **8 hours**. No database session adapter.
- **Login identifiers:** normalized lowercase email and password. Phone is collected for academy contact and admin search, not for primary login.
- **Password hashing:** bcrypt cost 12. Pending accounts have `passwordHash = NULL` and cannot log in. Active/suspended accounts have a hash.
- **Failed logins:** generic error (`invalid email or password`) for unknown email, wrong password, pending, or suspended status. A dummy bcrypt comparison runs for unknown emails to reduce timing/enumeration differences. Rate limits and temporary lockouts are stored in PostgreSQL (`RateLimitBucket`).
- **JWT contents:** minimal stable identifiers (`sub`, `sessionVersion`, optional display hint). Role from token is treated only as a UI hint until DB revalidation.
- **Per-request revalidation (DAL guard):** load user from DB by `sub`; require `ACTIVE` plus matching `sessionVersion`; expose typed `actor`. Pending or suspended accounts are rejected even with a valid JWT.
- **Session invalidation:** `sessionVersion` increments on activation, password change, suspension/reactivation, and role changes. Logout clears the cookie; because JWT is stateless, a copied token revoked only by cookie clearing remains valid until expiry unless `sessionVersion` is bumped. Short max-age plus DB status checks bound this risk; sensitive changes bump `sessionVersion`.

### 7.2 Authorization

| Guard | Allowed actor | Enforcement point |
| --- | --- | --- |
| Public | Any visitor | No session required; only published/trial-flagged content exposed |
| `requireStudent()` | `ACTIVE` + `STUDENT` | Every student page, action, and DAL call; enforced server-side |
| `requireAdmin()` | `ACTIVE` + `ADMIN` | Every `/admin/**` page, server action, and `/api/admin/*` route handler |
| Ownership checks | Owner of attempt/profile/password | DAL filters by `actor.userId`; never trust a client-provided attempt/user ID |

- Admins are seeded/created through an explicit operational procedure; self-registration cannot create `ADMIN`.
- Students cannot modify their own `role`, `status`, or activation state via mass assignment; inputs use explicit field allow-lists.
- `proxy.ts` only redirects unauthenticated-looking requests using cookie presence as an optimistic UX hint and handles locale. Real authorization always occurs in server components/actions/DAL.

### 7.3 Enrollment and activation flow

```text
Visitor submits /join
  → Zod validation + rate limit + duplicate-active-request check
  → JoinRequest created with status NEW
  → Confirmation + manual WhatsApp handoff link (not auto-sent)

Admin (Phase 8 UI; service exists from Phase 2):
  NEW → CONTACTED → PAID (manual payment confirmation)
  Admin creates pending student account from a PAID request
  → User(status=PENDING, passwordHash=NULL) linked to JoinRequest
  → 256-bit random activation token generated; SHA-256 hash stored only
  → token expires after configured TTL (default 72h)
  → JoinRequest remains PAID, activationInvitationIssuedAt recorded
  → admin displays/copies link once (fragment URL) for manual sending

Student opens /[locale]/activate#token=...
  → client reads fragment, immediately clears it from history, never logs it
  → submits token + new password via HTTPS to server action
  → server hashes token, validates unused/unrevoked/unexpired token + PENDING user
  → transaction: set passwordHash, status=ACTIVE, bump sessionVersion,
    mark token used, revoke any other live tokens, set JoinRequest ACTIVATED
  → redirect to login
```

Reissuing an invitation is admin-only, revokes all existing unused tokens, and generates a new one. Reissuing does not change the JoinRequest status. Full token rules are in [SECURITY_REQUIREMENTS.md](./SECURITY_REQUIREMENTS.md).

---

## 8. Bilingual and RTL architecture

### 8.1 Localization layers

| Layer | Mechanism |
| --- | --- |
| UI strings | `next-intl` message catalogs `messages/ar.json` and `messages/es.json`; both dictionaries must contain the same keys. |
| URLs | Always locale-prefixed: `/ar/...` and `/es/...`. Invalid locale segments return 404. |
| 404 handling | Unmatched URLs render `app/global-not-found.tsx`, which reads the locale header set by `next-intl` and returns a full localized HTML document. Route-level `notFound()` calls use `app/[locale]/not-found.tsx`. |
| Direction | `<html dir="rtl">` for `ar`, `<html dir="ltr">` for `es`; layouts use CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`). |
| Educational content | Stored in bilingual database columns (Arabic, Spanish, Darija fields as defined in `DATABASE_DESIGN.md`). Never hardcoded in components. |
| Fonts | Arabic UI/content: Cairo or IBM Plex Sans Arabic. Spanish/Latin: Inter or Plus Jakarta Sans. Loaded via `next/font` with appropriate subsets and CSS variables. |
| Formatting | Numbers, dates, durations, percentages via `next-intl` formatters per locale. |

### 8.2 Embedded language runs

Content includes mixed scripts and directions by design. Components enforce direction locally:

- **Spanish terms, questions, and explanations inside an Arabic (RTL) UI** are wrapped by `<SpanishText>` / `<LtrText>` rendering `lang="es" dir="ltr"`.
- **Darija/Arabic explanations inside a Spanish (LTR) UI** are wrapped by `<ArabicText>` / `<RtlText>` rendering `lang="ar" dir="rtl"`.
- **Spanish vocabulary cards** always show: `termEs` (`lang="es" dir="ltr"`), pronunciation, Darija meaning (`lang="ar" dir="rtl"`), Modern Standard Arabic meaning, optional illustration.
- **Question display** uses the locale's primary language with the other language available (Spanish original always accessible; Arabic UI shows Arabic question and can expand Spanish original).
- **Result corrections** show the original question, selected answer, correct answer, Darija explanation, and Spanish explanation in both locales, each in its proper direction.
- **User-generated/input values** (names, notes, cities, phone) are rendered direction-isolated to prevent bidi layout corruption.

### 8.3 Preserving auth and exam progress across language switch

- Locale switching uses `next-intl` navigation helpers, keeps the same logical route and identifiers, preserves the session cookie (cookies are shared across both locale prefixes), and never resets in-progress attempt state (attempt state lives on the server keyed by attempt ID).
- For an authenticated user, changing locale updates `User.preferredLang` through a guarded server action; the URL remains the primary locale source.
- Draft form values survive a locale switch where practical (client state keyed by route), but no server progress is lost.

### 8.4 Message and content completeness

- CI/validation script compares key sets in `messages/ar.json` and `messages/es.json` and fails on missing/extra keys.
- Publishing validation for lesson/question content requires all required Arabic, Spanish, and Darija fields (see `DATABASE_DESIGN.md`).
- Arabic UI uses natural MSA; Darija is authored/reviewed by a Darija-fluent educator, not machine-translated MSA.

---

## 9. Reusable component architecture

### 9.1 Component layers

| Layer | Examples | Server/Client guidance |
| --- | --- | --- |
| `components/ui` | Button, Input, Select, Textarea, Dialog, AlertDialog, DropdownMenu, Tooltip, Sonner/Toast, Form, Label, Card, Badge, Progress, Skeleton, Table, Tabs, Sheet, Breadcrumb | Mostly client primitives from shadcn/ui/Radix; composed by server components |
| `components/layout` | `PublicHeader`, `PublicFooter`, `StudentShell`, `AdminShell`, `LocaleSwitcher`, `UserMenu`, `MobileNav` | Shell is server-rendered; interactive menus/switcher are small client islands |
| `components/shared` | `BilingualText`, `SpanishText`, `ArabicText`, `PageHeader`, `StatCard`, `DataTable`, `Pagination`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `StatusBadge`, `DirectionalMarkdown` | Server by default; only interactive table controls use client boundary |
| `features/auth` | `LoginForm`, `ActivationForm`, `ChangePasswordForm` | Client forms using RHF + Zod resolver; server actions perform real work |
| `features/public` | Landing sections, `TrialLesson`, `TrialQuiz`, `JoinForm`, `WhatsAppHandoffCard` | Content SSR; quiz/form interactive |
| `features/learning` | `ModuleCard`, `LessonView`, `VocabularyCard`, `VocabularyList`, `DarijaExplanation`, `KnowledgeCheck`, `CompleteLessonButton`, `LessonNavigation` | Server-rendered content; quiz/buttons client islands |
| `features/exam` | `ExamRunner`, `QuestionCard`, `QuestionNavigator`, `ExamTimer`, `SubmitExamDialog`, `AttemptResult`, `CorrectionList`, `AttemptHistoryTable` | Runner/timer/nav are client; answers persist through server endpoints; results server-rendered |
| `features/readiness` | `ReadinessSummary`, `GateChecklist`, `ReadinessScoreBreakdown`, `TopicPerformanceChart`, `WeakTopicList`, `NextActionCard`, `TrendChart` | Server-rendered; charts are accessible client components with a data-table fallback |
| `features/admin` | `RequestTable`, `RequestDetail`, `StudentTable`, `StudentDetail`, `ModuleEditor`, `LessonEditor`, `VocabularyEditor`, `QuestionEditor`, `QuestionPreview`, `MediaUploader`, `ReadinessConfigForm`, `AuditTable` | Forms/tables interactive; all mutations validated and authorized server-side |

### 9.2 Shared component contracts

- **`DataTable`:** URL-driven search, filter, sort, and pagination (`searchParams`) so admin/student tables are shareable, back-button friendly, and server-paginated. Never loads all rows into the browser.
- **`ConfirmDialog`:** mandatory for destructive/irreversible admin actions (reject request, suspend student, reissue invitation, delete/archive content, unpublish).
- **`DirectionalMarkdown`:** renders authored lesson content from a constrained Markdown subset via a safe renderer; raw HTML is not allowed. Lists and headings inherit locale direction; embedded Spanish terms use `SpanishText`.
- **`AccessibleChart`:** every chart has a title, summary, keyboard/table fallback, and does not rely on color alone. Readiness numbers and state are always available as text.
- **Forms:** React Hook Form + shared Zod schema; server re-validates the same schema and returns field-level errors localized through message keys. Submit buttons show loading and disable duplicate clicks; success/error toasts announce via ARIA live regions.
- **Server vs Client:** default to Server Components. Add `"use client"` only at interactive leaves. Never pass answer keys, password hashes, internal notes, or full user records into client props.

### 9.3 Design system direction (executed in Phase 1)

Follows Prompt 02: editorial, trustworthy, mobile-first; navy `#06264d`, secondary navy `#10294a`, warm yellow `#ffc900`, background `#f3f5f8`, surface `#ffffff`, text `#10294a`, secondary text `#667085`, borders `#e4e8ef`. No neon gradients, glassmorphism, floating blobs, excessive animation, or decorative emojis. Touch targets, visible focus rings, dark text contrast, and logical spacing are verified in both directions.

---

## 10. Domain architecture summary

### 10.1 Curriculum and lessons

- `Module` → ordered `Lesson`s → normalized `VocabularyItem`s; `LessonProgress` is unique per `(userId, lessonId)`.
- All published modules are available to active students; no artificial sequential locking is invented. "Locked" in UI means unpublished/unavailable or not entitled (visitor vs active student). Visitors can access only content explicitly flagged for free trial.
- Completing a lesson is idempotent; reviewing it updates `lastViewedAt` without erasing `completedAt`.
- The free trial uses actual seeded content: one published trial lesson, its vocabulary, and five published knowledge-check questions. Trial quiz submission is evaluated server-side; no account is created.

### 10.2 Examination engine

- `Test` rows are configurable templates. Default seeded full simulation: 30 questions, 30 minutes, max 3 incorrect, end-of-test feedback, randomized question order. Topic practice: module-scoped, configurable count (seed: 10 questions, untimed, nullable pass/fail).
- Starting an attempt snapshots test rules, question text/options, explanations, module IDs, and media references into `TestAttempt`, `AttemptQuestion`, `AttemptOption`, and `AttemptAnswer`. Later edits to the question bank never alter an existing attempt's result.
- **Server-authoritative timer:** `expiresAt` computed server-side at start. The client countdown is informational; answer and submit calls check server time inside a transaction. Expired attempts are finalized as `SUBMITTED` with `reason = TIMER_EXPIRED`.
- **Scoring:** one point per correct answer. Unanswered questions count as incorrect (0 points and toward the error limit). Full simulation passes when `incorrectCount <= maxIncorrectAnswers` (default 3). Percentage is reported separately and is never confused with the pass condition. Topic practice reports correct/incorrect and percentage with `passed = NULL` unless a future template explicitly defines a pass rule.
- Detailed corrections are released only after submission (or immediately for a locked immediate-feedback practice answer). Full simulation never exposes keys/explanations while in progress.
- History lists only the student's own attempts; admin can view student history from admin pages without editing results.

### 10.3 Readiness evaluation

- Readiness is a derived value computed server-side on read from real `LessonProgress`, published curriculum, and valid `SUBMITTED` attempts using the active `ReadinessConfig`. It is not stored as editable/fake progress.
- State precedence: `NOT_STARTED` (no lesson progress and no valid attempts) → `READY` (all gates) → `ALMOST_READY` (score ≥ almost-ready threshold) → `NEEDS_IMPROVEMENT` (has a valid attempt and score below the needs-improvement threshold) → `LEARNING_IN_PROGRESS`.
- The weighted 0–100 score, gate definitions, weak-topic thresholds, and initial criteria (90% curriculum, 5 passed simulations, 80% recent simulation pass rate, configurable minimum completed lessons) are specified in [DATABASE_DESIGN.md](./DATABASE_DESIGN.md#8-readiness-evaluation-specification) and mirrored by admin settings.
- Weak-topic detection groups corrected answers by snapshotted module and recommends real next actions (unfinished lesson, weak module lesson/practice, or next simulation). Insufficient data shows explanatory empty states, never fabricated scores.

### 10.4 Content governance and provenance

- Lessons and questions carry `provenanceKind`, optional source citation (`sourceTitle`, `sourceUrl`, `sourceAccessedAt`), `reviewStatus`, reviewer/timestamp, and `isOfficialDgt`.
- Publishing requires `reviewStatus = APPROVED`, a reviewer, review date, and valid required content/options. Editing published content returns it to `NEEDS_REVIEW` and unpublishes it until re-approved; historical attempts keep snapshots.
- `isOfficialDgt` can only be true for `OFFICIAL_LICENSED` provenance with source citation, enforced by service and database checks. Seed/practice content defaults to `ACADEMY_AUTHORED` and is labeled practice material, never official DGT questions.
- Every question belongs to a module and optionally to a lesson (for lesson knowledge checks). There is no `Question.testId`; tests select from eligible published questions.

### 10.5 Admin operations

- Enrollment: search/filter/sort requests, view details, internal notes, mark contacted, confirm manual payment, reject, create pending account from PAID request, generate/copy/reissue activation link. Status `ACTIVATED` is set only when the student actually activates, not when the link is issued.
- Students: search, profile/progress/attempts/readiness view, suspend, reactivate. Never shows password hashes.
- Curriculum and question bank: create/edit/reorder/publish/unpublish/archive; safe deletion rules preserve progress and attempt history; publish validation checks bilingual content, provenance/review, options, and lesson knowledge-check counts.
- Readiness config: validated, single active config, audited changes.
- Every sensitive admin action writes an `AuditLog` entry inside the same transaction or immediately with the mutation.

---

## 11. Gaps, risks, and decisions required from the product owner

| # | Gap / risk | Current architecture decision | Needed by |
| --- | --- | --- | --- |
| 1 | Initial value for `minCompletedLessons` is not specified in the roadmap | Seed `ReadinessConfig.minCompletedLessons = 0` (gate disabled until configured). The owner should set a real value before launch; admin can edit it. | Before Phase 7 readiness release |
| 2 | Invitation delivery channel is not provided, and automated WhatsApp/email is out of scope | Admin copies a one-time fragment activation link and sends it manually. UI says "copy link"; no "sent" claim. | Accepted for V1 |
| 3 | Self-service "forgot password" flow is not specified | Not implemented in V1. Logged-in users can change password in profile. Admin never sees passwords. Owner must decide whether an admin-assisted reset is needed and approve a secure flow before launch. | Before production launch |
| 4 | No automated message provider exists | Confirmation and activation are copy/open-WhatsApp handoffs only. No fake delivery status. | Accepted for V1 |
| 5 | Media storage provider is not specified | Storage adapter boundary; filesystem adapter only for local/single-node development. Choose production object storage with private credentials and CDN/controlled delivery before production. | Before Phase 8 media go-live / Phase 10 deployment |
| 6 | Prisma version drift (`prisma@latest` may be 8.x RC while client is 7.x) | Pin all Prisma packages to matching stable 7.x versions; never rely on `latest`. | Phase 2 install |
| 7 | Auth.js v5 beta compatibility with Next 16 | Pin exact verified beta; Phase 2 compatibility smoke test before building auth screens. Do not add Prisma adapter. | Phase 2 start |
| 8 | Cache Components + auth: risk of accidentally caching private data or misusing Suspense | Server-only DAL; private reads uncached and wrapped in Suspense; explicit cache tags only for public content; code review checklist. | Every phase |
| 9 | Clock skew / disconnected client near exam expiry | Server time is authoritative; late answers rejected after finalize; timer re-syncs from server; expired attempts finalized lazily on next mutation/read. Optional scheduled cleanup is non-critical. | Phase 6 |
| 10 | Rate limiting in PostgreSQL adds load and depends on deployment DB | Fine for V1 scale; atomic upserts and cleanup indexes. Revisit Redis/edge limiter if traffic grows. | Phase 2 & Phase 10 |
| 11 | JWT logout cannot revoke a stolen token before expiry by itself | Short 8h session, DB re-check of status/sessionVersion each request, bump sessionVersion on security events. | Phase 2 |
| 12 | Legal/privacy pages and exact data-retention policy are not specified | Do not invent legal claims. Owner supplies privacy/terms content and retention expectations before production. | Before Phase 10 launch |
| 13 | Content accuracy and Darija quality require human expertise | Review workflow enforced in data model; seed content is minimal academy-authored practice material; Prompt 11 performs professional content audit/expansion and flags items needing expert review. | Phase 9 and ongoing |

---

## 12. Quality attributes and verification approach

- **Security:** server-side auth/Zod/authorization, bcrypt 12, hashed single-use activation tokens, rate limiting, CSRF/origin protections, parameterized Prisma queries, strict security headers, upload validation. Detailed acceptance criteria: [SECURITY_REQUIREMENTS.md](./SECURITY_REQUIREMENTS.md).
- **Accessibility:** WCAG 2.2 AA target; semantic landmarks, keyboard operation, visible focus, labelled forms, dialogs with focus trapping and Esc, accessible timer announcements that do not beep excessively, charts with text/table alternatives, both RTL and LTR verified.
- **Mobile-first:** target common phones and slow networks; no horizontal overflow with long Arabic/Spanish strings; touch-friendly exam navigation; responsive admin tables/cards.
- **Performance:** Server Components by default, minimal client JS, indexed queries, pagination for admin lists, snapshot-based results, image optimization/sizing, font subsetting. No unbounded queries in student/admin dashboards.
- **SEO:** localized metadata and `hreflang` for public pages; sitemap/robots; private student/admin routes excluded from indexing; no indexable duplicate content across roles.
- **Testing:** pure domain unit tests (scoring, timer/expiry logic, readiness evaluator, state transitions); integration tests on a real PostgreSQL test database for transactions/constraints; end-to-end tests for enrollment, activation, login/logout, lesson progress, practice, simulation, admin actions; security/authorization negative tests; RTL/LTR visual and manual checks.
- **Observability:** structured server logs without secrets/tokens/passwords; error monitoring added in deployment phase; audit log view for admin.

---

## 13. Delivery sequence

Implementation proceeds in the phased order defined in [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), corresponding to Prompts 02–12:

1. Foundation & design system (Prompt 02)
2. Database, authentication & activation backend (Prompt 03)
3. Public website, free trial & enrollment (Prompt 04)
4. Student dashboard & workspace (Prompt 05)
5. LMS & interactive lessons (Prompt 06)
6. Examination engine & simulations (Prompt 07)
7. Readiness evaluation & analytics (Prompt 08)
8. Complete administration dashboard (Prompt 09)
9. Professional Spanish driving theory content (Prompt 11)
10. Production audit, testing & deployment (Prompt 10)
11. Premium polish & UX refinement (Prompt 12)

No phase starts before the previous phase's exit criteria and verification pass. Prompt 01 ends here; the next action is Phase 1 only.
