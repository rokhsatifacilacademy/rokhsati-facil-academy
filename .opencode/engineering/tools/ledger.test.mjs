import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  LedgerError,
  addFindings,
  addRisk,
  addVerification,
  assignFinding,
  createRun,
  evaluateGate,
  generateReport,
  listRuns,
  loadRun,
  recordFinalReview,
  recordFix,
  recordReview,
  recordTests,
  reopenFinding,
  setFindingState,
  setRunPhase,
  triageFinding,
} from "./ledger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(__dirname, "engineering.mjs");

function tempRoot(prefix = "rokhsati-eng-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function securityFinding(overrides = {}) {
  return {
    title: "Server action trusts client-supplied role",
    category: "security",
    description: "An admin action accepts role from FormData without verifying the caller is an administrator.",
    recommendation: "Call requireAdmin() before any mutation and use an explicit field allowlist.",
    affected_files: ["app/actions/admin.ts"],
    location: { file: "app/actions/admin.ts", line: 42 },
    severity: "Critical",
    attack_scenario: "A student modifies the form payload and submits role=ADMIN to escalate privileges.",
    evidence: "Code at app/actions/admin.ts:42 reads role from FormData and passes it to updateProfile().",
    cwe: "CWE-269",
    ...overrides,
  };
}

function backendFinding(overrides = {}) {
  return {
    title: "Unhandled Supabase error returns 500",
    category: "backend",
    description: "A missing profile row throws and produces an unstructured 500 response.",
    recommendation: "Return a typed not-found result and log a correlation ID.",
    affected_files: ["lib/services/profile.ts"],
    priority_suggested: "P2",
    ...overrides,
  };
}

function fixEvidence(overrides = {}) {
  return {
    summary: "Enforce admin guard and explicit field allowlist.",
    root_cause: "Guard was missing and input was passed through directly.",
    changes: ["Added requireAdmin() call", "Replaced object spread with pick()"],
    files_changed: ["app/actions/admin.ts"],
    breaking_changes: "none",
    migration_required: false,
    commands_run: [{ command: "npm run typecheck", status: "pass", output: "tsc --noEmit exited 0" }],
    remaining_risks: [],
    ...overrides,
  };
}

function qaEvidence(overrides = {}) {
  return {
    verdict: "pass",
    tests_added: ["tests/security/admin-role-escalation.test.ts"],
    commands_run: [
      {
        command: "node --test tests/security/admin-role-escalation.test.ts",
        status: "pass",
        output: "1..3 # pass 3 # fail 0",
      },
    ],
    reproduces_issue: true,
    notes: "Test fails before fix and passes after fix.",
    blocking_issues: [],
    ...overrides,
  };
}

function reviewEvidence(role, overrides = {}) {
  const base = {
    notes: "Independently inspected the files and reran the relevant checks.",
    checks: ["Read changed files", "Ran tests"],
    blocking_issues: [],
    ...overrides,
  };
  if (role === "security") return { verdict: "pass", ...base, ...overrides };
  return { verdict: "approved", ...base, ...overrides };
}

function addVerifications(root, runId) {
  for (const [kind, name, output] of [
    ["typecheck", "npm run typecheck", "tsc --noEmit exited 0"],
    ["lint", "npm run lint", "eslint exited 0"],
    ["build", "npm run build", "next build completed successfully"],
  ]) {
    addVerification(root, runId, { kind, name, status: "pass", output, actor: "qa-testing-engineer" });
  }
}

