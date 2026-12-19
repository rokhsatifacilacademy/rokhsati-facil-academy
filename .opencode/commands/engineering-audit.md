---
description: "Read-only multi-agent audit: recon, parallel audit by all specialists, triage P0–P3, ingestion, and audit report (no code fixes)."
agent: build
---

Run the audit-only engineering workflow as the Engineering Orchestrator (`build`), following `.opencode/engineering/ORCHESTRATOR.md`, `.opencode/engineering/WORKFLOW.md`, and `.opencode/engineering/RULES.md`. Read those files first.

User arguments / scope: $ARGUMENTS

Run rules:
- This command is READ-ONLY on application code: no fixes, no code/test/config edits, no builds that modify tracked source (Phase 2 auditors must not modify app code). Do not run Phase 4 fixes.
- Create a run with `--mode audit` (or `--mode security-audit` if the arguments explicitly request a security-only audit; you may narrow auditors to `security-engineer`, `database-engineer`, `backend-engineer`, `devops-engineer` and the two senior reviewers for a security-focused mode, but default is all 8). Title/focus come from the arguments.
- Run Phase 1 (read-only recon by you), then Phase 2: spawn all 8 specialists in parallel as real `subagent` sessions, each writing `.opencode/engineering/runs/<RUN_ID>/audit/<agent>.json` in the exact schema. Log real session IDs; never fabricate reports or findings.
- Ingest each valid artifact with `finding add --from <audit path> --origin <agent> --run <RUN_ID>`. If the ledger rejects an artifact, follow up with that subagent (same sessionID) quoting the exact error and require a corrected artifact. Log blocked/failed auditors honestly.
- Phase 3: deduplicate and triage every finding to P0–P3 (`finding triage ... --assignee <suggested dev> --notes "..."`), marking only evidenced duplicates/false positives with `finding state ... --reason "..."`. Do not assign implementation work (leave status `triaged`). Ask the user only if a P0/P1 scope decision requires approval.
- Phase 7 (audit variant): set phase `audit_complete`, run `run report`, and present a concise summary: run ID, report path, findings by category and priority, security vulnerabilities by severity, top P0/P1 items with file:line, coverage gaps/limitations, and a clear statement that no fixes were applied and the release gate is not satisfied (audit-only). Never claim release readiness from an audit-only run.
