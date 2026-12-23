# Engineering & Security Workflow — Rokhsati Fácil Academy

This document is the contract for the 8-specialist engineering team. The primary `build` agent acts as **Engineering Orchestrator** and drives every phase through native OpenCode `subagent` sessions and the run ledger. Full orchestrator tactics live in `.opencode/engineering/ORCHESTRATOR.md`.

## 1. The team

| Agent ID | Role | Mode | Edit scope |
| --- | --- | --- | --- |
| `backend-engineer` | Server actions, API routes, auth/session, validation, business logic, races, error handling | `all` | App backend code; handoff artifacts |
| `frontend-engineer` | App Router UI, React 19 state/effects, accessibility, RTL/LTR i18n, loading/empty/error states, client performance | `all` | App UI code, messages; handoff artifacts |
| `database-engineer` | Supabase/PostgreSQL migrations, RLS, grants, constraints, indexes, functions, storage policies, data integrity | `all` | New migrations, assigned data-access files; handoff artifacts |
| `devops-engineer` | Build/deploy config, env validation, CI/CD, secrets hygiene, headers, observability, build readiness | `all` | Build/tooling/env-example/docs; handoff artifacts |
| `qa-testing-engineer` | Test coverage, writing/running tests, reproducing bugs, verifying fixes, regression checks | `all` | Test files/dirs and test config only; handoff artifacts |
| `senior-software-architect` | Independent architecture/correctness review; can reject per finding and at final review | `all` | Artifacts under `.opencode/engineering/runs/**` only (never `run.json`) |
| `senior-production-engineer` | Independent production-readiness/performance/reliability review; can reject per finding and at final review | `all` | Artifacts under `.opencode/engineering/runs/**` only (never `run.json`) |
| `security-engineer` | Authorized security audit, structured findings, security retest per finding, residual risk | `all` | Artifacts under `.opencode/engineering/runs/**` only (never `run.json`) |

The orchestrator is the built-in `build` agent (configured with an allowlist for exactly these 8 subagents and edit-denied on governance files and `run.json`). There is **no 9th custom agent**.

### Native OpenCode delegation (source of truth, V2.4.5)

- The orchestrator invokes specialists with the native `subagent` tool: `{ agent, description, prompt }` (plus optional `sessionID` for follow-ups).
- Subagents run in **background child sessions** and return a `sessionID` immediately; when idle, the parent receives the child's completion report. Follow-ups reuse the same `sessionID`.
- **Native limitation:** OpenCode V2.4.5 has no native peer-to-peer messaging between subagents. Every handoff is routed by the orchestrator: specialist A writes an artifact → orchestrator validates/ingests it → orchestrator sends the next packet to specialist B. Never claim or simulate direct agent-to-agent communication. Record every `sessionID` with `run note --session <ses_...>`.
- Subagents cannot call `subagent`, cannot ask the user (`question`, `execute` etc. are denied), and cannot run the ledger CLI. Only the orchestrator mutates the ledger, via `.opencode/engineering/tools/engineering.mjs`.
- Specialists are in `mode: all`, so each can also be selected directly as the primary agent for focused one-off work. Governance rules still apply.

## 2. Run directory layout

```
.opencode/engineering/
  RULES.md                      Shared immutable engineering rules (loaded into every session)
  WORKFLOW.md                   This contract
  ORCHESTRATOR.md               Orchestrator playbook (phases, task packets, loops)
  schemas/                      JSON Schemas for artifacts (documentation/validation reference)
  templates/                    Copy-ready JSON templates for agents
  tools/
    ledger.mjs                  Library: state machine, gates, report generator
    engineering.mjs             CLI (only the orchestrator calls it)
    ledger.test.mjs             node:test suite for the ledger itself
  runs/
    LATEST                      Pointer to the most recent run id
    <RUN_ID>/
      run.json                  Orchestrator-owned ledger (subagents: READ-ONLY)
      audit/<agent>.json        Phase 2 audit reports per specialist
      handoffs/
        <F-ID>-fix.json         Developer fix evidence
        <F-ID>-qa.json          QA verification evidence
        <F-ID>-architect.json   Senior Software Architect per-finding verdict
        <F-ID>-production.json  Senior Production Engineer per-finding verdict
        <F-ID>-security-retest.json  Security Engineer retest verdict
        verification-<stage>.json    QA run-level verification artifact
        final-architect.json    Final architecture review evidence
        final-production.json   Final production review evidence
        security-final.json     Final security assessment
      report.md                 Generated final report (orchestrator only)
```

