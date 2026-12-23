# Rokhsati Fácil Academy — Security & Data-Integrity Requirements

> **Status:** Mandatory requirements for all phases. A phase that violates these requirements is not complete.
> **Companion docs:** [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) · [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) · [ROUTES.md](./ROUTES.md) · [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)

---

## 1. Security objectives and threat model

### 1.1 Assets to protect

- Student and administrator accounts, password hashes, sessions, and activation tokens.
- Correct answers, unreleased corrections, in-progress attempts, and authoritative scores/timers.
- Student personal data (name, email, WhatsApp phone, city, enrollment notes, progress, results).
- Academy content, provenance metadata, readiness configuration, and audit history.
- Database, media storage, and environment secrets.

### 1.2 Threat actors

| Actor | Examples of abuse |
| --- | --- |
| Anonymous visitor | Spam enrollment requests, brute-force login/activation, quiz scraping, answer-key extraction, path traversal/uploads, XSS via form inputs, trial access to paid content |
| Authenticated student | Access another student's attempts/profile, tamper with scores/timers/answers, submit twice, extend time, change role/status, read unreleased keys/explanations, bypass readiness gates |
| Suspended/pending account | Use a previously issued JWT, replay activation link, access student routes |
| Malicious/compromised admin session | Abuse must still be bounded and audited; least privilege, no password/token-hash exposure, explicit confirmations, append-only audit log |
| External attacker | Credential stuffing, CSRF, SQL injection, XSS, insecure headers, leaked secrets/logs, upload-based attacks |
| Accidental insider | Fake/misleading content claims, leaked env files, destructive content deletion, misconfigured DB permissions |

### 1.3 Non-goals in V1

- Online payment processing/subscription billing (none exists; manual verification only).
- Automated WhatsApp/email messaging (none exists; manual copy/open-WhatsApp handoffs only).
- Multi-factor authentication (not requested; see residual risks).
- Native mobile apps.

---

## 2. Authentication and session security

### 2.1 Password storage and policy

- Hash passwords with **bcrypt cost factor 12** (`bcryptjs` pinned; verified per-request hashing performance acceptable). Never store, log, email, or display plaintext passwords. Never expose password hashes to any client/admin UI.
- Password policy for activation and password changes:
  - minimum **12 characters**;
  - maximum **72 UTF-8 bytes** (bcrypt truncation boundary);
  - allow spaces and passphrases; no arbitrary special-character requirement or forced rotation;
  - confirmation must match; reject passwords matching the user's email or trivial strings (server-side check + clear localized error).
- `User.passwordHash` is `NULL` while `PENDING` and non-null for `ACTIVE`/`SUSPENDED` (DB check). Pending accounts cannot log in.
- Password hashes use `@db.VarChar(100)` (bcrypt output is 60 chars). Never use a fast hash (SHA/MD5) for passwords.

### 2.2 Login behavior

- Credentials provider email + password; normalize email lowercase/trimmed on input and storage (`User_email_lowercase_check`).
- For unknown email, wrong password, pending account, and suspended account, return the **same generic error** ("Invalid email or password") with a dummy bcrypt comparison for unknown emails to reduce timing differences.
- Only `status = ACTIVE` accounts receive a session. Check status and `sessionVersion` in the DAL on every request.
- Run rate limiting before expensive bcrypt verification when a bucket is already blocked (avoid CPU DoS).
- Update `lastLoginAt` only on successful login. Do not log passwords or credential payloads.
- Auth.js route handlers handle CSRF/session correctly; login/logout are never GET mutations.

### 2.3 Sessions (JWT + DAL revalidation)

- Auth.js JWT session strategy, `httpOnly: true`, `sameSite: "lax"`, `secure: true` in production, `__Secure-authjs.session-token` cookie prefix where Auth.js supports it; path `/`; maximum age **8 hours**.
- JWT contains minimal identifiers (`sub`, `sessionVersion`, optional display hint). It contains no password hashes, activation tokens, or authoritative role decisions.
- **Every protected server operation** calls a guard (`requireStudent`, `requireAdmin`) that:
  1. reads the Auth.js session server-side;
  2. loads the user from PostgreSQL by id via Prisma;
  3. verifies `status = ACTIVE`, expected role, and `sessionVersion` equality;
  4. returns a narrow `Actor` object (`userId`, `role`, `preferredLang`).
