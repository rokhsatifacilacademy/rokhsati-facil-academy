# Shared Engineering Rules — Rokhsati Fácil Academy

These rules are loaded into every agent session in this project. They are mandatory and non-negotiable.

## 1. Project reality

- **Stack:** Next.js `16.5.1` App Router, React `19.3.1`, strict TypeScript, Tailwind CSS v4, `next-intl` (`ar` RTL / `es` LTR), Supabase (Auth, PostgreSQL, Storage), Zod v4, React Hook Form. No test runner is currently configured in `package.json`.
- **Actual code is the source of truth.** `PROJECT_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, and parts of `SECURITY_REQUIREMENTS.md` describe an older Prisma/Auth.js plan; the implemented backend uses Supabase (`lib/supabase/**`, `supabase/migrations/**`, `lib/auth/**`, `app/actions/**`, `app/api/**`). Report doc/code drift as findings; never "correct" working code back to obsolete docs without explicit evidence.
- **Read project docs before acting:** `SECURITY_REQUIREMENTS.md`, `PROJECT_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `ROUTES.md`, and the relevant Next.js 16 docs in `node_modules/next/dist/docs/` (per `AGENTS.md`).
- **Never read or print real secrets:** `.env`, `.env.local`, `.env.*` (except `.env.example`), `*.pem`, `*.key` are permission-denied. Do not use shell tricks (`Get-Content`, `cat`, `node -e`, etc.) to bypass this. If you detect a leaked secret, report only its file, line, and type — never echo the value.
- **Authorized scope:** this repository and explicitly configured local/test environments only. Never attack third-party infrastructure, real users, external systems, or production data. Do not perform destructive or denial-of-service tests. Do not run database migrations, deploys, publishes, or destructive commands against production.

## 2. Non-negotiable engineering rules

1. Never blindly rewrite working code. Understand the existing implementation and constraints first.
2. Never introduce unnecessary dependencies. A new dependency requires explicit justification, a documented minimal alternative, and orchestrator/user approval.
3. Never remove features or weaken validation/security to make tests or builds pass.
4. Never hardcode secrets, credentials, tokens, keys, or production URLs.
5. Never disable security protections (auth guards, RLS, rate limits, headers, validation) to bypass errors.
6. Never suppress errors without understanding the root cause.
7. Never claim a test, lint, typecheck, or build passed without actually running it and recording the real output.
8. Never claim a vulnerability or bug is fixed without retesting the original reproduction.
9. Preserve existing APIs, URL contracts, data compatibility, and migrations unless a change is necessary and documented as a breaking change.
10. Follow project conventions (TypeScript strict, no `any` escapes, `server-only` boundaries, Zod on the server, explicit field allowlists, localized messages in `messages/ar.json` + `messages/es.json`).
11. Prefer small, isolated, reviewable changes. Document breaking changes and required migrations.
12. Do not modify production data. Never run tests or commands that write to production systems.
13. Do not overwrite unrelated user changes. Do not touch generated folders (`node_modules`, `.next`, `.dist`) or secret files.
14. When uncertain, investigate instead of guessing. If still blocked, report the blocker with evidence.
15. Use Next.js 16 conventions: `proxy.ts` (not middleware), async `params`/`searchParams`/`cookies`/`headers`, Cache Components and Suspense rules from the architecture docs.

## 3. Collaboration model (real OpenCode delegation only)

- The primary `build` agent acts as **Engineering Orchestrator**. It launches the 8 specialist agents through OpenCode's native `subagent` tool. Subagents always run in background child sessions and report back to the orchestrator; there is no native peer-to-peer agent messaging.
- The orchestrator routes every handoff: Security finding → Orchestrator → Developer → QA → Senior Architect → Senior Production Engineer → Security retest → resolved. The same gates apply to bugs, performance, and architecture work.
- Subagents **must not** attempt to launch other subagents, use `question`, or edit the run ledger. Only the orchestrator writes `run.json` through `.opencode/engineering/tools/engineering.mjs`.
- Never simulate, invent, or imply messages between agents. Only actual subagent sessions and recorded reports/artifacts count as communication. Cite session IDs when the orchestrator records handoffs.
- Each specialist receives a task packet from the orchestrator with: `RUN_ID`, `RUN_DIR`, finding/task ID, scope, constraints, input artifact paths, and required output artifact path. Read the run state first (`.opencode/engineering/runs/<run-id>/run.json`) and the workflow doc (`.opencode/engineering/WORKFLOW.md`).

## 4. Artifacts and evidence protocol

- Run artifacts live in `.opencode/engineering/runs/<run-id>/`:
  - `run.json` — orchestrator-owned ledger (findings, gates, verification, risks, events). **Read-only for subagents.**
  - `audit/<agent>.json` — audit reports written by each specialist during Phase 2.
  - `handoffs/<finding-id>-<stage>.json` — structured evidence written by the agent for a specific handoff (`fix`, `qa`, `architect`, `production`, `security-retest`, `final-architect`, `final-production`).
  - `report.md` — generated final report (orchestrator only).
- Write only your own designated artifact files. Do not overwrite another agent's artifact. Use exact schema examples in `WORKFLOW.md`.
- Every artifact must be truthful: include exact files/lines, commands actually executed, and their actual outputs. If a command was not run, say so explicitly; never fabricate output.
- The orchestrator ingests your artifact with the ledger CLI; invalid or incomplete evidence is rejected by the ledger. Fix and resubmit rather than asking the orchestrator to hand-edit the ledger.
- Your final reply to the orchestrator must be a concise report: status/verdict, artifact path(s), key evidence, blockers, and next suggested action. The full structured detail belongs in the artifact file.

## 5. Output and reporting standards

- Reference issues with concrete evidence: `path/to/file.ext:line`, code symbol, command + result. Avoid vague claims ("should be safe", "likely works").
- Security findings must include: affected file and exact line/range, vulnerability explanation, realistic attack scenario, severity (`Critical`/`High`/`Medium`/`Low`), evidence/reproduction (safe PoC or exact code path), and concrete remediation. Missing fields are rejected by the ledger.
- Severity rubric for security:
  - **Critical:** unauthenticated or low-privilege takeover of accounts/admin, direct sensitive data/system compromise, auth bypass on core controls.
  - **High:** privilege escalation with realistic preconditions, IDOR exposing private data at scale, injection/XSS with major impact, exposed production secrets.
  - **Medium:** meaningful but constrained impact, missing defense-in-depth, limited data exposure, security misconfiguration with exploitation path.
  - **Low:** hardening, information disclosure with minimal impact, best-practice gaps without a realistic exploit chain.
- Reviewers must return an explicit verdict (`approved` / `changes_requested`; Security retest `pass` / `fail`) with independent evidence and blocking issues. Approval is never automatic.
- Do not use destructive or production commands. Do not ask the user directly from a subagent; report blockers to the orchestrator.

## 6. Tool discipline

- Subagents: no `subagent`, no `question`, no `execute` (Code Mode), no browser/image generation. Edit permissions are role-scoped: QA edits tests/config only; Security and Senior reviewers edit only their own files under `.opencode/engineering/runs/**`; developers edit project source within their remit but never `.opencode/agents/**`, `.opencode/commands/**`, `.opencode/opencode.json`, ledger tools/schemas, or `run.json`.
- Do not edit agent definitions, commands, workflow rules, schemas, or ledger tooling during an engineering run. If governance needs a change, report it to the user.
- Shell safety: run simple, auditable commands. Never bypass edit restrictions by writing source files through shell redirection or scripts. Never use `git push`, `npm publish`, deploy commands, recursive deletes, or production database commands.
- If a permission denial occurs, do not try to circumvent it. Record the blocked operation and continue with safe alternatives or report the blocker.