Artifacts are the only evidence the ledger accepts. Every factual claim must include exact file paths/lines, the commands actually executed, and their actual outputs. If something was not run, say so explicitly (`not_run` or limitations).

### CLI quick reference

All CLI commands print JSON. `--run <id|latest>` defaults to `latest`. Run from the repository root.

```powershell
$eng = ".opencode/engineering/tools/engineering.mjs"

# Run lifecycle
node $eng run create --title "Production readiness" --focus "auth, exams, RLS, build" --mode full
node $eng run show
node $eng run set-phase recon --notes "read-only reconnaissance"
node $eng run note --message "Spawned 8 auditors" --type handoff --session ses_abc
node $eng run note --message "Scope decision" --type note

# Findings
node $eng finding add --from .opencode/engineering/runs/<RUN_ID>/audit/security-engineer.json --origin security-engineer --run <RUN_ID>
node $eng finding triage F-001 --priority P0 --assignee backend-engineer --notes "why"
node $eng finding assign F-001 --assignee backend-engineer
node $eng finding fix F-001 --from .opencode/engineering/runs/<RUN_ID>/handoffs/F-001-fix.json --actor backend-engineer
node $eng finding tests F-001 --from .opencode/engineering/runs/<RUN_ID>/handoffs/F-001-qa.json
node $eng finding review F-001 architect --from .opencode/engineering/runs/<RUN_ID>/handoffs/F-001-architect.json
node $eng finding review F-001 production --from .opencode/engineering/runs/<RUN_ID>/handoffs/F-001-production.json
node $eng finding review F-001 security --from .opencode/engineering/runs/<RUN_ID>/handoffs/F-001-security-retest.json
node $eng finding state F-001 deferred --reason "..." --approved-by "user:owner"
node $eng finding reopen F-001 --notes "new evidence"
node $eng finding list [--status <status>]
node $eng finding show F-001

# Verification, risks, final reviews, gate, report
node $eng run verification add --kind test --name "node --test ..." --command "..." --status pass --output "actual output excerpt" --actor qa-testing-engineer
node $eng run verification add --kind build --name "npm run build" --status fail --output "actual tail of output"
node $eng run risk add --title "..." --description "..." --severity Medium --mitigation "..." --owner "..." --actor senior-production-engineer
node $eng run final-review architect --from .opencode/engineering/runs/<RUN_ID>/handoffs/final-architect.json
node $eng run final-review production --from .opencode/engineering/runs/<RUN_ID>/handoffs/final-production.json
node $eng run gate          # exit code 2 when not ready; JSON lists blocking items/warnings
node $eng run report        # writes .opencode/engineering/runs/<RUN_ID>/report.md
```

`run gate` exit code 2 means **not ready** (blocking items exist), not a ledger error.

## 3. Run modes

- `full` (default): all 7 phases including remediation, verification, and both final senior reviews.
- `audit` / `security-audit`: Phases 1–3 plus report (no mandated fixes). Final reviews are not required unless fixes were made. Gate still lists unresolved findings as blocking for a release verdict; the report truthfully shows an audit-only result. Use `/engineering-audit` for this mode.

## 4. Finding lifecycle & gates

```
open ──triage──▶ triaged ──assign──▶ assigned ──fix──▶ fix_claimed
                                                         │
                                      QA tests ──────────┤
                                                        ▼
                        changes_requested ◀── fail ── qa_verified
                               │                        │ architect approves
                               │                        ▼
                               │                architect_approved
                               │                        │ production approves
                               │                        ▼
                               │                production_approved
                               │                        │ security retest PASSES
                               ▼                        ▼
                    (developer new round)            resolved
```