- JWT claims for role/status are never trusted for authorization. Changing DB role/status takes effect immediately.
- Increment `sessionVersion` on: activation, password change, suspension, reactivation, and role changes. Incrementing invalidates all existing JWTs for that user.
- Logout clears the session cookie. Because JWT is stateless, a stolen JWT remains valid until max-age unless `sessionVersion` is bumped; short 8h lifetime plus DB checks bound the risk. Sensitive changes must bump `sessionVersion`.
- No Auth.js adapter/session tables are used. Do not install `@auth/prisma-adapter`.
- Never place session-dependent UI outside a server guard; never cache session/user data in shared caches (see architecture Cache Components rules).

### 2.4 Account lifecycle transitions

| Transition | Actor | Requirements |
| --- | --- | --- |
| Create `PENDING` account | ADMIN from `PAID` JoinRequest | Transactional; unique email/phone; `passwordHash = NULL`; link request; issue activation token; audit. |
| `PENDING` → `ACTIVE` | Student via valid activation token | Atomic token consumption + password set + JoinRequest `ACTIVATED` + `sessionVersion += 1`; audit. |
| `ACTIVE` → `SUSPENDED` | ADMIN | Confirmation; audit; `sessionVersion += 1`; revoke unused activation tokens (none expected); existing sessions rejected by DAL. |
| `SUSPENDED` → `ACTIVE` | ADMIN | Confirmation; audit; `sessionVersion += 1`; password retained. |
| Role change | Operational/DB procedure only | Not exposed in V1 UI; audited; `sessionVersion += 1`. |
| `PENDING` account never activated | Admin rejects/reopens request as allowed | Do not silently delete audit/history; pending account remains pending unless an explicit secure cleanup procedure is approved. |

Admin cannot suspend themselves or remove the last active admin through UI actions; prevent lockout.

---

## 3. Authorization requirements

1. **Server-side enforcement on every page, Server Action, and route handler.** Proxy/middleware is only locale routing and optimistic redirects; never the sole authorization layer.
2. Role/ownership matrix:
   - Public pages/actions expose only published content and explicitly `isFreeTrial` lessons/questions.
   - `requireStudent()` for every `(student)` page, student action, and student data query.
   - `requireAdmin()` for every `(admin)` page, admin action, `/api/admin/*` route handler, and admin data query.
   - Student-owned resources (`TestAttempt`, `AttemptQuestion`, `AttemptAnswer`, `LessonProgress`, profile) are queried with `where: { id, userId: actor.userId }` or equivalent. Never fetch by client ID then check ownership in the browser.
   - Admin student views accept `userId` only after `requireAdmin()`; do not expose password hashes/tokens. Admin audit/notes are admin-only.
3. **Object-level authorization (IDOR/BOLA):** every dynamic route (`attemptId`, `moduleId`, `lessonId`, `requestId`, `userId`, `questionId`) validates ID format and ownership/visibility server-side. Foreign or unpublished resources return 404, not details.
4. **Mass assignment protection:** client payloads never bind directly to Prisma data. Use explicit Zod schemas and explicit field picks. Students cannot submit `role`, `status`, `sessionVersion`, `passwordHash`, activation fields, or scores. Admin forms cannot set fields outside their explicit allowed set.
5. **Role assignment:** `ADMIN` accounts only via the explicit operational bootstrap CLI/seed procedure with strong credentials; no API/form/registration path creates admins.
6. **Student isolation:** practice/simulation results, history, readiness, profile, and progress are visible only to the owning student and authorized admins on admin pages. No public profiles/leaderboards.
7. **Negative tests required:** unauthenticated access, student→admin, admin→student (404 per routes doc), suspended/pending sessions, foreign attempt IDs, tampered hidden fields, server action invocation without valid session/origin.

---

## 4. Activation token security

Applicable to initial invitations and reissues.

