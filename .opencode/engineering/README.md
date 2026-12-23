# Rokhsati Multi-Agent Engineering & Security System

A real OpenCode V2 multi-agent workflow for this repository: **8 specialized agents**, a `build` orchestrator that delegates through OpenCode's native background `subagent` sessions, an executable run ledger with enforced quality gates, and a final report generator.

## Quick start

Open the repository in OpenCode (Desktop/CLI) with the project config at `.opencode/opencode.json`, start a `build` session, and run one of the project commands:

| Command | Purpose |
| --- | --- |
| `/engineering-cycle [focus or constraints]` | Full 7-phase workflow: read-only recon → parallel audit by all 8 specialists → triage P0–P3 → gated fixes → verification → both final senior reviews → final report. |
| `/engineering-audit [focus]` | Read-only audit only (Phases 1–3 + report). No code changes. |
| `/engineering-fix F-001 F-002` | Resume an existing run and process the specified findings (or all actionable ones) through the gated Phase 4 loop. |
| `/engineering-verify` | Run Phase 5 verification and Phase 6 independent final reviews on an existing run. |
| `/engineering-report` | Regenerate gate status and `report.md` for an existing run (no state changes). |

Example prompts:

```text
/engineering-cycle Focus on authentication, exam integrity, Supabase RLS, and production build readiness.
/engineering-audit security focus: auth/session, authorization/IDOR, answer-key exposure, storage buckets, headers.
/engineering-fix F-003 F-007
```

Every specialist is `mode: all`, so each can also be selected directly as the primary agent for focused one-off work (for example, selecting `security-engineer` to review one file) or invoked through the `subagent` tool from `build`. With the bundled CLI: `opencode-cli.exe run --agent <agent-id> "<prompt>"`.

## The 8 agents

| Agent ID | Role | Edit permissions |
| --- | --- | --- |
| `backend-engineer` | Server actions, API routes, auth/session, Zod validation, business logic, races, error handling | App backend files + own run artifacts; governance files denied |
| `frontend-engineer` | App Router UI, React 19 state/effects, accessibility, RTL/LTR i18n, loading/empty/error states, client performance | App UI/messages + own run artifacts; governance files denied |
| `database-engineer` | Supabase/PostgreSQL migrations, RLS, grants, constraints, indexes, functions, storage policies, query performance | New migrations/assigned data-access files + own run artifacts; governance files denied |
| `devops-engineer` | Build/deploy config, env validation, CI/CD, secrets hygiene, headers, observability, production readiness | Build/tooling/env example/docs + own run artifacts; governance files denied |
| `qa-testing-engineer` | Test coverage, writing/running tests, reproducing defects, gating fixes, regression verification | Only test files/dirs (`tests/**`, `test/**`, `e2e/**`, `__tests__/**`, `supabase/tests/**`, `*.test.*`, `*.spec.*`, test configs) + own run artifacts; **no production code, package.json, migrations** |
| `senior-software-architect` | Independent architecture/correctness audit, per-finding approval, final approval | Artifacts under `.opencode/engineering/runs/**` only; never `run.json`; **no app code** |
| `senior-production-engineer` | Independent production-readiness/performance/reliability audit, per-finding approval, final approval | Artifacts under `.opencode/engineering/runs/**` only; never `run.json`; **no app code** |
| `security-engineer` | Authorized security audit, structured findings, per-finding security retest, residual risk | Artifacts under `.opencode/engineering/runs/**` only; never `run.json`; **no app code** |

All agents deny `execute`, `subagent`, `question`, browser/image tools, and web tools; deny reading/editing real env/secret files (`.env`, `.env.*` except `.env.example`, `*.pem`, `*.key`); and deny editing `run.json`. Subagents also cannot run the ledger CLI (`shell` deny on `*engineering.mjs*`). `build` is the only agent allowed to launch subagents, and only the 8 IDs above are allowlisted. `build` cannot edit `run.json`, agent/command definitions, engineering tooling/schemas/templates/rules, or `.opencode/skills/**`; normal application coding with `build` is unaffected.

Global config also denies destructive shell patterns (recursive deletes, `git push`, `npm publish`, deploy commands, `supabase db push/reset/deploy`, env-file printing via `cat`/`Get-Content` etc.) and edits to `node_modules`, `.next`, `.dist`, `.git`. None of these protections disable security checks to make builds pass.