- **Gate order per finding is strictly:** Developer fix → QA tests pass → Senior Software Architect approves → Senior Production Engineer approves → Security Engineer retests pass → `resolved`.
- Only `finding review <id> security` with verdict `pass` can set `resolved`. No other command can forge `resolved`.
- A QA failure or any reviewer rejection sets `changes_requested`, records the stage and blocking issues, and requires the developer to produce a **new fix round**. The prior round is archived in `finding.rounds`, the round counter increments, and QA + both senior approvals are cleared.
- Recording any new fix increments the run `epoch` and invalidates both final senior reviews. Adding findings after final reviews also invalidates them.
- Manual states: `blocked`, `deferred`, `false_positive`, `duplicate`. They require a reason. **P0/P1 deferral blocks the release gate unless `--approved-by` records explicit user/owner approval.** `false_positive`/`duplicate` should cite the evidence in the reason. Manual states can be reopened (`finding reopen`) but resolved findings cannot; create a new finding with new evidence instead.
- Categories: `security`, `backend`, `frontend`, `database`, `devops`, `testing`, `performance`, `architecture`, `reliability`, `documentation`, `other`.
- Priorities: `P0` (Critical/emergency), `P1` (High), `P2` (Medium), `P3` (Low). Severity maps by default Critical→P0, High→P1, Medium→P2, Low→P3; the orchestrator may adjust during triage with recorded reasoning.

## 5. Artifact schemas (exact)

### 5.1 Audit report — `audit/<agent>.json`

```json
{
  "agent": "security-engineer",
  "run_id": "run-20261219...",
  "scope": "What was audited and the authorization boundary.",
  "coverage": ["Auth/session", "Authorization/IDOR", "RLS/SQL", "..."],
  "limitations": ["No live environment was accessed; static analysis only."],
  "findings": [
    {
      "title": "Short, specific title",
      "category": "security",
      "severity": "High",
      "description": "What is wrong and which control fails.",
      "affected_files": ["app/api/example/route.ts"],
      "location": { "file": "app/api/example/route.ts", "line": 24 },
      "attack_scenario": "Required for category=security. Realistic actor + steps + impact.",
      "evidence": "Required for category=security. Exact code path/lines; safe PoC or executed command + actual output; label static vs executed.",
      "recommendation": "Concrete remediation. Required for all findings.",
      "cwe": "CWE-639",
      "priority_suggested": "P1",
      "assignee_suggested": "backend-engineer"
    }
  ]
}
```

- `origin` is supplied by `--origin <agent-id>` when ingesting (or an `origin`/`source` field per finding, which must be one of the 8 agent IDs).
- `location.line` may be a number or string range (e.g. `"40-58"`). `location` may also be `"path:line"` but `{file, line}` is required in practice for security findings.
- For `category: "security"` the ledger **rejects** the finding unless `severity` (`Critical|High|Medium|Low`), `attack_scenario`, `evidence`, `recommendation`, `location.file`, and `location.line` are all present. If `affected_files` is omitted, `location.file` is used.
- Non-security findings still require `title`, `category`, `description`, `recommendation`, and at least one of `affected_files` / `location`.
- `priority_suggested` is optional; `assignee_suggested` must be one of the five development agents.
- Unknown/extra fields are ignored by the ledger — the deliverable fields above are what count.

### 5.2 Fix handoff — `handoffs/<F-ID>-fix.json` (assigned developer)

```json
{
  "summary": "What changed and why the root cause is fixed.",
  "root_cause": "Underlying cause.",
  "changes": ["Concrete change 1", "Concrete change 2"],
  "files_changed": ["path/to/file.ts"],
  "breaking_changes": "none",
  "migration_required": false,
  "migration_notes": "",
  "commands_run": [
    { "command": "npm run typecheck", "status": "pass", "output": "actual result excerpt", "exit_code": 0 }
  ],
  "remaining_risks": []
}
```

- `summary` and `files_changed` (≥1) are required. `migration_required: true` requires `migration_notes` (forward plan, rollout/rollback, DB verification status).
- `commands_run` entries use status `pass|fail|not_run|not_applicable`; never claim a command you did not run.
- The fix must be recorded by the finding's assignee (`--actor` optional; if given it must match).

### 5.3 QA verification — `handoffs/<F-ID>-qa.json` (QA only)

```json
{
  "verdict": "pass",
  "tests_added": ["tests/path/finding.test.ts"],
  "tests_modified": [],
  "commands_run": [
    { "command": "node --test tests/path/finding.test.ts", "status": "pass", "output": "actual output: tests 3, pass 3, fail 0" }
  ],
  "reproduces_issue": true,
  "notes": "What the test asserts and why it validates the fix.",
  "blocking_issues": []
}
```