| Requirement | Implementation rule |
| --- | --- |
| Entropy | 32 bytes from CSPRNG, base64url-encoded (256-bit token). Never derive from user data/time/Math.random. |
| Storage | Store only SHA-256 hex digest (`tokenHash`, 64 chars) in `ActivationToken`; never store plaintext. Hash is `@unique`. |
| TTL | Configurable `ACTIVATION_TOKEN_TTL_HOURS` (default **72 hours**), `expiresAt = createdAt + TTL`. Validation requires `expiresAt > now()`. |
| Single use | Atomically set `usedAt` during activation; partial unique index enforces one live (unused, unrevoked) token per user. Replay returns a safe uniform error. |
| Revocation | Reissue or account-state changes revoke all existing live tokens (`revokedAt`). Revoked/used/expired tokens never work. |
| Issuance | Only ADMIN from a `PAID` JoinRequest linked to a `PENDING` user; plaintext link returned **once** in the response to the admin UI. Reissue allowed only for `PENDING` accounts. |
| Delivery | Manual only. Admin copies the link and sends it via WhatsApp; UI never claims automatic delivery. No delivery provider exists in V1. |
| URL handling | Fragment URL: `https://<origin>/<locale>/activate#token=<token>`. Fragments are not sent in HTTP requests, server logs, or Referer headers. Query-string tokens (`?token=`) are not supported. |
| Client handling | Activation page reads `location.hash` client-side, immediately removes the token from browser history (`history.replaceState`), keeps it only in memory, never writes to `localStorage`/`sessionStorage`/cookies/analytics. Submit token only in HTTPS POST body to the server action. |
| Server handling | Never log token plaintext or request bodies containing it; never include it in audit metadata, errors, redirects, URLs, or analytics. Hash immediately before lookup. Activation responses have `Cache-Control: no-store`; activation page uses `Referrer-Policy: no-referrer` and loads no third-party scripts/analytics. |
| Concurrency | Activation runs in a transaction with row lock on token and conditional checks; two concurrent activations result in exactly one success. Password hash computed before transaction. |
| Failure responses | Uniform safe message ("This activation link is invalid or has expired...") for invalid/expired/used/revoked/non-pending; do not reveal account existence or status. Rate limit attempts. |
| Cleanup | Expired/used/revoked token rows may be pruned by an ops task only after the retention window, and never if a pending user would lose track of reissue handling (they can always get a new link via admin). |

Invitation issue/reissue, consumption, and revocations are audited **without** plaintext token or hash.

---

## 5. Enrollment security

- Public `/join` validates with Zod on server: fullName (trimmed, length 2–160), WhatsApp phone (normalized E.164-style, accepted countries with clear UI hint; default Morocco/Spain), city (2–120), preferredLang enum, notes optional max length (e.g., 1000 chars). Reject unknown fields.
- Store both original display phone and normalized phone. Normalize deterministic (`+` + digits, no spaces); validate country format per accepted pattern rather than accepting arbitrary text.
- Rate limit per IP and per normalized phone. Duplicate active request (`NEW`, `CONTACTED`, `PAID`) blocked by service check **and** partial unique index; race-safe handling returns neutral message.
- Public response reveals only the request reference and next steps; not internal status/notes or whether other requests exist. Request reference is a CUID (non-sequential, unguessable enough for support reference; not an authenticator).
- Internal notes and full request data are admin-only server-rendered; never sent to public/trial components.
- WhatsApp handoff link: constructed server-side from configured `ACADEMY_WHATSAPP_NUMBER` (digits validated) and `APP_URL`/request path; message URL-encoded; opens in new tab with `rel="noopener noreferrer"`; prefilled message includes request reference and submitted details but no secrets. The UI explicitly states the student must press send in WhatsApp; no "sent" status is stored.
- Rejected/reopened transitions require admin role, confirmation/reason, and audit.

---

## 6. Examination integrity

### 6.1 Server authority