## How the workflow works

1. **Reconnaissance (read-only)** — orchestrator creates a run in `.opencode/engineering/runs/<RUN_ID>/` and maps the repo without editing.
2. **Parallel audit** — all 8 specialists are launched simultaneously as real background OpenCode subagents; each writes `audit/<agent>.json`; the orchestrator ingests findings via the ledger CLI.
3. **Triage** — deduplicate, prioritize `P0`–`P3`, assign owning specialist, map file conflicts (never two concurrent writers on one file).
4. **Implementation (per finding)** — assigned developer fixes → QA writes/executes real tests → Senior Software Architect reviews → Senior Production Engineer independently reviews → Security Engineer retests. Any rejection sends the finding back for a new fix round (old round archived, downstream approvals reset). Only a passing security retest resolves a finding.
5. **Verification** — QA runs the real project checks (`check:messages`, `typecheck`, `lint`, `format:check`, `build`, configured tests) and the orchestrator records each result; failed checks route back through the gated finding flow. Database migrations are reviewed statically; no production DB/deploy is ever touched.
6. **Senior approval** — both senior reviewers independently inspect the entire run and produce final verdicts bound to the current run epoch; any later fix invalidates them automatically.
7. **Final report** — `run report` generates `report.md` with total/fixed/unresolved counts, security vulnerabilities by severity, files modified, tests added, tests executed + actual results, build/deploy verification, senior verdicts, remaining production risks, and the release gate verdict.

### Per-finding state machine (enforced by ledger)

```
open → triaged → assigned → fix_claimed → qa_verified → architect_approved → production_approved → resolved
                                      │                  │                   │
                                      └── fail/reject ───┴───────────────────┴─▶ changes_requested → (new fix round)
```

- Recording a fix increments the run `epoch`, archives the prior round, clears QA + reviewer approvals, and invalidates final reviews.
- `blocked`, `deferred`, `false_positive`, `duplicate` are manual states requiring a reason. **P0/P1 deferral blocks the release gate unless `--approved-by` records explicit user/owner approval.**
- `run gate` returns exit code 2 and lists blocking items whenever the run is not ready. The CLI cannot mark a finding `resolved` directly.

## What was added

```
.opencode/
  opencode.json                         V2 project config: instructions, global safety permissions, build subagent allowlist + edit denies, default_agent
  agents/
    backend-engineer.md
    frontend-engineer.md
    database-engineer.md
    devops-engineer.md
    qa-testing-engineer.md
    senior-software-architect.md
    senior-production-engineer.md
    security-engineer.md
  commands/
    engineering-cycle.md
    engineering-audit.md
    engineering-fix.md
    engineering-verify.md
    engineering-report.md
  engineering/
    RULES.md                            Non-negotiable engineering/security rules (loaded into every session via instructions)
    WORKFLOW.md                         Full workflow contract, artifact schemas, CLI reference, gate semantics
    ORCHESTRATOR.md                     Step-by-step orchestrator playbook (task packets, loops, edge cases)
    README.md                           This file
    schemas/                            JSON Schema references for audit/finding/fix/QA/review/verification artifacts
    templates/                          Copy-ready JSON templates for agents
    tools/
      ledger.mjs                        State machine, validation, gates, report generator (zero dependencies)
      engineering.mjs                   CLI wrapper used by the orchestrator
      ledger.test.mjs                   12 node:test tests for the ledger state machine, gates, report, CLI
    runs/                               Created at runtime (run.json, audit/, handoffs/, report.md)
```

Existing `.opencode/skills/ui-ux-pro-max/**` was left untouched. `.prettierignore` already ignores `.opencode`, and ESLint already ignores `.opencode/**`, so the tooling does not affect project lint/format scripts.

## Ledger CLI

