#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LedgerError,
  addFindings,
  addRisk,
  addRunNote,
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
  resolveRunId,
  runPaths,
  setFindingState,
  setRunPhase,
  summarizeRun,
  triageFinding,
} from "./ledger.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..", "..", "..");

const HELP = `Rokhsati engineering ledger CLI (zero dependencies)

All commands print JSON. Use --run <id|latest> (default: latest) for run-scoped commands.

RUN
  run create [--title "..."] [--focus "..."] [--mode full|audit|security-audit] [--id ...]
  run list
  run show [--run id]
  run set-phase <phase> [--notes "..."] [--actor ...] [--run id]
  run note --message "..." [--type note|handoff|blocker] [--actor ...] [--session ses_...] [--run id]
  run verification add --kind <${"test|typecheck|lint|format|messages|build|deploy|security|other"}> \\
      --name "npm run build" --status pass|fail|not_run|not_applicable --output "actual result" [--command ...] [--notes ...] [--actor ...] [--run id]
  run final-review <architect|production> --from <review.json> [--run id]
  run risk add --title "..." --description "..." [--severity Critical|High|Medium|Low] [--mitigation ...] [--owner ...] [--actor ...] [--run id]
  run gate [--run id]
  run report [--run id]

FINDING
  finding add --from <audit-or-finding.json> [--origin <agent-id>] [--run id]
  finding triage <F-001> --priority P0|P1|P2|P3 [--assignee <dev-agent>] [--severity ...] [--notes ...] [--run id]
  finding assign <F-001> --assignee <dev-agent> [--notes ...] [--run id]
  finding fix <F-001> --from <fix.json> [--actor <dev-agent>] [--run id]
  finding tests <F-001> --from <qa.json> [--run id]
  finding review <F-001> <architect|production|security> --from <review.json> [--run id]
  finding state <F-001> <blocked|deferred|false_positive|duplicate> --reason "..." [--approved-by user] [--actor ...] [--run id]
  finding reopen <F-001> [--notes "..."] [--run id]
  finding show <F-001> [--run id]
  finding list [--status <status>] [--run id]

Phases: created, recon, audit, triage, implementation, verification, review, reporting, complete, audit_complete, blocked
Gate order per finding: open -> triaged -> assigned -> fix_claimed -> qa_verified -> architect_approved -> production_approved -> resolved
Only the security retest command can mark a finding resolved; any new fix resets all downstream approvals and final reviews.

Environment:
  ENGINEERING_ROOT   Override repository root (used by tests)
`;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      let key;
      let value;
      if (eq !== -1) {
        key = arg.slice(2, eq);
        value = arg.slice(eq + 1);
      } else {
        key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          value = next;
          i += 1;
        } else {
          value = true;
        }
      }
      flags[key] = value;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function strFlag(flags, key, { required = false } = {}) {
  const value = flags[key];
  if (value === undefined || value === true || value === "") {
    if (required) throw new LedgerError(`Missing required flag --${key}`);
    return undefined;
  }
  return String(value);
}