- **Scoring** happens only in `finalizeAttempt` on the server from snapshot data. Client-submitted scores/correctness/passed/percentage are rejected/ignored.
- **Timing** is server-authoritative: `startedAt`/`expiresAt` set at attempt creation. Every answer/submit/read mutation locks the attempt and checks server time. Client countdown is display-only; client clock changes cannot extend time. Expired attempts finalize with `submittedAt = expiresAt` and cannot accept answers.
- **Question selection** is server-side from eligible published approved questions. Clients cannot choose questions by ID, change question counts/rules, or request hidden keys.
- **Snapshots** are mandatory: question/option text, correct position, explanations, module, media reference, and rules are copied into attempt tables at start. Editing/deleting question bank content cannot affect an in-progress or historical attempt.
- **Single submission:** transactional transition `IN_PROGRESS → SUBMITTED`; duplicate/late submit requests return existing result or 409/expired status, never re-grade. Partial unique index enforces one `IN_PROGRESS` attempt per `(userId, testId)`.
- **Unanswered = incorrect:** at finalization missing answers get `isCorrect = false`, count in `incorrectCount`/`maxIncorrectAnswers`, and percentage uses correct/total. Practice attempts always `passed = NULL`. Full simulation pass is `incorrectCount <= maxIncorrectAnswers` (default 3); percentage displayed separately.
- **VOIDED** attempts excluded from history/analytics/readiness; only untimed practice may be voided/restarted by its owner. Timed attempts always expire and are graded.

### 6.2 Answer-key confidentiality

- In-progress DTOs must omit `correctPosition`, `isCorrect` (unless immediate feedback has been released for a locked practice question), `gradedAt` unreleased, and explanations for unreleased questions.
- `END_OF_TEST` attempts (all full simulations) return only acknowledgment when saving an answer; correctness/explanations appear only after submission.
- `IMMEDIATE` practice (if enabled on a template): first submitted answer is graded server-side and locked (`feedbackReleasedAt` set); changing it is rejected. Keys are returned only for that answered question.
- Result pages check ownership and `SUBMITTED` status; an `IN_PROGRESS` attempt URL redirects to runner. API/action responses never include other students' attempts.
- Automated tests must inspect server action/route handler responses and rendered payloads during an in-progress simulation to confirm no correct-answer positions or explanations leak.

### 6.3 Integrity tests required (Phase 6 and Phase 10)

- Tampered client score/timer/answer IDs ignored/rejected.
- Submit after expiry, late answer after expiry, duplicate submit, concurrent submits (exactly one grading), one-active-attempt race.
- Question changes after attempt start do not alter snapshot/result.
- Foreign attempt access and cross-user result access blocked.
- Immediate practice answer lock works; full simulation hides keys until submit.
- Attempt snapshot/constraint checks verify totals and passed nullability.

---

## 7. Readiness and content integrity

### 7.1 Readiness

- Computed only from valid `SUBMITTED` attempts, real `LessonProgress`, published curriculum, and active `ReadinessConfig`. Exclude `IN_PROGRESS`, `VOIDED`, unpublished/archived modules, and fake/default values.
- `READY` only when every configured gate passes. Composite score is transparent; UI explains components, weights, windows, and "not enough data" states.
- Never display a passing guarantee or claim official DGT criteria. Wording must identify it as an academy preparation indicator.
- Admin average readiness uses the same evaluator over real active students with activity; not-started students excluded from average and shown separately. No seeded demo analytics in production.
- Config updates validated (weights sum 100, threshold ordering, windows/ranges), transactional, audited, and take effect on subsequent evaluations.

### 7.2 Content provenance and publication

- Lessons/questions carry provenance (`ACADEMY_AUTHORED`, `ADAPTED_VERIFIED_SOURCE`, `OFFICIAL_LICENSED`), optional source title/URL/access date, `reviewStatus`, reviewer, reviewedAt, and `isOfficialDgt`.
- Publishing requires `reviewStatus = APPROVED`, reviewer, reviewedAt, `isPublished`; DB `CHECK` constraints enforce this relationship and official-claim provenance requirements.
- `isOfficialDgt = true` only for `OFFICIAL_LICENSED` provenance with citation and actual verified authorization. Seed/practice content defaults to `false`. UI must never label practice questions "official DGT questions" unless that flag is true; otherwise show practice-material disclaimer.
- Editing published content requires confirmation, unpublishes/reset to `NEEDS_REVIEW` until re-approved, and leaves attempt snapshots untouched.
- Publication validation (service transaction): required bilingual/Darija fields, 2–4 options, exactly one correct option, same-module lesson link, lesson knowledge-check counts (≥3; trial ≥5), test pool size ≥ questionCount, module has approved lesson before publish. No partial/broken published state.

