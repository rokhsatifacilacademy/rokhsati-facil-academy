---
description: "Regenerate the engineering run's gate status and final report from ledger evidence, then present the release verdict."
agent: build
---

Generate the final report for the existing engineering run from the ledger evidence, following `.opencode/engineering/WORKFLOW.md` and `.opencode/engineering/ORCHESTRATOR.md`.

Arguments / run scope: $ARGUMENTS

Run rules:
- Use the existing run (run id from arguments or `latest`). If none exists, stop and tell the user. Do not modify findings, verification records, verdicts, application code, tests, or configs — this is a reporting pass only.
- Run `node .opencode/engineering/tools/engineering.mjs run gate --run <RUN_ID>` and `node .opencode/engineering/tools/engineering.mjs run report --run <RUN_ID>`. Read `.opencode/engineering/runs/<RUN_ID>/report.md` and verify it contains: total issues, fixed, unresolved, security vulnerabilities by severity, files modified, tests added, tests executed and actual results (including not-run items), build/deploy verification, both senior final reviews, remaining production risks, and the release gate verdict.
- Do not edit the generated report by hand; if content is missing or inaccurate, report the underlying evidence gap to the user (or route to the right command) instead of fabricating content.
- If the run phase was `reporting` or the gate is ready, set phase `reporting` then `complete` only when `run gate` reports ready. Otherwise leave phase unchanged (do not mark blocked/complete unless the user asks) and clearly state the gate is NOT ready.
- Present a concise report to the user: run ID, report path, gate ready yes/no, total/fixed/unresolved counts, security vulnerabilities by severity with unresolved IDs, verification results summary, both senior verdicts, remaining risks, and blocking items/approvals needed.
