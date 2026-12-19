# Supabase setup

The application uses **Supabase only** for all persistence: authentication,
profiles/roles, sessions, rate limits, audit logs, legacy reading lessons/tests,
progress, academy content, notifications, quiz/simulation attempts and academy
settings. Supabase communication happens **only on the server**; no Supabase key
is exposed to the browser.

## 1. Create the Supabase project and apply migrations

1. Create a project in the Supabase dashboard (or link the Supabase CLI).
2. Apply the migrations in `supabase/migrations/` in order through the SQL
   Editor or `supabase db push`:
   - `20261216000000_student_profiles.sql`
   - `20261217000000_lessons_content.sql`
   - `20261218000000_admin_console.sql`
   - `20261219000000_supabase_only_app.sql`
3. The final migration:
   - Extends `public.student_profiles` with username, WhatsApp, password-change
     and session-version metadata.
   - Creates the server-only operational tables (`sessions`,
     `supabase_auth_sessions`, `rate_limits`, `audit_logs`) and legacy
     reading/test tables (`reading_modules`, `reading_lessons`,
     `reading_lesson_progress`, `tests`, `reading_questions`,
     `reading_question_options`, `test_questions`, `test_attempts`,
     `attempt_answers`). All of these have RLS enabled, all privileges revoked
     from `public`/`anon`/`authenticated`, and access granted only to
     `service_role`.
   - Repairs/bootstraps the Supabase Auth administrator
     (`admin@rokhsati.com`) and upserts its `student_profiles` row with
     `role = 'admin'`, `status = 'active'`.

## 2. Configure Auth

- Keep **email confirmation** enabled if public sign-up is enabled, or disable
  public sign-up and let the academy create students from the admin panel. The
  app creates students from the admin panel with `SUPABASE_SECRET_KEY`.
- Do not add a public sign-up flow to this app: student accounts are created
  and activated by the academy.
- All sign-ins (including administrators) authenticate through Supabase Auth.

## 3. Environment variables

Copy `.env.example` to `.env.local` (or `.env`) and fill in the values from the
Supabase dashboard (**Project Settings → API**):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Project URL, for example `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Yes (or legacy `SUPABASE_ANON_KEY`) | Server-side sign-in and token refresh client |
| `SUPABASE_SECRET_KEY` | Yes | Server-only service-role access: data, admin provisioning, password resets and session storage |
| `AUTH_SECRET` | Production yes | Encrypts Supabase tokens stored in the server-side session tables |

Generate a strong `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Security rules:

- Never prefix any Supabase variable with `NEXT_PUBLIC_`.
- Never import `lib/supabase/*` or `lib/auth/*` from a client component.
- Never commit `.env.local` or any `.env*` file other than `.env.example`.
- `SUPABASE_SECRET_KEY` bypasses RLS. It is used only in server actions and
  server-side services.

## 4. How sessions work

- The `rokhsati_session` cookie remains the app's opaque session cookie. It is
  HTTP-only, `SameSite=Lax`, and `Secure` in production.
- Sessions live in `public.sessions` (server-only). Supabase access and refresh
  tokens are encrypted with `AUTH_SECRET` (AES-256-GCM) and stored in
  `public.supabase_auth_sessions`, linked to the opaque session. Tokens never
  enter cookies or browser code.
- Access tokens are refreshed on the server during rendering when they are
  close to expiring. A revoked/expired refresh token deletes the session, so
  the public navbar returns to **Login**.
- Logout deletes the session; encrypted Supabase tokens are removed by the
  foreign-key cascade.
- `student_profiles.id` is the Supabase Auth user id. Roles, status, username,
  WhatsApp and session version are stored on the profile row.

## 5. Seeding

Student, course, lesson, question, quiz, simulation and vocabulary content is
managed through the admin console and stored in Supabase. The admin account is
bootstrapped by the migration; there is no local database file to seed.

## 6. Verify

```bash
npm run check
npm run build
```

With real Supabase credentials configured:

1. Create/activate a student from the admin panel. The student should exist
   in **Authentication → Users** and in `public.student_profiles`.
2. Sign in at `/<locale>/login` as that student. You should be redirected to
   `/<locale>/dashboard`, with **Dashboard** replacing **Login** in the public
   navbar.
3. Refresh the dashboard: the session should persist.
4. Sign out: the public navbar should show **Login** again, and
   `/<locale>/dashboard` should redirect to login with `?next=`.
5. Confirm no Supabase key appears in the browser bundle or network responses.