---

## 8. Input validation, output encoding, and injection defenses

- **Zod validation on the server** for every Server Action, route handler, search param used in queries, and form; client validation is UX only. Reject unknown fields/strip safely; never trust TypeScript types at runtime.
- **Prisma parameterization** for all queries; no string-concatenated SQL. Raw SQL (`$queryRaw`) only with tagged templates/parameters; avoid entirely unless necessary for atomic rate-limit increments, then use parameterized SQL and tests.
- **XSS/output:** rely on React escaping for plain text fields. Question/option/explanation fields are plain text, not HTML. Lesson content Markdown rendered through a sanitizer with a strict allowlist (no raw HTML, no scripts, no event handlers, no `javascript:` links); render in server components where possible. Do not use `dangerouslySetInnerHTML` with unsanitized content.
- **URLs:** `sourceUrl` and any external links accept only `https://` (optionally `http://` only for localhost in dev if needed); reject `javascript:`, `data:`, protocol-relative URLs. External links use `target="_blank" rel="noopener noreferrer"`.
- **Bidi/text safety:** user-generated values isolated with direction wrappers; no `dir="auto"` reliance for security; content is text-escaped.
- **File uploads:** see §11. **Search/filters:** validated enums/lengths; pagination bounds enforced server-side (e.g., max page size 50, max query length).
- **Error responses:** safe localized messages; field errors from Zod; no stack traces, SQL details, internal IDs beyond what the user owns, or secrets. Log correlation ID server-side.

---

## 9. CSRF, origin, and browser security

- Auth.js protections for its own endpoints; session cookie `SameSite=Lax`, `Secure` in production, `HttpOnly`.
- Server Actions rely on Next.js origin checks, but **every mutating action still requires an authenticated guard** (except explicitly public, rate-limited join/trial/activation) and server-side validation.
- Mutating route handlers (`POST /api/admin/media`, any future POST/PUT/PATCH/DELETE) verify `Origin`/`Host` (or framework CSRF mechanism) and require proper session guard; reject mismatches with 403. No state changes via GET.
- Activation token is submitted in POST body only; never in URL query/server log.
- Response headers (site-wide baseline, finalized/tested in Phase 10):
  - `Strict-Transport-Security` (HTTPS production, long max-age, includeSubDomains/preload when appropriate);
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: strict-origin-when-cross-origin` site-wide and `no-referrer` on activation page;
  - `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'`;
  - `Permissions-Policy` disabling camera/microphone/geolocation;
  - Content-Security-Policy: strict production policy compatible with Next.js 16 + Cache Components (nonce/hash approach verified in Phase 10; no `unsafe-eval`; avoid `unsafe-inline` script-src unless explicitly documented and compensated);
  - `poweredByHeader: false` (disable `X-Powered-By`).
- Authenticated/activation/admin responses must not be cached publicly: rely on dynamic uncached rendering for session pages and set `Cache-Control: no-store` on sensitive route handlers (auth/session, activation, media drafts, admin APIs). Never put private data in shared CDN caches.

---

## 10. Rate limiting and brute-force protection

Implemented with `RateLimitBucket` in PostgreSQL. Keys are HMAC-SHA-256 of `action + normalized identifier + IP` using `SECURITY_HASH_PEPPER`; raw email/phone/IP are not stored in bucket keys (IP hashes may also be reused in audit). Atomic increments/upserts in transactions; expired buckets cleaned up by a scheduled/opportunistic job. Rate limits are initial defaults, tunable after monitoring.