function fullApprove(root, runId, findingId, { round } = {}) {
  recordFix(root, runId, findingId, fixEvidence({ files_changed: [`src/${findingId}.ts`] }));
  recordTests(root, runId, findingId, qaEvidence());
  recordReview(root, runId, findingId, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordReview(root, runId, findingId, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  recordReview(
    root,
    runId,
    findingId,
    "security",
    reviewEvidence("security", { recorded_by: "security-engineer", notes: `Retested in round ${round ?? "current"}; original attack no longer works.` }),
  );
}

test("createRun creates state, directories, LATEST pointer, and listRuns reports it", () => {
  const root = tempRoot();
  const { run, runDir } = createRun(root, { title: "Test run", focus: "auth", mode: "full" });
  assert.match(run.id, /^run-\d{14}-[0-9a-f]{4}$/);
  assert.equal(run.phase, "created");
  assert.ok(fs.existsSync(path.join(runDir, "run.json")));
  assert.ok(fs.existsSync(path.join(runDir, "audit")));
  assert.ok(fs.existsSync(path.join(runDir, "handoffs")));
  assert.equal(fs.readFileSync(path.join(root, ".opencode", "engineering", "runs", "LATEST"), "utf8").trim(), run.id);
  const listed = listRuns(root);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, run.id);
  const latest = loadRun(root, "latest");
  assert.equal(latest.run.id, run.id);
});

test("security findings require location, severity, attack scenario, evidence, and recommendation", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Validation" });
  for (const field of ["severity", "attack_scenario", "evidence", "location", "recommendation"]) {
    const invalid = securityFinding();
    delete invalid[field];
    assert.throws(() => addFindings(root, run.id, invalid, { origin: "security-engineer" }), LedgerError, `missing ${field} should fail`);
  }
  assert.throws(
    () =>
      addFindings(root, run.id, securityFinding({ affected_files: [], location: null }), {
        origin: "security-engineer",
      }),
    /at least one file|\"location\" is required/,
  );
  assert.throws(
    () => addFindings(root, run.id, securityFinding({ location: { file: "app/actions/admin.ts" } }), { origin: "security-engineer" }),
    /location\.line/,
  );
  // A valid location.file is accepted as the affected file when affected_files is omitted.
  const { added: derived } = addFindings(root, run.id, securityFinding({ affected_files: undefined }), {
    origin: "security-engineer",
  });
  assert.deepEqual(derived[0].affected_files, ["app/actions/admin.ts"]);
  const { added } = addFindings(root, run.id, { findings: [securityFinding(), backendFinding()] }, { origin: "security-engineer" });
  assert.equal(added.length, 2);
  assert.deepEqual(added.map((f) => f.id), ["F-002", "F-003"]);
  assert.equal(added[0].priority_suggested, "P0");
  assert.equal(added[0].status, "open");
  assert.equal(added[1].priority_suggested, "P2");
  assert.equal(added[1].category, "backend");
});