function readJsonInput(flags) {
  const file = strFlag(flags, "from", { required: true });
  let text;
  try {
    text = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(path.resolve(process.cwd(), file), "utf8");
  } catch (error) {
    throw new LedgerError(`Cannot read --from input "${file}": ${error.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new LedgerError(`--from input "${file}" is not valid JSON: ${error.message}`);
  }
}

function runIdOf(root, flags) {
  return resolveRunId(root, strFlag(flags, "run") || "latest");
}

function main() {
  const root = process.env.ENGINEERING_ROOT ? path.resolve(process.env.ENGINEERING_ROOT) : DEFAULT_ROOT;
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || positionals.length === 0) {
    process.stdout.write(HELP);
    return;
  }
  const [group, action, ...rest] = positionals;
  let output;

  if (group === "run") {
    if (action === "create") {
      const { run, runDir, runFile } = createRun(root, {
        title: strFlag(flags, "title"),
        focus: strFlag(flags, "focus") || "",
        mode: strFlag(flags, "mode") || "full",
        id: strFlag(flags, "id"),
      });
      output = { runId: run.id, runDir, runFile, phase: run.phase, mode: run.mode, title: run.title };
    } else if (action === "list") {
      output = { runs: listRuns(root) };
    } else if (action === "show") {
      const runId = runIdOf(root, flags);
      const { run, runDir, runFile } = loadRun(root, runId);
      output = { runDir, runFile, summary: summarizeRun(run), run };
    } else if (action === "set-phase") {
      const phase = rest[0];
      if (!phase) throw new LedgerError("Usage: run set-phase <phase> [--notes ...]");
      const { run } = setRunPhase(root, runIdOf(root, flags), phase, {
        notes: strFlag(flags, "notes") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, phase: run.phase, log: run.events.at(-1) };
    } else if (action === "note") {
      const { run } = addRunNote(root, runIdOf(root, flags), {
        actor: strFlag(flags, "actor") || "orchestrator",
        type: strFlag(flags, "type") || "note",
        message: strFlag(flags, "message", { required: true }),
        session: strFlag(flags, "session"),
      });
      output = { runId: run.id, event: run.events.at(-1) };
    } else if (action === "verification" && rest[0] === "add") {
      const { run } = addVerification(root, runIdOf(root, flags), {
        kind: strFlag(flags, "kind", { required: true }),
        name: strFlag(flags, "name"),
        command: strFlag(flags, "command"),
        status: strFlag(flags, "status", { required: true }),
        output: strFlag(flags, "output") || "",
        notes: strFlag(flags, "notes") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, verification: run.verification.at(-1) };
    } else if (action === "final-review") {
      const role = rest[0];
      if (!role) throw new LedgerError("Usage: run final-review <architect|production> --from <file>");
      const { review, run } = recordFinalReview(root, runIdOf(root, flags), role, readJsonInput(flags));
      output = { runId: run.id, finalReview: review };
    } else if (action === "risk" && rest[0] === "add") {
      const { risk, run } = addRisk(root, runIdOf(root, flags), {
        title: strFlag(flags, "title", { required: true }),
        description: strFlag(flags, "description", { required: true }),
        severity: strFlag(flags, "severity") || "Medium",
        mitigation: strFlag(flags, "mitigation") || "",
        owner: strFlag(flags, "owner") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, risk };
    } else if (action === "gate") {
      output = evaluateGate(root, runIdOf(root, flags));
      if (!output.ready) process.exitCode = 2;
    } else if (action === "report") {
      output = generateReport(root, runIdOf(root, flags));
    } else {
      throw new LedgerError(`Unknown run command: ${[action, ...rest].filter(Boolean).join(" ")}\n\n${HELP}`);
    }
  } else if (group === "finding") {
    if (action === "add") {
      const payload = readJsonInput(flags);
      const { added, run } = addFindings(root, runIdOf(root, flags), payload, {
        origin: strFlag(flags, "origin"),
      });
      output = { runId: run.id, added: added.map((finding) => ({ id: finding.id, title: finding.title, category: finding.category, priority_suggested: finding.priority_suggested, severity: finding.severity })) };
    } else if (action === "triage") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding triage <F-001> --priority P1 [--assignee ...]");
      const { finding, run } = triageFinding(root, runIdOf(root, flags), findingId, {
        priority: strFlag(flags, "priority"),
        assignee: strFlag(flags, "assignee"),
        severity: strFlag(flags, "severity"),
        notes: strFlag(flags, "notes") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, finding: { id: finding.id, priority: finding.priority, severity: finding.severity, assignee: finding.assignee, status: finding.status } };
    } else if (action === "assign") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding assign <F-001> --assignee backend-engineer");
      const { finding, run } = assignFinding(root, runIdOf(root, flags), findingId, {
        assignee: strFlag(flags, "assignee", { required: true }),
        notes: strFlag(flags, "notes") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, finding: { id: finding.id, priority: finding.priority, assignee: finding.assignee, status: finding.status } };
    } else if (action === "fix") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding fix <F-001> --from <fix.json>");
      const evidence = readJsonInput(flags);
      const { finding, run } = recordFix(root, runIdOf(root, flags), findingId, evidence, {
        actor: strFlag(flags, "actor"),
      });
      output = { runId: run.id, finding: { id: finding.id, status: finding.status, round: finding.round, assignee: finding.assignee, fix: finding.fix } };
    } else if (action === "tests") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding tests <F-001> --from <qa.json>");
      const { finding, run } = recordTests(root, runIdOf(root, flags), findingId, readJsonInput(flags));
      output = { runId: run.id, finding: { id: finding.id, status: finding.status, round: finding.round, tests: finding.tests, stateReason: finding.stateReason } };
    } else if (action === "review") {
      const findingId = rest[0];
      const role = rest[1];
      if (!findingId || !role) throw new LedgerError("Usage: finding review <F-001> <architect|production|security> --from <review.json>");
      const { finding, run } = recordReview(root, runIdOf(root, flags), findingId, role, readJsonInput(flags));
      output = { runId: run.id, finding: { id: finding.id, status: finding.status, round: finding.round, review: finding.reviews[role], resolution: finding.resolution, stateReason: finding.stateReason } };
    } else if (action === "state") {
      const findingId = rest[0];
      const state = rest[1];
      if (!findingId || !state) throw new LedgerError("Usage: finding state <F-001> <blocked|deferred|false_positive|duplicate> --reason ...");
      const { finding, run } = setFindingState(root, runIdOf(root, flags), findingId, state, {
        reason: strFlag(flags, "reason", { required: true }),
        approvedBy: strFlag(flags, "approved-by"),
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, finding: { id: finding.id, status: finding.status, stateReason: finding.stateReason } };
    } else if (action === "reopen") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding reopen <F-001> [--notes ...]");
      const { finding, run } = reopenFinding(root, runIdOf(root, flags), findingId, {
        notes: strFlag(flags, "notes") || "",
        actor: strFlag(flags, "actor") || "orchestrator",
      });
      output = { runId: run.id, finding: { id: finding.id, status: finding.status } };
    } else if (action === "show") {
      const findingId = rest[0];
      if (!findingId) throw new LedgerError("Usage: finding show <F-001>");
      const { run } = loadRun(root, runIdOf(root, flags));
      const found = run.findings.find((item) => item.id === findingId);
      if (!found) throw new LedgerError(`Finding "${findingId}" not found in run "${run.id}"`);
      output = { runId: run.id, finding: found };
    } else if (action === "list") {
      const { run } = loadRun(root, runIdOf(root, flags));
      const status = strFlag(flags, "status");
      const findings = status ? run.findings.filter((item) => item.status === status) : run.findings;
      output = { runId: run.id, findings };
    } else {
      throw new LedgerError(`Unknown finding command: ${[action, ...rest].filter(Boolean).join(" ")}\n\n${HELP}`);
    }
  } else {
    throw new LedgerError(`Unknown command "${group}"\n\n${HELP}`);
  }

  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}

try {
  main();
} catch (error) {
  if (error instanceof LedgerError) {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  } else {
    process.stderr.write(`Unexpected error: ${error?.stack || error}\n`);
    process.exitCode = 1;
  }
}