| Action | Key scope | Initial limit / block | Response on limit |
| --- | --- | --- | --- |
| Login failure | normalized email hash + IP hash | 5 failures per 15 min → block 15 min; subsequent failure streak may extend up to 1h | Generic "too many attempts, try again later" (avoid account-existence details) |
| Login failure (broad) | IP hash | 20 failures per 15 min → block 15 min | Same generic message |
| Join request | IP hash; normalized phone hash | 5 requests/hour per IP; max 3 active/unique logic per phone (plus duplicate active unique) | Neutral retry-later message; no data leakage |
| Trial quiz submit | IP hash | 20 submissions/hour | Friendly retry-later message |
| Activation attempt | IP hash; token-hash bucket (no plaintext stored) | 10 attempts/15 min per IP; 5 attempts/15 min per token hash | Safe "invalid/expired link" or retry-later; never reveal token/account state |
| Admin media upload | admin user id | 30 uploads/hour per admin | 429 localized message |
| Password change / profile sensitive | user id | Reasonable limits (e.g., 10/hour) | Localized retry-later message |

- Rate limiter checks occur before expensive operations; successful login may reset the email+IP failure bucket only when not blocked.
- IP extraction: use platform-trusted headers only (e.g., on Vercel) or a configured trusted proxy; never blindly trust arbitrary client-supplied forwarding headers on self-hosted deployments.
- Login blocking must not permanently lock out legitimate users without recovery path; blocks expire; admin accounts should use strong unique passwords.
- If traffic grows beyond what DB buckets handle well, replace with a dedicated edge/Redis limiter while preserving behavior and tests.

---

## 11. Media upload and delivery security

- Upload endpoint `/api/admin/media` requires `requireAdmin()`, verifies Origin, and enforces:
  - maximum size `MEDIA_MAX_BYTES` (default 5 MB) before and while reading;
  - allowlist MIME types PNG, JPEG, WebP with **magic-byte/content inspection** (not extension or `Content-Type` header alone);
  - decode/re-encode with image processing (`sharp` or equivalent pinned) to confirm valid image structure, normalize format, strip EXIF/metadata; reject decompression bombs by limiting dimensions/pixels;
  - **reject SVG, HTML, PDF, GIF/animated formats in V1** (SVG can carry scripts; keep scope narrow). No executable content.