test("full gated pipeline resolves a finding and gate requires verifications and final reviews", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Full pipeline" });
  const { added } = addFindings(root, run.id, securityFinding(), { origin: "security-engineer" });
  const id = added[0].id;

  triageFinding(root, run.id, id, { priority: "P0", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  recordFix(root, run.id, id, fixEvidence());
  recordTests(root, run.id, id, qaEvidence());
  recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordReview(root, run.id, id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" }));

  let { run: current } = loadRun(root, run.id);
  assert.equal(current.findings[0].status, "resolved");
  assert.equal(current.findings[0].round, 1);

  // Without final reviews, gate is not ready.
  let gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, false);
  assert.ok(gate.blocking.some((item) => item.id === "final:architect"));
  assert.ok(gate.blocking.some((item) => item.id === "final:production"));

  addVerifications(root, run.id);
  recordFinalReview(root, run.id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordFinalReview(root, run.id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, true, JSON.stringify(gate.blocking));
  assert.equal(gate.securityBySeverity.Critical.total, 1);
  assert.equal(gate.securityBySeverity.Critical.resolved, 1);

  const report = generateReport(root, run.id);
  assert.ok(fs.existsSync(report.reportPath));
  assert.match(report.markdown, /## 2\. Security Vulnerabilities by Severity/);
  assert.match(report.markdown, /\| Critical \| 1 \| 1 \| 0 \|/);
  assert.match(report.markdown, /## 7\. Files Modified/);
  assert.match(report.markdown, /app\/actions\/admin\.ts/);
  assert.match(report.markdown, /tests\/security\/admin-role-escalation\.test\.ts/);
  assert.match(report.markdown, /## 9\. Tests Executed and Results/);
  assert.match(report.markdown, /## 10\. Build and Deployment Verification/);
  assert.match(report.markdown, /## 12\. Remaining Production Risks/);
  assert.match(report.markdown, /\*\*Ready:\*\* YES/);
});

test("gate order is enforced: approvals cannot be skipped or recorded out of order", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Gate order" });
  const id = addFindings(root, run.id, securityFinding(), { origin: "security-engineer" }).added[0].id;
  assert.throws(() => recordFix(root, run.id, id, fixEvidence()), /Cannot record a fix/);
  triageFinding(root, run.id, id, { priority: "P0", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  assert.throws(() => recordTests(root, run.id, id, qaEvidence()), /Expected "fix_claimed"/);
  recordFix(root, run.id, id, fixEvidence());
  assert.throws(
    () => recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" })),
    /Expected "qa_verified"/,
  );
  recordTests(root, run.id, id, qaEvidence());
  assert.throws(
    () => recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" })),
    /Expected "production_approved"/,
  );
  recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  assert.throws(
    () => recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" })),
    /Expected "production_approved"/,
  );
  recordReview(root, run.id, id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" }));
  assert.equal(loadRun(root, run.id).run.findings[0].status, "resolved");
});

test("reviewer identity is enforced", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Reviewer identity" });
  const id = addFindings(root, run.id, backendFinding(), { origin: "backend-engineer" }).added[0].id;
  triageFinding(root, run.id, id, { priority: "P2", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  recordFix(root, run.id, id, fixEvidence());
  recordTests(root, run.id, id, qaEvidence());
  assert.throws(
    () =>
      recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "backend-engineer" })),
    /must be recorded by senior-software-architect/,
  );
});

test("rejection resets downstream gates; new fix archives old round and invalidates final reviews", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Rounds" });
  const id = addFindings(root, run.id, backendFinding(), { origin: "backend-engineer" }).added[0].id;
  triageFinding(root, run.id, id, { priority: "P2", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  recordFix(root, run.id, id, fixEvidence());
  recordTests(root, run.id, id, qaEvidence());
  recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  // Architect had approved, but production finds a race condition.
  recordReview(
    root,
    run.id,
    id,
    "production",
    reviewEvidence("production", {
      verdict: "changes_requested",
      recorded_by: "senior-production-engineer",
      notes: "Guard is still bypassable by concurrent requests.",
      blocking_issues: ["Race on duplicate check"],
    }),
  );
  let finding = loadRun(root, run.id).run.findings[0];
  assert.equal(finding.status, "changes_requested");
  assert.equal(finding.stateReason.stage, "production");

  // Old approvals belong to round 1; attempting to advance without a new fix must fail.
  assert.throws(
    () => recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" })),
    /Expected "production_approved"/,
  );

  recordFix(root, run.id, id, fixEvidence({ summary: "Add atomic uniqueness check and transaction." }));
  finding = loadRun(root, run.id).run.findings[0];
  assert.equal(finding.round, 2);
  assert.equal(finding.status, "fix_claimed");
  assert.equal(finding.tests, null);
  assert.equal(finding.reviews.architect, null);
  assert.equal(finding.reviews.production, null);
  assert.equal(finding.rounds.length, 1);
  assert.equal(finding.rounds[0].round, 1);
  assert.equal(finding.rounds[0].reviews.production.verdict, "changes_requested");

  recordTests(root, run.id, id, qaEvidence());
  recordReview(root, run.id, id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordReview(root, run.id, id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  recordReview(root, run.id, id, "security", reviewEvidence("security", { recorded_by: "security-engineer" }));
  finding = loadRun(root, run.id).run.findings[0];
  assert.equal(finding.status, "resolved");
  assert.equal(finding.round, 2);
  assert.equal(finding.resolution.round, 2);
});

test("QA pass requires real test files, commands with pass status and actual output", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "QA evidence" });
  const id = addFindings(root, run.id, backendFinding(), { origin: "backend-engineer" }).added[0].id;
  triageFinding(root, run.id, id, { priority: "P2", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  recordFix(root, run.id, id, fixEvidence());
  assert.throws(() => recordTests(root, run.id, id, qaEvidence({ tests_added: [], tests_modified: [] })), /at least one test file/);
  assert.throws(() => recordTests(root, run.id, id, qaEvidence({ commands_run: [] })), /executed command/);
  assert.throws(
    () => recordTests(root, run.id, id, qaEvidence({ commands_run: [{ command: "npm test", status: "pass", output: "" }] })),
    /actual "output"/,
  );
  assert.throws(
    () =>
      recordTests(root, run.id, id, {
        ...qaEvidence(),
        commands_run: [{ command: "npm test", status: "fail", output: "1 failed" }],
      }),
    /cannot be pass when a recorded command has status fail/,
  );
  // A failing QA verdict is recorded and sends the finding back to the developer.
  recordTests(
    root,
    run.id,
    id,
    qaEvidence({
      verdict: "fail",
      tests_added: [],
      commands_run: [{ command: "node --test tests/foo.test.ts", status: "fail", output: "expected 404, got 500" }],
      blocking_issues: ["Still returns 500"],
    }),
  );
  const finding = loadRun(root, run.id).run.findings[0];
  assert.equal(finding.status, "changes_requested");
  assert.equal(finding.stateReason.stage, "qa");
});

test("manual states cannot forge resolution; P0/P1 deferral requires explicit approval", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "States", mode: "audit" });
  const id = addFindings(root, run.id, securityFinding(), { origin: "security-engineer" }).added[0].id;
  triageFinding(root, run.id, id, { priority: "P0", assignee: "backend-engineer" });
  assert.throws(() => setFindingState(root, run.id, id, "resolved", { reason: "trust me" }), /Manual state must be one of/);
  assert.throws(() => setFindingState(root, run.id, id, "deferred", { reason: "" }), /reason/);
  setFindingState(root, run.id, id, "deferred", { reason: "Needs product decision" });
  let gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, false);
  assert.ok(gate.blocking.some((item) => /deferred without explicit user\/owner approval/.test(item.reason)));

  setFindingState(root, run.id, id, "deferred", { reason: "Accepted by owner for launch", approvedBy: "user:akram" });
  gate = evaluateGate(root, run.id);
  // No fixes were made, so final reviews are not required; only the deferred warning remains.
  assert.equal(gate.ready, true, JSON.stringify(gate.blocking));
  assert.ok(gate.warnings.some((warning) => /deferred/.test(warning)));

  reopenFinding(root, run.id, id, { notes: "Reopening for remediation" });
  const finding = loadRun(root, run.id).run.findings[0];
  assert.equal(finding.status, "triaged");
  gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, false);
});

test("new fix invalidates final senior reviews and gate detects stale verification", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Stale approvals" });
  const id = addFindings(root, run.id, backendFinding(), { origin: "backend-engineer" }).added[0].id;
  triageFinding(root, run.id, id, { priority: "P2", assignee: "backend-engineer" });
  assignFinding(root, run.id, id, { assignee: "backend-engineer" });
  fullApprove(root, run.id, id);
  addVerifications(root, run.id);
  recordFinalReview(root, run.id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordFinalReview(root, run.id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  assert.equal(evaluateGate(root, run.id).ready, true);

  // A new finding (e.g., regression reported after review) invalidates final reviews.
  const second = addFindings(root, run.id, backendFinding({ title: "Regression" }), { origin: "qa-testing-engineer" }).added[0].id;
  let { run: current } = loadRun(root, run.id);
  assert.equal(current.finalReviews.architect, null);
  assert.equal(current.finalReviews.production, null);
  assert.equal(evaluateGate(root, run.id).ready, false);

  triageFinding(root, run.id, second, { priority: "P2", assignee: "backend-engineer" });
  assignFinding(root, run.id, second, { assignee: "backend-engineer" });
  recordFix(root, run.id, second, fixEvidence({ files_changed: ["lib/services/profile.ts"] }));
  recordTests(root, run.id, second, qaEvidence());
  recordReview(root, run.id, second, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordReview(root, run.id, second, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  recordReview(root, run.id, second, "security", reviewEvidence("security", { recorded_by: "security-engineer" }));
  recordFinalReview(root, run.id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordFinalReview(root, run.id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  const gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, true, JSON.stringify(gate.blocking));
  assert.ok(gate.warnings.some((warning) => /recorded before the latest code\/finding change/.test(warning)));
});

test("failed latest verification blocks release gate; risks appear in report", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Gate verifications" });
  addVerifications(root, run.id);
  addVerification(root, run.id, { kind: "build", name: "npm run build", status: "fail", output: "Type error in app/page.tsx" });
  addRisk(root, run.id, { title: "No MFA for admin accounts", description: "Admin login is password-only.", severity: "Medium", mitigation: "Strong unique passwords and rate limits." });
  recordFinalReview(root, run.id, "architect", reviewEvidence("architect", { recorded_by: "senior-software-architect" }));
  recordFinalReview(root, run.id, "production", reviewEvidence("production", { recorded_by: "senior-production-engineer" }));
  const gate = evaluateGate(root, run.id);
  assert.equal(gate.ready, false);
  assert.ok(gate.blocking.some((item) => item.id === "verification:npm run build"));
  const report = generateReport(root, run.id);
  assert.match(report.markdown, /No MFA for admin accounts/);
  assert.match(report.markdown, /Type error in app\/page\.tsx/);
  assert.match(report.markdown, /\*\*Ready:\*\* NO/);
});

test("phase transitions are recorded", () => {
  const root = tempRoot();
  const { run } = createRun(root, { title: "Phases" });
  setRunPhase(root, run.id, "recon", { notes: "read-only inspection" });
  setRunPhase(root, run.id, "audit");
  const { run: current } = loadRun(root, run.id);
  assert.equal(current.phase, "audit");
  assert.equal(current.events.filter((event) => event.type === "phase").length, 2);
  assert.throws(() => setRunPhase(root, run.id, "invalid-phase"), LedgerError);
});

test("CLI wrapper creates a run and ingests findings via JSON file", () => {
  const root = tempRoot();
  const env = { ...process.env, ENGINEERING_ROOT: root };
  const runCreate = spawnSync(process.execPath, [cli, "run", "create", "--title", "CLI run", "--mode", "audit"], { env, encoding: "utf8" });
  assert.equal(runCreate.status, 0, runCreate.stderr);
  const created = JSON.parse(runCreate.stdout);
  assert.equal(created.mode, "audit");
  const auditFile = path.join(root, "audit-input.json");
  fs.writeFileSync(auditFile, JSON.stringify({ findings: [securityFinding(), backendFinding()] }), "utf8");
  const add = spawnSync(process.execPath, [cli, "finding", "add", "--from", auditFile, "--origin", "security-engineer", "--run", created.runId], { env, encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  assert.equal(JSON.parse(add.stdout).added.length, 2);
  const show = spawnSync(process.execPath, [cli, "run", "show", "--run", created.runId], { env, encoding: "utf8" });
  assert.equal(show.status, 0, show.stderr);
  assert.equal(JSON.parse(show.stdout).summary.total, 2);
  const gate = spawnSync(process.execPath, [cli, "run", "gate", "--run", created.runId], { env, encoding: "utf8" });
  assert.equal(gate.status, 2);
  assert.equal(JSON.parse(gate.stdout).ready, false);
});