- `verdict: "pass"` requires ≥1 test file in `tests_added`/`tests_modified`, ≥1 executed command with `status: "pass"` and **non-empty actual output**, and **no** `fail` command. Missing runner/tooling is a legit blocker: use `"verdict": "fail"` with `blocking_issues`/`notes` and actual failure output — never fabricate a pass.
- `verdict: "fail"` requires `blocking_issues` or `notes`; actual failing command output goes in `commands_run`.
- Test files must be real and deterministic; no production/external network side effects.

### 5.4 Senior per-finding review — `handoffs/<F-ID>-architect.json` / `<F-ID>-production.json`

```json
{
  "finding_id": "F-001",
  "verdict": "approved",
  "notes": "What was independently inspected and why it is acceptable.",
  "checks": ["Read fix diff in app/actions/x.ts", "Read QA test tests/x.test.ts", "Re-traced failure path"],
  "blocking_issues": [],
  "commands_run": []
}
```

- `verdict`: `approved` or `changes_requested` (accepts synonyms, normalized). Approval requires `notes`; rejection requires `notes` or `blocking_issues`.
- `recorded_by` is optional in the file but if present must equal the reviewer agent ID; the ledger always stamps the reviewer from the role.

### 5.5 Security retest — `handoffs/<F-ID>-security-retest.json`

```json
{
  "finding_id": "F-001",
  "verdict": "pass",
  "notes": "Retested original attack path and alternate entry points; what is now blocked and where.",
  "checks": ["Read fix diff", "Checked guard at app/actions/x.ts:42", "Reviewed QA test"],
  "blocking_issues": [],
  "commands_run": [
    { "command": "node --test tests/security/example.test.mjs", "status": "pass", "output": "actual output excerpt" }
  ]
}
```

- `verdict`: `pass` or `fail`. Only `pass` resolves the finding. `fail` must include `blocking_issues`/`notes` and sends the finding to `changes_requested`.
- Evidence must distinguish executed tests from static code-path analysis.

### 5.6 Final senior review — `handoffs/final-architect.json` / `final-production.json`

```json
{
  "verdict": "approved",
  "notes": "Independent final assessment of the whole run.",
  "checks": ["Inspected all findings and rounds", "Reviewed verification outputs", "Checked residual risks"],
  "blocking_issues": [],
  "commands_run": []
}
```

- Both final reviews are required for `full` mode (or any mode where fixes were made) and must match the current run `epoch`. A rejection adds blocking items; address them through new findings (which invalidates prior final reviews) and re-review.

### 5.7 Run-level verification — `handoffs/verification-<stage>.json` (QA -> orchestrator)

```json
{
  "stage": "pre-review",
  "checks": [
    { "kind": "messages", "name": "npm run check:messages", "command": "npm run check:messages", "status": "pass", "output": "actual output excerpt" },
    { "kind": "typecheck", "name": "npm run typecheck", "command": "npm run typecheck", "status": "pass", "output": "actual output excerpt" },
    { "kind": "lint", "name": "npm run lint", "command": "npm run lint", "status": "pass", "output": "actual output excerpt" },
    { "kind": "build", "name": "npm run build", "command": "npm run build", "status": "pass", "output": "actual output excerpt" }
  ],
  "not_run": [{ "name": "unit/integration tests", "reason": "No test runner configured in package.json; see risk R-001" }],
  "blocking_issues": [],
  "notes": ""
}
```

The orchestrator records each check via `run verification add`. `kind` must be one of `test|typecheck|lint|format|messages|build|deploy|security|other`. Latest record per `kind:name` decides the gate; a latest `fail` blocks. Verifications from an older epoch produce a staleness warning — rerun after any code/finding change.

### 5.8 Residual risk — recorded by orchestrator from reviewers/security

`run risk add --title ... --description ... --severity Critical|High|Medium|Low --mitigation ... --owner ... --actor <reviewer|security-engineer>`. These appear in the report's "Remaining Production Risks" section.

### 5.9 Final security assessment — `handoffs/security-final.json` (Security Engineer)

Free-form JSON documented in the security agent prompt; must include: vulnerabilities by severity with final statuses/rounds, unresolved/deferred security findings, residual security risks with severity + mitigation, limitations of testing (e.g., static-only), and whether anything should block release.