- Store files under server-generated random keys (UUID + extension) via `StorageAdapter`; never use client filenames as paths; prevent path traversal. Local dev root is outside public static serving; production storage credentials are server-only.
- Create `MediaAsset` row with real dimensions/MIME/size and optional localized alt text; audit upload.
- Delivery `/api/media/[mediaId]` looks up asset by ID, determines visibility:
  - public with long-lived immutable cache only when referenced by published/trial lessons, vocabulary, or questions;
  - otherwise require `requireAdmin()`.
  - Serves with correct `Content-Type`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` with safe filename, no directory listings, no user-controlled paths. Never reflect arbitrary filesystem paths.
- Media with references cannot be deleted (`Restrict` / service check); historical attempts retain original media reference. If media is replaced, old asset stays while referenced by an attempt.
- Lesson illustrations and question images render with `alt` text from localized alt fields (required for meaningful images; informative validation in admin); decorative images handled explicitly.

---

## 12. Database and infrastructure security

- PostgreSQL in production with TLS required (`sslmode=require`/verified CA where provider supports), strong unique credentials stored only in server env/secret manager. Never commit `DATABASE_URL` or use dev credentials in production.
- **Least privilege:** runtime application DB role should have only required DML (no superuser/createdb/role management); migrations run with a separate migration role/connection where feasible. As hardening, revoke `UPDATE`/`DELETE` on `AuditLog` from the runtime role so it is append-only at DB level (ops/migration role handles any approved retention cleanup).
- Connection pooling appropriate for hosting (pooled URL at runtime; direct URL for migrations if provider requires it).
- Custom constraints/partial unique indexes from `DATABASE_DESIGN.md` must be applied and verified in every environment; migrations run via `prisma migrate deploy` in deployment pipeline, never `db push` in production.
- Backups: automated encrypted backups/PITR according to provider capabilities; documented RPO/RTO in Phase 10; perform and record at least one restore drill before launch. Never restore production data into development/test environments.
- Secrets: environment variables/secret manager only, validated by `lib/env.ts`; no secrets in `NEXT_PUBLIC_*`, client bundles, source, logs, or error monitoring payloads. Rotate credentials if exposure is suspected. `.env.example` contains placeholders only.
- Error monitoring/log aggregation must scrub cookies, auth headers, request bodies on auth/activation routes, passwords, tokens, and DB URLs.
- No direct database access from client components; Prisma and server-only modules import `server-only`.

### 12.1 Environment variables (defined in `.env.example` in Phase 2)

| Variable | Visibility | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Server secret | Runtime pooled PostgreSQL connection string. |
| `DIRECT_DATABASE_URL` | Server secret, optional | Non-pooled URL for `prisma migrate` if provider requires. |
| `AUTH_SECRET` | Server secret | Auth.js signing/encryption secret, ≥32 random bytes. |
| `AUTH_URL` | Server | Canonical production URL for Auth.js. |
| `APP_URL` | Server | Canonical origin used to build activation/WhatsApp links. |
| `ACADEMY_WHATSAPP_NUMBER` | Server config (non-secret) | Digits/country code only, validated; exposed to UI only as constructed link. |
| `ACTIVATION_TOKEN_TTL_HOURS` | Server config | Default `72`. |
| `SECURITY_HASH_PEPPER` | Server secret | HMAC key for rate-limit keys/IP hashes; ≥32 random bytes. |
| `ACADEMY_TIMEZONE` | Server config | IANA timezone for streaks/date grouping; default `Africa/Casablanca`. |
| `MEDIA_STORAGE_DRIVER` | Server config | `local` for dev; chosen production adapter (e.g., S3-compatible) before launch. |
| `MEDIA_LOCAL_ROOT` | Server, dev only | Private local storage directory outside public static root. |
| `MEDIA_MAX_BYTES` | Server config | Default `5242880`. |
| Production storage credentials (e.g., `MEDIA_S3_*`) | Server secrets | Provider-specific, added when storage provider is selected. |

No secret may be prefixed `NEXT_PUBLIC_`. Public configuration (WhatsApp number) is passed via server-rendered props/links rather than secret env exposure.

---

## 13. Audit logging and privacy

### 13.1 Audit events (minimum)

- Enrollment: request status changes (`CONTACTED`/`PAID`/`ACTIVATED`/`REJECTED`/reopen), internal note added, account created from request, activation link issued/reissued, account activated.
- Students: suspended, reactivated, password changed (self), profile permitted updates if security-relevant, role changes (ops).
- Content: module/lesson/question created/updated/published/unpublished/archived/deleted, media uploaded, provenance/review changes, reorder (if significant).
- Readiness configuration updated.
- Optional security events: repeated login lockout, admin access denials recorded in application logs (not necessarily AuditLog).

Each audit entry records: actor user id (nullable for system), actor label snapshot, action constant, entity type/id, safe metadata (IDs, status from/to, changed field names, non-sensitive config values), timestamp, hashed IP, truncated user agent. **Never** include passwords, hashes, plaintext tokens, token hashes, session cookies, full internal notes, or unreleased answer keys. Audit writes occur in the same transaction as the sensitive mutation where possible; failure to write audit should fail the mutation.

### 13.2 Privacy and logging

- Collect only data needed: enrollment (name, WhatsApp, city, language, notes), account (name, email, phone, language), learning/assessment data. No payment card/bank data is collected.
- Application logs must not contain passwords, activation tokens, cookies, auth headers, full request bodies on auth/activation, or unnecessary PII. Prefer IDs/correlation IDs.
- Admin internal notes are admin-only, never exposed in public/student DTOs or audit metadata bodies.
- Activation/login pages: no third-party analytics/ad scripts; respect `Referrer-Policy` and `Cache-Control: no-store`.
- If analytics/tracking is added later, require owner-approved privacy notice/consent approach and update `SECURITY_REQUIREMENTS.md`.
- Owner must supply privacy policy/terms content and retention windows before production launch; do not invent legal text.
- Security contact/incident procedure, credential rotation, and monitoring are documented in `DEPLOYMENT_GUIDE.md` during Phase 10.

---

## 14. Security acceptance checklist (verified in Phase 2/6/8 and re-audited in Phase 10)

- [ ] Auth.js pinned/verified; Credentials + JWT; no adapter; secure cookies (`HttpOnly`, `Secure`, `SameSite=Lax`, 8h max age).
- [ ] bcrypt cost 12; dummy comparison for unknown email; generic login errors; login lockout/rate limits; no credential logging.
- [ ] DAL revalidates `role`, `status`, `sessionVersion` every request; suspension/password change invalidates sessions; pending user cannot login.
- [ ] Student/admin routes and all server actions/route handlers guarded; IDOR tests pass; mass assignment blocked; foreign attempts/profile return 404.
- [ ] Activation: 256-bit CSPRNG token; SHA-256 hash stored; 72h TTL; single-use atomic transaction; reissue revokes old; fragment URL cleared from history; no token/plaintext/hash in logs, audit, localStorage, query string, or third-party requests; replay/expired/revoked fail safely.
- [ ] Join request: server validation/normalization, duplicate active protection (service + partial unique), rate limits, neutral messages, manual WhatsApp handoff not claimed as sent.
- [ ] Exam: no answer key/explanations leaked in-progress; server scoring; server timer; expired auto-finalize; duplicate submit idempotent; snapshots preserved; unanswered counted incorrect; practice passed null; immediate feedback locked.
- [ ] Readiness derived only from valid submitted data and active config; gates/weights validated; no guarantee/official claims; no fake statistics.
- [ ] Content publication requires approval/reviewer; official DGT flags only with verified licensed provenance; constraints enforced.
- [ ] Upload validation rejects SVG/HTML, fake MIME, oversized, decompression bombs; draft media protected; files stored with random keys.
- [ ] Markdown sanitized; URLs restricted to http(s); no raw HTML XSS; security headers/CSP/HSTS verified in production preview.
- [ ] Rate limit buckets hashed; trusted IP extraction configured; cleanup job; limits tested.
- [ ] Audit entries written transactionally for sensitive admin actions with safe metadata; no secrets; append-only at app level (and DB role hardening if feasible).
- [ ] Env validation; no secrets in repo/client/logs; `.env.example` placeholders; least-privilege DB roles; TLS; encrypted backups + restore drill.
- [ ] `PRODUCTION_AUDIT.md`, `SECURITY_AUDIT.md`, `TEST_REPORT.md` honestly report residual risks, including: no MFA in V1, no self-service password reset flow, manual invitation delivery, stateless JWT logout limitation, and any unfixed findings.

---

## 15. Known residual risks and required owner decisions

| Risk / gap | Current mitigation | Owner action before production |
| --- | --- | --- |
| No self-service password reset | Logged-in password change; admin cannot view passwords; no dead "forgot password" link | Decide if admin-assisted reset or email-based reset is required; if so, design a single-use hashed reset-token flow with same rigor as activation and add email delivery/verification |
| Stateless JWT logout cannot revoke copied tokens by itself | 8h max-age, DB status/sessionVersion checks, bump version on sensitive changes, short sessions | Accept or approve session table/revocation list later if stricter logout is required |
| No MFA for admin accounts | Strong unique admin password, rate limit, audit, least-privilege ops | Consider MFA if admin risk profile requires it |
| Rate limiting stored in PostgreSQL / IP trust | Hashed buckets, atomic updates, trusted proxy config | Provide hosting/proxy topology so IP extraction is configured correctly; monitor DB load |
| Activation link manual delivery | Fragment link shown once, no logs, admin copy; no auto-send claims | Confirm WhatsApp/email delivery remains manual for V1 |
| Media storage provider unspecified | Adapter boundary, local-only dev fallback, upload validation planned | Choose production storage; configure credentials/backups/retention |
| Retention/legal policies unspecified | Data minimization, no audit deletes, ops cleanup hooks | Provide privacy/terms content and retention windows before launch |
