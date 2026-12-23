---
description: "Run verification (messages, typecheck, lint, format, tests, build, security) and independent final senior reviews for an existing engineering run."
agent: build
---

Run Phases 5–7 of the engineering workflow for an existing run, following `.opencode/engineering/ORCHESTRATOR.md`, `.opencode/engineering/WORKFLOW.md`, and `.opencode/engineering/RULES.md`.

Arguments / run scope: $ARGUMENTS

Run rules:
- Use the existing run (run id from arguments or `latest`). If none exists, stop and tell the user to run `/engineering-cycle` first. Read `run.json`, `run gate`, findings, verification records, and events before acting.
- You are the orchestrator: do not edit application code, tests, configs, migrations, or governance files yourself; do not hand-write ledger state.
- Phase 5 verification: spawn `qa-testing-engineer` to run the real repository checks on the current tree (`npm run check:messages`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, plus any configured test suite; tests if none exists are recorded `not_run` with the reason) and write `handoffs/verification-<stage>.json` with actual outputs. Record every check with `run verification add` using real `--status`, `--output`, `--command` values. If a migration or DB access changed, have `database-engineer` statically review it and state that no live DB was applied/tested. Have `security-engineer` produce `handoffs/security-final.json` and record residual security risks with `run risk add`.
- If any check fails: route the failure through a real finding and the full Phase 4 gate chain (triage/assign → developer fix → QA → architect → production → security retest), then rerun affected verification. New fixes make older verification stale; re-record evidence for the current epoch. Never bypass, silence, or misreport a failing check.
- Check `run gate`: before final reviews, all findings must be resolved or validly closed (`deferred` with `--approved-by` for P0/P1, evidenced `false_positive`/`duplicate`), no latest verification may be `fail`, and residual risks must be recorded.
- Phase 6: spawn `senior-software-architect` for the independent final review (`handoffs/final-architect.json`), ingest with `run final-review architect --from ...`; then spawn `senior-production-engineer` independently (`handoffs/final-production.json`), ingest with `run final-review production --from ...`. If either requests changes, convert the blocking issues into real findings, run them through Phase 4 gates, re-verify, and repeat both final reviews (prior approvals are invalidated automatically). Never edit verdicts or re-run final review without remediation.
- Run `run gate`. Only if ready: set phase `reporting` then `complete` after generating the report with `run report`. If not ready, do not claim readiness; report the exact blocking items and stop honestly.
- Give the user a concise summary: run ID, gate verdict, verification results (including `not_run` items), both final senior verdicts, residual risks, report path, and any required user approvals.