## 6. The 7 phases

### Phase 1 — Reconnaissance (read-only)

Orchestrator creates the run, sets phase `recon`, and maps the repository read-only: stack, routes, auth/data flow, migrations, existing tests, docs/code drift, generated/excluded directories (`node_modules`, `.next`, `.dist`, archives), and scope constraints. Never read `.env*` except `.env.example`. Record focus and scope notes with `run note`. No code edits, no builds required yet.

### Phase 2 — Parallel audit

Set phase `audit`. Spawn **all 8 specialists in parallel** (or the subset your command asks for; `/engineering-cycle` uses all 8) as real subagent sessions. Each gets a task packet (`RUN_ID`, `RUN_DIR`, their audit artifact path, read-only constraint, output schema) and independently audits their remit, writing `audit/<agent>.json`. Specialists never edit application code in this phase. While waiting, the orchestrator may do read-only recon. As each completes: log the session ID, validate the artifact JSON shape, and ingest with `finding add --from <audit path> --origin <agent> --run <RUN_ID>`. If the ledger rejects an artifact, send a follow-up to the same `sessionID` with the exact error and require a corrected artifact (or explicitly drop invalid findings — never hand-edit the ledger). Track coverage gaps and unverified areas.

### Phase 3 — Prioritization & task planning

Set phase `triage`. Collect all ingested findings. Deduplicate (same root cause/file/location), merge duplicates into one canonical finding, and mark duplicates via `finding state <id> duplicate --reason "Duplicates F-00X: ..."` (with evidence). Validate/refine severity and priority; every non-duplicate/non-false-positive finding must be triaged to `P0`–`P3` and assigned to one of the five development agents with `finding triage` + `finding assign` (or triage with `--assignee` then `assign`). Routing guidance: backend/API/auth/business logic → `backend-engineer`; UI/RTL/a11y/state → `frontend-engineer`; SQL/RLS/migrations/indexes → `database-engineer`; build/env/CI/headers/observability → `devops-engineer`; missing tests/test infrastructure → `qa-testing-engineer` (dependency/test-script needs are routed to `devops-engineer` only after explicit user approval). Build a plan: priority order P0→P3, ownership per file, and conflicts. **Never run two fixers concurrently if they could edit the same file or shared file** (e.g., `messages/*.json`, `lib/validation.ts`, `next.config.ts`, `package.json`, `proxy.ts`, `lib/supabase/*`). Serialize or re-assign so each file has one writer at a time. Record the plan in `run note`.

### Phase 4 — Implementation (per finding, gated)

Set phase `implementation`. For each finding (parallelize only file-disjoint chains):

1. **Developer fix** — spawn the assigned developer with a task packet (`RUN_ID`, finding ID, full finding + reproduction, scope/allowed files, approved dependencies/decisions, required artifact path `handoffs/<F-ID>-fix.json`, instructions to read actual code first and run real checks). On completion log session ID, read the artifact, verify changed files match the claim, then `finding fix <F-ID> --from <fix path> --actor <dev>`. If the developer reports blockers or the artifact is invalid, resolve before advancing; record blockers truthfully (`finding state ... blocked` only if truly blocked, with reason). Any fix outside the developer's remit must be split/routed — never let one agent edit another's files.
2. **QA verification** — spawn `qa-testing-engineer` with the finding, fix artifact, and paths. QA inspects the actual changes, writes/updates tests within allowed paths, runs them, writes `handoffs/<F-ID>-qa.json`, then `finding tests <F-ID> --from <qa path>`. On `pass` the status becomes `qa_verified`; on `fail` it becomes `changes_requested` → send QA's blocking issues back to the developer via follow-up (`sessionID` if still useful, otherwise a new task packet) and record the new fix round. Tests must pass for real; no fabricated outputs.
3. **Senior Software Architect review** — spawn `senior-software-architect` (status `qa_verified`) with finding, fix, QA artifacts, changed files, required `handoffs/<F-ID>-architect.json`. Ingest with `finding review <F-ID> architect --from ...`. `approved` → `architect_approved`; `changes_requested` → back to developer for a new round (archives round, clears QA/approvals).
4. **Senior Production Engineer review** — spawn `senior-production-engineer` independently (status `architect_approved`) with the same inputs plus architect's verdict, required `handoffs/<F-ID>-production.json`. Ingest with `finding review <F-ID> production --from ...`. `approved` → `production_approved`; `changes_requested` → developer new round.
5. **Security Engineer retest** — spawn `security-engineer` (status `production_approved`) with original finding, all fix/QA/review artifacts and changed files, required `handoffs/<F-ID>-security-retest.json`. Ingest with `finding review <F-ID> security --from ...`. `pass` → `resolved`; `fail` → developer new round.

