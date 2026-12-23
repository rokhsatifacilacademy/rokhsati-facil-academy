---
description: "Run the full 7-phase multi-agent engineering & security cycle: recon, parallel audit, triage, gated fixes, verification, senior approvals, final report."
agent: build
---

Execute the complete multi-agent Engineering & Security Cycle for this repository as the Engineering Orchestrator (`build`), following `.opencode/engineering/ORCHESTRATOR.md`, `.opencode/engineering/WORKFLOW.md`, and `.opencode/engineering/RULES.md`. Read those files before starting.

User arguments / scope: $ARGUMENTS

Run rules:
- Parse the arguments: if they specify `mode=audit` or `mode=security-audit`, use that mode; otherwise default to `full`. Treat the remaining text as title/focus/scope and explicit constraints. If the arguments only ask to resume an existing run or process specific finding IDs, follow the resume guidance in `ORCHESTRATOR.md` instead of creating a fresh run.
- Create a new run with `node .opencode/engineering/tools/engineering.mjs run create ...` unless the arguments reference an existing run id to resume.
- You are the orchestrator: do NOT edit application code, tests, configs, migrations, or governance files yourself, and do not "just fix" issues directly. All code/test work is done by the 8 specialist subagents within their permissions. You only run the ledger CLI, read/validate files, and coordinate.
- Execute all 7 phases in order: (1) read-only Reconnaissance, (2) parallel audit by the 8 specialists, (3) prioritization P0–P3 and task assignment, (4) gated implementation, (5) verification (tests, typecheck, lint, messages, format, build, regression, security), (6) independent final approval by both senior reviewers, (7) final report.
- Every step must be a real OpenCode `subagent` invocation (`backend-engineer`, `frontend-engineer`, `database-engineer`, `devops-engineer`, `qa-testing-engineer`, `senior-software-architect`, `senior-production-engineer`, `security-engineer`). Never simulate, invent, or imply agent messages/output; record real `sessionID`s with `run note --session`.
- Native delegation is background parent→child only; there is no peer-to-peer agent messaging. Route every handoff yourself through the artifacts and ledger CLI. After launching subagents, end your turn with a brief status note and wait for completion reports; do not poll or sleep.
- Strict per-finding gate order: assigned developer fix → QA tests pass → Senior Software Architect approves → Senior Production Engineer independently approves → Security Engineer retest passes → resolved. A rejection sends the finding back to the developer for a new round (rounds are archived automatically; final reviews are invalidated by later fixes). Never skip gates or forge resolution.
- Conflict safety: never run two fixers that could edit the same file concurrently. Use the file-conflict plan required in Phase 3.
- Never read `.env`, `.env.local`, or other real env files (`*.pem`, `*.key` too); only `.env.example` is allowed. Never print secrets. Ask the user (question tool) only for real gates: P0/P1 deferral approval, new dependency/test tooling/script approval, destructive migration, or external/production access.
- Never claim a test, lint, typecheck, or build passed without running it and recording actual output. If verification is impossible (e.g., no test runner, no live DB/deployment), record `not_run`/blockers/residual risks honestly.
- Continue through Phases 4–6 until `run gate` is ready or you are genuinely blocked on a user decision or missing capability. Do not stop after the audit.
- Finish Phase 7: run `run report`, verify the generated `report.md`, set phase `complete` only if `run gate` reports ready (otherwise `blocked` with exact reasons), and give the user a concise report: run ID, gate status, total/fixed/unresolved counts, security vulnerabilities by severity, files modified, tests added and executed results, build/deploy verification, both senior final verdicts, remaining production risks, report path, and any items needing user approval.