Run from the repository root (uses Node's built-in modules only):

```powershell
$eng = ".opencode/engineering/tools/engineering.mjs"
node $eng run create --title "Production readiness" --focus "auth, exams, RLS" --mode full
node $eng run show
node $eng run gate
node $eng run report
```

Run `node .opencode/engineering/tools/engineering.mjs --help` for the full command list. Full examples and artifact schemas are in `WORKFLOW.md` §2 and §5.

Ledger self-tests (not part of the app test suite; requires no dependencies):

```powershell
node --test .opencode/engineering/tools/ledger.test.mjs
```

The tests cover: run creation/pointer, security-finding completeness validation, strict gate order, reviewer identity, QA evidence requirements (real test files, executed pass with actual output, fail path), rejection/new-round archival, final-review invalidation and stale verification warnings, manual states vs forged resolution, P0/P1 deferral approval, verification failure blocking, phase logging, and the CLI wrapper.

## Validation performed

- `node --test .opencode/engineering/tools/ledger.test.mjs` → 12/12 pass.
- `opencode-cli.exe debug agents` (OpenCode v2.4.5) → all 8 custom agents loaded with `mode=all`; built-in `build` loaded with the 8-ID subagent allowlist; resolved permission lists confirmed env/secret denies, edit scope denies, and governance protections. Re-run this check after edits.
- `.opencode/opencode.json` fields match the downloaded V2 config schema (`$schema`, `default_agent`, `instructions`, `permissions`, `agents.*.permissions`).

## Native OpenCode limitations and mitigations

1. **No peer-to-peer subagent messaging in V2.4.5.** Subagents run in isolated background child sessions and report only to the parent (`build`). *Mitigation:* the orchestrator is the hub/router and every handoff is a real subagent invocation plus a structured artifact ingested by the ledger. The ledger records each stage's `recorded_by` role and enforces gate order; session IDs are logged in run events via `run note --session`.
2. **Subagents start with fresh context.** *Mitigation:* self-contained task packets (see `ORCHESTRATOR.md` §2) include run ID, artifact paths, constraints, and schema. Follow-ups reuse the returned `sessionID` for continuity.
3. **Background completion is asynchronous.** The `subagent` tool returns a `sessionID` immediately and completion arrives as a background report. *Mitigation:* the orchestrator launches parallel work where independent, then processes completions without polling or sleeping; sequential gates spawn the next specialist only after the previous artifact is ingested.
4. **No mailbox/queue primitive.** The file artifacts + `run.json` ledger serve as the durable bus. The orchestrator must not hand-edit `run.json`; only the CLI mutates it.
5. **Permissions are pattern/scanner based.** OpenCode permissions are enforced for tools like `read`/`edit`/`shell`; shell pattern matching is not a perfect sandbox against arbitrary scripts. *Mitigation:* explicit denies on secret files, governance files, ledger CLI, destructive commands, plus mandatory rules; subagents have no `execute`/write access to app source where they are reviewers. For maximum isolation, run external/untrusted targets in separate environments.
6. **Ledger validates structure, not honesty.** It enforces who can transition what, in what order, with required evidence fields, and blocks forged resolution/stale final reviews. Human reviewers, QA, and Security Engineer must independently verify that artifacts match the real repository; the workflow forbids fabricated outputs and requires actual command outputs.

## Operational notes

- The project currently has **no test runner or `test` script** in `package.json`. QA is permitted to add tests only within its test directories and must run them with a genuinely available executor. Adding a test framework or script requires explicit user approval and a `devops-engineer` assignment. Until then, Phase 5 records tests as `not_run` with a residual risk and reports it honestly; the release gate still blocks on failing/pending findings and missing final reviews.
- `PROJECT_ARCHITECTURE.md` and `DATABASE_DESIGN.md` describe an obsolete Prisma/Auth.js design; the real implementation is Supabase + Next.js 16. Agents are instructed to audit actual code and report doc/code drift as findings. No production database, migration, deploy, or external system is accessed by this system.
- The Security Engineer's authorization scope is this repository and explicitly authorized local/test environments only; destructive tests, third-party attacks, production data access, and credential stuffing/DoS are forbidden. Leaked secrets must be reported by file/line/type only, never echoed.
- Governance files (agent/command definitions, `opencode.json`, `RULES.md`, `WORKFLOW.md`, `ORCHESTRATOR.md`, schemas, templates, ledger tooling) are edit-denied to `build` and subagents to prevent self-modification during runs. To change the system itself, the repository owner must edit those files externally (or temporarily adjust the config deliberately outside a run).
- If a subagent's work is blocked by a permission denial or missing tool, it must report the blocker to the orchestrator; never bypass via shell redirection or by disabling protections.