A fix needing SQL/RLS work: the developer reports it; the orchestrator triages a database finding (or assigns the DB Engineer) and sequences edits so the same file is never edited concurrently; QA/Architect/Production/Security still gate the outcome. Do not let developers edit files outside their remit or weaken security/validation to pass checks.

### Phase 5 — Verification (after remediation, before final reviews)

Set phase `verification`. Spawn `qa-testing-engineer` for a run-level verification pass (and `devops-engineer` for build/deploy-readiness checks if useful). They run the project's actual checks on the current tree, capturing real output excerpts:

- `npm run check:messages`
- `npm run typecheck`
- `npm run lint`
- `npm run format:check` (do not run formatters that rewrite unrelated files; if formatting fails, report it and fix only scoped files or route to the owner)
- `npm run build`
- Any configured test suite (currently none in `package.json`; verify whether QA/tooling added one — if not, record `test` as `not_run` with the reason and risk)
- Security checks (e.g., targeted tests, static confirmations, secret scan patterns without printing secrets)

The orchestrator records each result with `run verification add` (pass/fail require actual output; not-run requires reason). Any latest `fail` blocks; fix through new finding rounds (which invalidates final reviews) and re-run affected checks. Also have the Database Engineer review any migration/config changes statically and state clearly that no live database was migrated. Ask senior reviewers/security for candidate residual risks and record them with `run risk add` (with owner/mitigation).

### Phase 6 — Senior approval (final run review)

Preconditions: `run gate` shows no unresolved actionable findings (all `resolved`, or justified `deferred`/`false_positive`/`duplicate` with required approvals), no failing latest verification, all required checks recorded for the current epoch, and residual risks recorded. Set phase `review`.

1. Spawn `senior-software-architect` for final architecture review → `handoffs/final-architect.json`; ingest `run final-review architect --from ...`.
2. Spawn `senior-production-engineer` **independently** for final production review → `handoffs/final-production.json`; ingest `run final-review production --from ...`.
3. Run `run gate`. If either review requests changes, create new findings from the blocking issues (or route to the right developer via triage), return to Phase 4/5 for remediation and fresh verification, then repeat both final reviews. New fixes/findings invalidate prior final reviews by design. Never edit `run.json` to get around this.
4. Only when both final approvals exist for the current epoch and gate is ready should the run proceed.

### Phase 7 — Final report & handoff

Set phase `reporting` (then `complete` if gate ready, otherwise `blocked`). Run `node $eng run report` to write `.opencode/engineering/runs/<RUN_ID>/report.md`. Verify the generated report includes: total issues, fixed count, unresolved list, security vulnerabilities by severity, files modified, tests added, tests executed and actual results (including not-run items), build/deploy verification, both senior verdicts, and remaining production risks. Present a concise summary to the user with the report path, run ID, gate status, and any items requiring human approval (e.g., deferred P0/P1, missing test runner, unavailable live DB verification). Never claim release readiness when `run gate` is not ready.

## 7. Evidence honesty rules

- Never fabricate artifacts, outputs, session IDs, verdicts, or timestamps. Only the orchestrator writes the ledger, and only after reading a real specialist artifact or running a real command.
- Subagent artifacts must contain the agent's actual independent inspection results; they must not be copied from another reviewer's conclusions.
- If a permission denial, missing tool, missing Docker/DB/network, or timed-out command blocks work, record the blocker with the exact reason and continue safe alternatives or report it as blocked/unresolved in the report.
- The ledger enforces structure and ordering (who can transition what, in which order, with which evidence fields). It cannot by itself prove an agent told the truth; the orchestrator, senior reviewers, and Security Engineer are responsible for verifying that evidence matches the repository.
- Do not commit generated runs as production code; they are engineering records containing paths and command excerpts (never secrets).
