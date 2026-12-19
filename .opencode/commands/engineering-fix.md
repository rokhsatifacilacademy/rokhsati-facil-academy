---
description: "Continue gated remediation for specific finding IDs in an existing engineering run (developer fix → QA → architect → production → security retest)."
agent: build
---

Continue the gated implementation workflow for specific findings in an existing engineering run, following `.opencode/engineering/ORCHESTRATOR.md`, `.opencode/engineering/WORKFLOW.md`, and `.opencode/engineering/RULES.md`.

Arguments (finding IDs / scope): $ARGUMENTS

Run rules:
- Use the existing run: if arguments include a run id use it, otherwise use `latest`. If no run exists, stop and tell the user to run `/engineering-cycle` or `/engineering-audit` first. Read `run.json` and the events before acting.
- Target findings: if the arguments list finding IDs (e.g., `F-001 F-003`), process only those. Otherwise process all findings that are not yet `resolved`, `deferred`, `false_positive`, or `duplicate`, in priority order P0→P3.
- For each target finding, resume from its current status and run only the next valid step in the gate order:
  - `open` → triage (`finding triage ... --priority ... --assignee ...`), then assign.
  - `triaged` → assign to the owning development agent.
  - `assigned` / `changes_requested` → spawn the assigned developer with the full finding, prior-round blocking issues, allowed files, and required `handoffs/<F-ID>-fix.json`; ingest with `finding fix`.
  - `fix_claimed` → spawn `qa-testing-engineer` for verification (`handoffs/<F-ID>-qa.json`); ingest with `finding tests`.
  - `qa_verified` → spawn `senior-software-architect` (`handoffs/<F-ID>-architect.json`); ingest with `finding review <F-ID> architect`.
  - `architect_approved` → spawn `senior-production-engineer` independently (`handoffs/<F-ID>-production.json`); ingest with `finding review <F-ID> production`.
  - `production_approved` → spawn `security-engineer` to retest (`handoffs/<F-ID>-security-retest.json`); ingest with `finding review <F-ID> security`.
- Use real `subagent` calls only; log real session IDs with `run note --session`; never fabricate artifacts, verdicts, or outputs. Do not edit application code yourself. Never skip a gate or ask a reviewer to rubber-stamp.
- File-conflict safety: never run two fixers that could touch the same file concurrently. If a fix needs another specialist's files (UI, SQL/RLS, tooling), triage a separate finding for that owner and sequence the work.
- A QA/architect/production/security rejection sends the finding to `changes_requested`; route the blocking issues back to the developer for a new round and repeat the gates. If blocked on a user decision (dependency, destructive migration, P0/P1 deferral approval), ask via `question` or record blocked with the exact reason.
- When the targeted findings are resolved (or genuinely blocked), report concisely: finding IDs and final statuses/rounds, files changed, tests added, verdict summary, any blockers, and next suggested command (`/engineering-verify` when ready for run-level verification and final reviews, or `/engineering-cycle` to continue all findings).
