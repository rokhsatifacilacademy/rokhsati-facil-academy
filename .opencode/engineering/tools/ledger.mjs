import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const AGENT_IDS = [
  "backend-engineer",
  "frontend-engineer",
  "database-engineer",
  "devops-engineer",
  "qa-testing-engineer",
  "senior-software-architect",
  "senior-production-engineer",
  "security-engineer",
];

export const DEV_AGENTS = [
  "backend-engineer",
  "frontend-engineer",
  "database-engineer",
  "devops-engineer",
  "qa-testing-engineer",
];

export const REVIEW_AGENTS = {
  architect: "senior-software-architect",
  production: "senior-production-engineer",
  security: "security-engineer",
};

export const CATEGORIES = [
  "security",
  "backend",
  "frontend",
  "database",
  "devops",
  "testing",
  "performance",
  "architecture",
  "reliability",
  "documentation",
  "other",
];

export const PRIORITIES = ["P0", "P1", "P2", "P3"];
export const SEVERITIES = ["Critical", "High", "Medium", "Low"];
export const PHASES = [
  "created",
  "recon",
  "audit",
  "triage",
  "implementation",
  "verification",
  "review",
  "reporting",
  "complete",
  "audit_complete",
  "blocked",
];
export const MODES = ["full", "audit", "security-audit"];
export const VERIFICATION_KINDS = [
  "test",
  "typecheck",
  "lint",
  "format",
  "messages",
  "build",
  "deploy",
  "security",
  "other",
];
export const VERIFICATION_STATUSES = ["pass", "fail", "not_run", "not_applicable"];
export const MANUAL_STATES = ["blocked", "deferred", "false_positive", "duplicate"];
export const NON_ACTIONABLE = ["resolved", "deferred", "false_positive", "duplicate"];
export const RISK_SEVERITIES = ["Critical", "High", "Medium", "Low"];

const SEVERITY_TO_PRIORITY = {
  Critical: "P0",
  High: "P1",
  Medium: "P2",
  Low: "P3",
};

export class LedgerError extends Error {
  constructor(message) {
    super(message);
    this.name = "LedgerError";
  }
}

function fail(message) {
  throw new LedgerError(message);
}

function now() {
  return new Date().toISOString();
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireObject(value, label) {
  if (!isObject(value)) fail(`${label} must be a JSON object`);
  return value;
}

function requireString(value, field, opts = {}) {
  const { required = true, allowEmpty = false } = opts;
  if (value === undefined || value === null || value === "") {
    if (required) fail(`"${field}" is required and must be a non-empty string`);
    return "";
  }
  if (typeof value !== "string") fail(`"${field}" must be a string`);
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) {
    if (required) fail(`"${field}" is required and must be a non-empty string`);
    return "";
  }
  return trimmed;
}

function optionalString(value, field) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail(`"${field}" must be a string when provided`);
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function requireEnum(value, field, allowed) {
  const s = requireString(value, field);
  if (!allowed.includes(s)) {
    fail(`"${field}" must be one of: ${allowed.join(", ")} (received "${s}")`);
  }
  return s;
}

function optionalEnum(value, field, allowed) {
  if (value === undefined || value === null || value === "") return null;
  return requireEnum(value, field, allowed);
}

function stringArray(value, field, { required = false, nonEmptyItems = true } = {}) {
  if (value === undefined || value === null) {
    if (required) fail(`"${field}" is required and must be an array of strings`);
    return [];
  }
  if (!Array.isArray(value)) fail(`"${field}" must be an array of strings`);
  const out = [];
  for (const item of value) {
    if (typeof item !== "string") fail(`"${field}" must contain only strings`);
    const trimmed = item.trim();
    if (!trimmed) {
      if (nonEmptyItems) fail(`"${field}" must not contain empty strings`);
      continue;
    }
    out.push(trimmed);
  }
  if (required && out.length === 0) fail(`"${field}" must contain at least one entry`);
  return [...new Set(out)];
}

function normalizeLocation(value, { required = false, requireLine = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) fail('"location" is required (with "file" and "line")');
    return null;
  }
  let file;
  let line;
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) {
      if (required) fail('"location" is required (with "file" and "line")');
      return null;
    }
    const match = raw.match(/^(.+?):(\d+(?:\s*-\s*\d+)?|[A-Za-z][\w .-]*)$/);
    if (match) {
      file = match[1].trim();
      line = match[2].trim();
    } else {
      file = raw;
      line = undefined;
    }
  } else if (isObject(value)) {
    file = typeof value.file === "string" ? value.file.trim() : "";
    line = value.line;
  } else {
    fail('"location" must be an object {file, line} or a string "path:line"');
  }
  if (!file) {
    if (required) fail('"location.file" is required');
    return null;
  }
  if (line === undefined || line === null || line === "") {
    if (requireLine) fail('"location.line" is required for security findings');
  } else if (typeof line === "number") {
    if (!Number.isInteger(line) || line < 0) fail('"location.line" must be a positive integer or string');
    line = String(line);
  } else if (typeof line === "string") {
    line = line.trim();
    if (!line && requireLine) fail('"location.line" is required for security findings');
  } else {
    fail('"location.line" must be a number or string');
  }
  const out = { file };
  if (line) out.line = line;
  if (requireLine && !out.line) fail('"location.line" is required for security findings');
  return out;
}

function normalizeCommandRuns(value, field, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) fail(`"${field}" is required and must contain at least one executed command`);
    return [];
  }
  if (!Array.isArray(value)) fail(`"${field}" must be an array`);
  const out = [];
  for (const [index, entry] of value.entries()) {
    if (typeof entry === "string") {
      out.push({ command: requireString(entry, `${field}[${index}]`), status: "pass", output: "" });
      continue;
    }
    if (!isObject(entry)) fail(`"${field}[${index}]" must be an object {command, status, output}`);
    const command = requireString(entry.command, `${field}[${index}].command`);
    const rawStatus = entry.status ?? "pass";
    if (!["pass", "fail", "not_run", "not_applicable"].includes(rawStatus)) {
      fail(`"${field}[${index}].status" must be pass, fail, not_run, or not_applicable`);
    }
    const output = optionalString(entry.output, `${field}[${index}].output`) ?? "";
    const exitCode = entry.exit_code ?? entry.exitCode;
    if (exitCode !== undefined && exitCode !== null && !Number.isInteger(exitCode)) {
      fail(`"${field}[${index}].exit_code" must be an integer`);
    }
    out.push({
      command,
      status: rawStatus,
      output,
      ...(exitCode !== undefined && exitCode !== null ? { exit_code: exitCode } : {}),
    });
  }
  if (required && out.length === 0) {
    fail(`"${field}" must contain at least one executed command with its actual result`);
  }
  return out;
}

export function engineeringDir(root) {
  return path.join(root, ".opencode", "engineering");
}

export function runsDir(root) {
  return path.join(engineeringDir(root), "runs");
}

function latestPointer(root) {
  return path.join(runsDir(root), "LATEST");
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

export function resolveRunId(root, runId = "latest") {
  if (!runId || runId === "latest") {
    const pointer = latestPointer(root);
    if (!fs.existsSync(pointer)) fail("No engineering run exists yet. Create one with: run create");
    const id = fs.readFileSync(pointer, "utf8").trim();
    if (!id) fail("LATEST run pointer is empty");
    return id;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,80}$/.test(runId)) fail(`Invalid run id: ${runId}`);
  return runId;
}

export function runPaths(root, runId) {
  const id = resolveRunId(root, runId);
  const dir = path.join(runsDir(root), id);
  if (!fs.existsSync(path.join(dir, "run.json"))) fail(`Run "${id}" was not found`);
  return { id, dir, file: path.join(dir, "run.json") };
}

export function loadRun(root, runId = "latest") {
  const paths = runPaths(root, runId);
  let run;
  try {
    run = JSON.parse(fs.readFileSync(paths.file, "utf8"));
  } catch (error) {
    fail(`Run "${paths.id}" has an unreadable run.json: ${error.message}`);
  }
  return { run, runDir: paths.dir, runFile: paths.file };
}

function saveRun(paths, run) {
  run.updatedAt = now();
  atomicWriteJson(paths.file, run);
}

function touch(run) {
  run.updatedAt = now();
}

function pushHistory(finding, { actor, action, from, to, notes = "", at = now() }) {
  finding.history.push({ at, actor, action, from, to, notes });
  finding.updatedAt = at;
}

function normalizeEpoch(run) {
  if (!Number.isInteger(run.epoch)) run.epoch = 0;
  if (!run.finalReviews) run.finalReviews = { architect: null, production: null };
  if (!Array.isArray(run.verification)) run.verification = [];
  if (!Array.isArray(run.risks)) run.risks = [];
  if (!Array.isArray(run.events)) run.events = [];
  return run;
}

export function createRun(root, { title, focus = "", mode = "full", id } = {}) {
  const runTitle = requireString(title, "title", { required: false }) || "Autonomous engineering run";
  const runMode = mode ? requireEnum(mode, "mode", MODES) : "full";
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const suffix = crypto.randomBytes(2).toString("hex");
  const runId = id ? resolveRunId(root, id) : `run-${stamp}-${suffix}`;
  const dir = path.join(runsDir(root), runId);
  if (fs.existsSync(dir)) fail(`Run "${runId}" already exists`);
  const file = path.join(dir, "run.json");
  const created = now();
  const run = {
    schemaVersion: 1,
    id: runId,
    title: runTitle,
    focus: optionalString(focus, "focus") ?? "",
    mode: runMode,
    phase: "created",
    createdAt: created,
    updatedAt: created,
    epoch: 0,
    nextFindingNumber: 1,
    findings: [],
    events: [],
    verification: [],
    risks: [],
    finalReviews: { architect: null, production: null },
  };
  fs.mkdirSync(path.join(dir, "audit"), { recursive: true });
  fs.mkdirSync(path.join(dir, "handoffs"), { recursive: true });
  atomicWriteJson(file, run);
  fs.writeFileSync(latestPointer(root), runId + "\n", "utf8");
  return { run, runDir: dir, runFile: file };
}

export function listRuns(root) {
  const dir = runsDir(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, "run.json")))
    .map((entry) => {
      const run = JSON.parse(fs.readFileSync(path.join(dir, entry.name, "run.json"), "utf8"));
      return {
        id: run.id,
        title: run.title,
        mode: run.mode,
        phase: run.phase,
        findings: run.findings.length,
        resolved: run.findings.filter((item) => item.status === "resolved").length,
        updatedAt: run.updatedAt,
      };
    })
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export function summarizeRun(run) {
  const counts = {};
  for (const finding of run.findings) counts[finding.status] = (counts[finding.status] || 0) + 1;
  return {
    id: run.id,
    title: run.title,
    mode: run.mode,
    phase: run.phase,
    focus: run.focus,
    epoch: run.epoch,
    total: run.findings.length,
    statusCounts: counts,
    priorityCounts: Object.fromEntries(
      PRIORITIES.map((p) => [p, run.findings.filter((f) => f.priority === p).length]),
    ),
    securityBySeverity: Object.fromEntries(
      SEVERITIES.map((s) => [
        s,
        run.findings.filter((f) => f.category === "security" && f.severity === s).length,
      ]),
    ),
    verificationCount: run.verification.length,
    riskCount: run.risks.length,
    updatedAt: run.updatedAt,
  };
}

function normalizeFindingInput(input, origin, id) {
  requireObject(input, "finding");
  const category = requireEnum(input.category, "category", CATEGORIES);
  const isSecurity = category === "security";
  const title = requireString(input.title, "title");
  const description = requireString(input.description, "description");
  const recommendation = requireString(input.recommendation ?? input.remediation, "recommendation");
  const severity = optionalEnum(input.severity, "severity", SEVERITIES);
  if (isSecurity && !severity) fail('"severity" is required for security findings (Critical, High, Medium, Low)');
  const prioritySuggested =
    optionalEnum(input.priority_suggested ?? input.prioritySuggested, "priority_suggested", PRIORITIES) ??
    (isSecurity ? SEVERITY_TO_PRIORITY[severity] : null);

  let affectedFiles = stringArray(input.affected_files ?? input.affectedFiles, "affected_files");
  const location = normalizeLocation(input.location, { required: isSecurity, requireLine: isSecurity });
  if (location && !affectedFiles.includes(location.file)) affectedFiles = [location.file, ...affectedFiles];
  if (isSecurity && affectedFiles.length === 0) {
    fail('"affected_files" must contain at least one file for security findings');
  }

  const attackScenario = optionalString(input.attack_scenario ?? input.attackScenario, "attack_scenario");
  const evidenceRaw = input.evidence;
  let evidence = null;
  if (Array.isArray(evidenceRaw)) evidence = evidenceRaw.map((entry) => String(entry).trim()).filter(Boolean).join("\n");
  else if (isObject(evidenceRaw)) evidence = JSON.stringify(evidenceRaw);
  else evidence = optionalString(evidenceRaw, "evidence");
  if (isSecurity && !attackScenario) fail('"attack_scenario" is required for security findings');
  if (isSecurity && !evidence) fail('"evidence" is required for security findings (reproduction, PoC, or exact code evidence)');

  const assigneeSuggested = optionalEnum(input.assignee_suggested ?? input.assigneeSuggested, "assignee_suggested", DEV_AGENTS);
  const securityRelevant =
    typeof input.security_relevant === "boolean"
      ? input.security_relevant
      : typeof input.securityRelevant === "boolean"
        ? input.securityRelevant
        : isSecurity;

  const timestamp = now();
  return {
    id,
    title,
    category,
    description,
    recommendation,
    affected_files: affectedFiles,
    location,
    severity,
    priority: null,
    priority_suggested: prioritySuggested,
    security_relevant: securityRelevant,
    attack_scenario: attackScenario,
    evidence,
    cwe: optionalString(input.cwe, "cwe"),
    cvss: optionalString(input.cvss, "cvss"),
    origin,
    assignee: null,
    assignee_suggested: assigneeSuggested,
    status: "open",
    round: 0,
    fix: null,
    tests: null,
    reviews: { architect: null, production: null, security: null },
    rounds: [],
    resolution: null,
    stateReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    history: [
      { at: timestamp, actor: origin, action: "created", from: null, to: "open", notes: "" },
    ],
  };
}

export function addFindings(root, runId, payload, { origin } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  let items;
  if (Array.isArray(payload)) items = payload;
  else if (isObject(payload) && Array.isArray(payload.findings)) items = payload.findings;
  else if (isObject(payload)) items = [payload];
  else fail("Findings payload must be a finding object, an array, or {findings: [...]}");
  if (items.length === 0) fail("Findings payload contains no findings");

  const added = [];
  for (const item of items) {
    const itemOrigin = (isObject(item) && (item.origin || item.source)) || origin;
    const resolvedOrigin = requireEnum(itemOrigin, "origin", AGENT_IDS);
    const id = `F-${String(run.nextFindingNumber).padStart(3, "0")}`;
    run.nextFindingNumber += 1;
    const finding = normalizeFindingInput(item, resolvedOrigin, id);
    run.findings.push(finding);
    added.push(finding);
  }
  const hadFinalReviews = run.finalReviews.architect || run.finalReviews.production;
  if (hadFinalReviews) {
    run.finalReviews = { architect: null, production: null };
    run.epoch += 1;
  }
  pushRunEvent(run, {
    actor: origin && AGENT_IDS.includes(origin) ? origin : "orchestrator",
    type: "findings_added",
    message: `Recorded ${added.length} finding(s): ${added.map((f) => f.id).join(", ")}`,
  });
  touch(run);
  saveRun(paths, run);
  return { added, run };
}

export function pushRunEvent(run, { actor = "orchestrator", type = "note", message, session, data } = {}) {
  if (!message || !String(message).trim()) fail('Event "message" is required');
  const event = {
    at: now(),
    actor: String(actor || "orchestrator"),
    type: String(type || "note"),
    message: String(message).trim(),
  };
  if (session) event.session = String(session);
  if (data !== undefined) event.data = data;
  run.events.push(event);
  return event;
}

export function addRunNote(root, runId, { actor = "orchestrator", type = "note", message, session, data } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const event = pushRunEvent(run, { actor, type, message, session, data });
  touch(run);
  saveRun(paths, run);
  return { event, run };
}

export function setRunPhase(root, runId, phase, { notes = "", actor = "orchestrator" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const nextPhase = requireEnum(phase, "phase", PHASES);
  const previous = run.phase;
  run.phase = nextPhase;
  pushRunEvent(run, {
    actor,
    type: "phase",
    message: `Phase: ${previous} -> ${nextPhase}${notes ? ` — ${notes}` : ""}`,
    data: { from: previous, to: nextPhase },
  });
  touch(run);
  saveRun(paths, run);
  return { run };
}

function findFinding(run, findingId) {
  const id = requireString(findingId, "finding id");
  const finding = run.findings.find((item) => item.id === id);
  if (!finding) fail(`Finding "${id}" not found in run "${run.id}"`);
  return finding;
}

export function triageFinding(root, runId, findingId, { priority, assignee, severity, notes = "", actor = "orchestrator" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  if (!["open", "triaged"].includes(finding.status)) {
    fail(`Cannot triage finding ${finding.id} from status "${finding.status}"`);
  }
  let nextSeverity = finding.severity;
  if (severity !== undefined && severity !== null && severity !== "") {
    nextSeverity = requireEnum(severity, "severity", SEVERITIES);
  }
  let nextPriority = priority;
  if (nextPriority === undefined || nextPriority === null || nextPriority === "") {
    if (nextSeverity) nextPriority = SEVERITY_TO_PRIORITY[nextSeverity];
    else fail('"priority" is required (P0, P1, P2, or P3) during triage');
  }
  nextPriority = requireEnum(nextPriority, "priority", PRIORITIES);
  let nextAssignee = finding.assignee;
  if (assignee !== undefined && assignee !== null && assignee !== "") {
    nextAssignee = requireEnum(assignee, "assignee", DEV_AGENTS);
  }
  const from = finding.status;
  finding.severity = nextSeverity;
  finding.priority = nextPriority;
  finding.assignee = nextAssignee;
  finding.status = "triaged";
  pushHistory(finding, {
    actor,
    action: "triaged",
    from,
    to: "triaged",
    notes: `priority=${nextPriority}${nextAssignee ? ` assignee=${nextAssignee}` : ""}${notes ? ` — ${notes}` : ""}`,
  });
  pushRunEvent(run, { actor, type: "triage", message: `${finding.id} triaged: ${nextPriority}${nextAssignee ? ` -> ${nextAssignee}` : ""}` });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function assignFinding(root, runId, findingId, { assignee, notes = "", actor = "orchestrator" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  const nextAssignee = requireEnum(assignee, "assignee", DEV_AGENTS);
  const allowedFrom = ["triaged", "assigned", "changes_requested", "blocked", "open"];
  if (!allowedFrom.includes(finding.status)) {
    fail(`Cannot assign finding ${finding.id} from status "${finding.status}"`);
  }
  if (finding.status === "open" && !finding.priority) {
    fail(`Finding ${finding.id} must be triaged before assignment`);
  }
  const from = finding.status;
  finding.assignee = nextAssignee;
  finding.status = "assigned";
  finding.stateReason = null;
  pushHistory(finding, {
    actor,
    action: "assigned",
    from,
    to: "assigned",
    notes: `assignee=${nextAssignee}${notes ? ` — ${notes}` : ""}`,
  });
  pushRunEvent(run, { actor, type: "assignment", message: `${finding.id} assigned to ${nextAssignee} (was ${from})` });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function recordFix(root, runId, findingId, evidence, { actor } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  if (!["assigned", "changes_requested", "fix_claimed"].includes(finding.status)) {
    fail(
      `Cannot record a fix for ${finding.id} from status "${finding.status}". Expected "assigned", "changes_requested", or "fix_claimed".`,
    );
  }
  requireObject(evidence, "fix evidence");
  const summary = requireString(evidence.summary ?? evidence.root_cause, "summary");
  const filesChanged = stringArray(evidence.files_changed ?? evidence.filesChanged, "files_changed", { required: true });
  const rootCause = optionalString(evidence.root_cause, "root_cause");
  const changes = stringArray(evidence.changes, "changes");
  const breakingRaw = evidence.breaking_changes ?? evidence.breakingChanges;
  let breakingChanges = "none";
  if (Array.isArray(breakingRaw)) breakingChanges = breakingRaw.map(String).join("; ") || "none";
  else if (typeof breakingRaw === "string" && breakingRaw.trim()) breakingChanges = breakingRaw.trim();
  else if (isObject(breakingRaw)) breakingChanges = JSON.stringify(breakingRaw);
  const migrationRequired = Boolean(evidence.migration_required ?? evidence.migrationRequired ?? false);
  const migrationNotes = optionalString(evidence.migration_notes ?? evidence.migrationNotes, "migration_notes");
  if (migrationRequired && !migrationNotes) fail('"migration_notes" is required when migration_required is true');
  const commandsRun = normalizeCommandRuns(evidence.commands_run ?? evidence.commandsRun, "commands_run");
  const remainingRisks = stringArray(evidence.remaining_risks ?? evidence.remainingRisks, "remaining_risks");
  const recordedBy = actor || evidence.recorded_by || evidence.recordedBy || finding.assignee;
  if (!DEV_AGENTS.includes(recordedBy)) fail(`recorded_by must be a development agent id (received "${recordedBy}")`);
  if (finding.assignee && recordedBy !== finding.assignee) {
    fail(`Fix for ${finding.id} must be recorded by its assignee (${finding.assignee}); received "${recordedBy}"`);
  }

  const from = finding.status;
  const timestamp = now();
  if (from !== "fix_claimed") {
    if (finding.fix) {
      finding.rounds.push({
        round: finding.round,
        fix: finding.fix,
        tests: finding.tests,
        reviews: finding.reviews,
        archivedAt: timestamp,
      });
    }
    finding.round += 1;
    finding.tests = null;
    finding.reviews = { architect: null, production: null, security: null };
    finding.resolution = null;
  }
  finding.fix = {
    round: finding.round,
    summary,
    root_cause: rootCause,
    changes,
    files_changed: filesChanged,
    breaking_changes: breakingChanges,
    migration_required: migrationRequired,
    migration_notes: migrationNotes,
    commands_run: commandsRun,
    remaining_risks: remainingRisks,
    recorded_by: recordedBy,
    at: timestamp,
  };
  finding.status = "fix_claimed";
  finding.stateReason = null;
  delete finding.assignee_suggested;
  pushHistory(finding, {
    actor: recordedBy,
    action: from === "fix_claimed" ? "fix_updated" : "fix_claimed",
    from,
    to: "fix_claimed",
    notes: `round ${finding.round}: ${summary}`,
    at: timestamp,
  });
  const invalidated =
    run.finalReviews.architect || run.finalReviews.production ? " Final senior reviews invalidated." : "";
  run.epoch += 1;
  run.finalReviews = { architect: null, production: null };
  pushRunEvent(run, {
    actor: recordedBy,
    type: "fix",
    message: `${finding.id} fix claimed (round ${finding.round}) by ${recordedBy}: ${summary}.${invalidated}`,
  });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function recordTests(root, runId, findingId, evidence, { actor = "qa-testing-engineer" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  if (finding.status !== "fix_claimed") {
    fail(`Cannot record QA tests for ${finding.id} from status "${finding.status}". Expected "fix_claimed".`);
  }
  if (actor !== "qa-testing-engineer") fail(`QA tests must be recorded by qa-testing-engineer (received "${actor}")`);
  requireObject(evidence, "QA test evidence");
  const rawVerdict = requireString(evidence.verdict, "verdict").toLowerCase();
  const verdict = ["pass", "passed", "approved"].includes(rawVerdict)
    ? "pass"
    : ["fail", "failed", "reject", "rejected"].includes(rawVerdict)
      ? "fail"
      : fail('"verdict" must be "pass" or "fail"');
  const testsAdded = stringArray(evidence.tests_added ?? evidence.testsAdded, "tests_added");
  const modifiedTests = stringArray(evidence.tests_modified ?? evidence.testsModified, "tests_modified");
  const commandsRun = normalizeCommandRuns(evidence.commands_run ?? evidence.commandsRun, "commands_run", { required: true });
  const notes = optionalString(evidence.notes, "notes");
  const reproducesIssue =
    typeof evidence.reproduces_issue === "boolean"
      ? evidence.reproduces_issue
      : typeof evidence.reproducesIssue === "boolean"
        ? evidence.reproducesIssue
        : null;
  const blockingIssues = stringArray(evidence.blocking_issues ?? evidence.blockingIssues, "blocking_issues");
  if (verdict === "pass") {
    if (testsAdded.length + modifiedTests.length === 0) {
      fail('QA pass requires at least one test file in "tests_added" or "tests_modified"');
    }
    const allTests = [...testsAdded, ...modifiedTests];
    const testCommands = commandsRun.filter((entry) => entry.status !== "not_run" && entry.status !== "not_applicable");
    if (testCommands.length === 0) fail("QA pass requires at least one executed command with status pass");
    if (commandsRun.some((entry) => entry.status === "fail")) {
      fail("QA verdict cannot be pass when a recorded command has status fail");
    }
    if (!commandsRun.some((entry) => entry.status === "pass")) {
      fail("QA pass requires at least one executed command with status pass");
    }
    for (const command of commandsRun) {
      if (command.status === "pass" && !command.output) {
        fail('Every passing QA command must include actual "output" evidence');
      }
    }
    if (!allTests.length) fail("QA pass requires recorded test files");
  } else if (blockingIssues.length === 0 && !notes) {
    fail('QA failure requires "blocking_issues" or "notes" explaining what failed');
  }
  const timestamp = now();
  const from = finding.status;
  const record = {
    round: finding.round,
    verdict,
    tests_added: testsAdded,
    tests_modified: modifiedTests,
    commands_run: commandsRun,
    reproduces_issue: reproducesIssue,
    notes,
    blocking_issues: blockingIssues,
    recorded_by: "qa-testing-engineer",
    at: timestamp,
  };
  finding.tests = record;
  if (verdict === "pass") {
    finding.status = "qa_verified";
    finding.stateReason = null;
  } else {
    finding.status = "changes_requested";
    finding.stateReason = {
      stage: "qa",
      reason: blockingIssues.join("; ") || notes || "QA tests failed",
      actor: "qa-testing-engineer",
      at: timestamp,
    };
  }
  pushHistory(finding, {
    actor: "qa-testing-engineer",
    action: verdict === "pass" ? "qa_passed" : "qa_failed",
    from,
    to: finding.status,
    notes: verdict === "pass" ? `tests validated (${testsAdded.length} added, ${modifiedTests.length} modified)` : record.stateReason?.reason || finding.stateReason.reason,
    at: timestamp,
  });
  pushRunEvent(run, {
    actor: "qa-testing-engineer",
    type: "qa",
    message: `${finding.id} QA ${verdict} (round ${finding.round})`,
  });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function recordReview(root, runId, findingId, role, evidence) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  const reviewer = REVIEW_AGENTS[role];
  if (!reviewer) fail('"role" must be architect, production, or security');
  const expected = { architect: "qa_verified", production: "architect_approved", security: "production_approved" }[role];
  if (finding.status !== expected) {
    fail(
      `Cannot record ${role} review for ${finding.id} from status "${finding.status}". Expected "${expected}" (gate order: QA -> Architect -> Production -> Security).`,
    );
  }
  requireObject(evidence, "review evidence");
  const rawVerdict = requireString(evidence.verdict, "verdict").toLowerCase();
  let verdict;
  if (role === "security") {
    if (["pass", "passed", "approve", "approved", "resolved"].includes(rawVerdict)) verdict = "pass";
    else if (["fail", "failed", "reject", "rejected", "changes_requested"].includes(rawVerdict)) verdict = "fail";
    else fail('"verdict" must be "pass" or "fail" for security retest');
  } else {
    if (["approve", "approved", "pass", "passed"].includes(rawVerdict)) verdict = "approved";
    else if (["reject", "rejected", "changes_requested", "fail", "failed"].includes(rawVerdict)) verdict = "changes_requested";
    else fail('"verdict" must be "approved" or "changes_requested"');
  }
  const notes = optionalString(evidence.notes, "notes");
  const blockingIssues = stringArray(evidence.blocking_issues ?? evidence.blockingIssues, "blocking_issues");
  const checks = stringArray(evidence.checks, "checks");
  const commandsRun = normalizeCommandRuns(evidence.commands_run ?? evidence.commandsRun, "commands_run");
  const rejected = verdict === "changes_requested" || verdict === "fail";
  if (rejected && !notes && blockingIssues.length === 0) {
    fail('A rejecting review requires "notes" or "blocking_issues" explaining the rejection');
  }
  if (!rejected && !notes) fail('A review must include "notes" documenting what was independently verified');
  const recordedBy = evidence.recorded_by || evidence.recordedBy;
  if (recordedBy && recordedBy !== reviewer) {
    fail(`${role} review must be recorded by ${reviewer} (received recorded_by="${recordedBy}")`);
  }
  const timestamp = now();
  const from = finding.status;
  const record = {
    round: finding.round,
    verdict,
    notes: notes || blockingIssues.join("; "),
    blocking_issues: blockingIssues,
    checks,
    commands_run: commandsRun,
    recorded_by: reviewer,
    at: timestamp,
  };
  finding.reviews[role] = record;
  if (rejected) {
    finding.status = "changes_requested";
    finding.stateReason = {
      stage: role,
      reason: record.notes || blockingIssues.join("; "),
      actor: reviewer,
      at: timestamp,
    };
  } else if (role === "architect") {
    finding.status = "architect_approved";
  } else if (role === "production") {
    finding.status = "production_approved";
  } else {
    finding.status = "resolved";
    finding.resolution = { resolvedAt: timestamp, resolvedBy: reviewer, round: finding.round };
    finding.stateReason = null;
  }
  pushHistory(finding, {
    actor: reviewer,
    action: `${role}_${rejected ? "rejected" : "approved"}`,
    from,
    to: finding.status,
    notes: record.notes,
    at: timestamp,
  });
  pushRunEvent(run, {
    actor: reviewer,
    type: `${role}_review`,
    message: `${finding.id} ${role} review: ${verdict} (round ${finding.round})`,
  });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function setFindingState(root, runId, findingId, state, { reason, actor = "orchestrator", approvedBy } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  if (!MANUAL_STATES.includes(state)) {
    fail(`Manual state must be one of: ${MANUAL_STATES.join(", ")}. "resolved" can only be reached through the verification gates.`);
  }
  if (finding.status === "resolved") fail(`Finding ${finding.id} is already resolved`);
  const note = requireString(reason, "reason");
  const from = finding.status;
  const timestamp = now();
  finding.status = state;
  finding.stateReason = {
    stage: "manual",
    state,
    reason: note,
    actor,
    approvedBy: optionalString(approvedBy, "approved_by"),
    at: timestamp,
  };
  pushHistory(finding, { actor, action: `marked_${state}`, from, to: state, notes: note, at: timestamp });
  pushRunEvent(run, { actor, type: "finding_state", message: `${finding.id} marked ${state}: ${note}` });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

export function reopenFinding(root, runId, findingId, { notes = "", actor = "orchestrator" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const finding = findFinding(run, findingId);
  if (finding.status === "resolved") fail("Resolved findings cannot be reopened; create a new finding with evidence");
  if (["open", "triaged", "assigned", "fix_claimed", "qa_verified", "architect_approved", "production_approved"].includes(finding.status)) {
    fail(`Finding ${finding.id} is already active (status "${finding.status}")`);
  }
  const from = finding.status;
  finding.stateReason = null;
  finding.status = finding.priority ? "triaged" : "open";
  pushHistory(finding, { actor, action: "reopened", from, to: finding.status, notes });
  pushRunEvent(run, { actor, type: "reopen", message: `${finding.id} reopened (${from} -> ${finding.status})` });
  touch(run);
  saveRun(paths, run);
  return { finding, run };
}

function normalizeVerdict(role, raw) {
  if (role === "architect" || role === "production") {
    const value = requireString(raw, "verdict").toLowerCase();
    if (["approved", "approve", "pass", "passed"].includes(value)) return "approved";
    if (["changes_requested", "rejected", "reject", "fail", "failed"].includes(value)) return "changes_requested";
    fail('"verdict" must be "approved" or "changes_requested"');
  }
  if (role === "security") {
    const value = requireString(raw, "verdict").toLowerCase();
    if (["pass", "passed", "approve", "approved"].includes(value)) return "pass";
    if (["fail", "failed", "reject", "rejected", "changes_requested"].includes(value)) return "fail";
    fail('"verdict" must be "pass" or "fail"');
  }
  fail('role must be "architect" or "production"');
}

export function recordFinalReview(root, runId, role, evidence) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const reviewer = REVIEW_AGENTS[role];
  if (!reviewer) fail('Final review role must be "architect" or "production"');
  if (role === "security") fail("Final review is required from architect and production only; security retests are recorded per finding");
  requireObject(evidence, "final review evidence");
  const verdict = normalizeVerdict(role, evidence.verdict);
  const notes = optionalString(evidence.notes, "notes");
  const blockingIssues = stringArray(evidence.blocking_issues ?? evidence.blockingIssues, "blocking_issues");
  const checks = stringArray(evidence.checks, "checks");
  const commandsRun = normalizeCommandRuns(evidence.commands_run ?? evidence.commandsRun, "commands_run");
  const recordedBy = evidence.recorded_by || evidence.recordedBy;
  if (recordedBy && recordedBy !== reviewer) fail(`${role} final review must be recorded by ${reviewer}`);
  if (verdict === "changes_requested" && !notes && blockingIssues.length === 0) {
    fail('A rejecting final review requires "notes" or "blocking_issues" explaining what must change');
  }
  if (verdict === "approved" && !notes) fail('An approving final review must include "notes" explaining what was independently verified');
  const timestamp = now();
  const record = {
    verdict,
    notes: notes || blockingIssues.join("; "),
    blocking_issues: blockingIssues,
    checks,
    commands_run: commandsRun,
    recorded_by: reviewer,
    epoch: run.epoch,
    at: timestamp,
  };
  run.finalReviews[role] = record;
  pushRunEvent(run, {
    actor: reviewer,
    type: "final_review",
    message: `Final ${role} review: ${verdict} (epoch ${run.epoch})`,
  });
  touch(run);
  saveRun(paths, run);
  return { review: record, run };
}

export function addVerification(root, runId, { kind, name, status, output = "", actor = "orchestrator", notes = "", command } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const nextKind = requireEnum(kind, "kind", VERIFICATION_KINDS);
  const nextName = requireString(name ?? command, "name");
  const nextStatus = requireEnum(status, "status", VERIFICATION_STATUSES);
  const nextOutput = optionalString(output, "output") ?? "";
  if (["pass", "fail"].includes(nextStatus) && !nextOutput) {
    fail('"output" (the actual command result summary) is required when verification status is pass or fail');
  }
  const record = {
    kind: nextKind,
    name: nextName,
    command: optionalString(command, "command") ?? nextName,
    status: nextStatus,
    output: nextOutput,
    notes: optionalString(notes, "notes"),
    recorded_by: requireString(actor, "actor"),
    epoch: run.epoch,
    at: now(),
  };
  run.verification.push(record);
  pushRunEvent(run, {
    actor: record.recorded_by,
    type: "verification",
    message: `${nextKind} verification ${nextStatus}: ${nextName}`,
  });
  touch(run);
  saveRun(paths, run);
  return { verification: record, run };
}

export function addRisk(root, runId, { title, description, severity = "Medium", mitigation = "", owner = "", actor = "orchestrator" } = {}) {
  const paths = runPaths(root, runId);
  const { run } = loadRun(root, runId);
  normalizeEpoch(run);
  const record = {
    id: `R-${String(run.risks.length + 1).padStart(3, "0")}`,
    title: requireString(title, "title"),
    description: requireString(description, "description"),
    severity: requireEnum(severity, "severity", RISK_SEVERITIES),
    mitigation: optionalString(mitigation, "mitigation"),
    owner: optionalString(owner, "owner"),
    recorded_by: requireString(actor, "actor"),
    at: now(),
  };
  run.risks.push(record);
  pushRunEvent(run, { actor: record.recorded_by, type: "risk", message: `Risk ${record.id} added (${record.severity}): ${record.title}` });
  touch(run);
  saveRun(paths, run);
  return { risk: record, run };
}

const ROLE_LABEL = {
  architect: "Senior Software Architect",
  production: "Senior Production Engineer",
  security: "Security Engineer",
};

function resolvedIntegrityProblems(finding) {
  const problems = [];
  if (!finding.fix) problems.push("missing fix evidence");
  if (!finding.tests || finding.tests.verdict !== "pass") problems.push("missing passing QA test evidence");
  else if (finding.tests.round !== finding.round) problems.push("QA evidence belongs to an older round");
  for (const role of ["architect", "production", "security"]) {
    const review = finding.reviews?.[role];
    const expected = role === "security" ? "pass" : "approved";
    if (!review || review.verdict !== expected) problems.push(`missing ${role} approval`);
    else if (review.round !== finding.round) problems.push(`${role} approval belongs to an older round`);
  }
  if (finding.tests && finding.tests.commands_run?.some((entry) => entry.status === "fail")) {
    problems.push("QA commands include a failure");
  }
  return problems;
}

export function evaluateGate(root, runId = "latest") {
  const { run, runDir } = loadRun(root, runId);
  normalizeEpoch(run);
  const blocking = [];
  const warnings = [];
  const counts = {};
  for (const finding of run.findings) counts[finding.status] = (counts[finding.status] || 0) + 1;

  for (const finding of run.findings) {
    if (finding.status === "resolved") {
      const problems = resolvedIntegrityProblems(finding);
      if (problems.length > 0) {
        blocking.push({ id: finding.id, reason: `Finding marked resolved but ${problems.join(", ")}` });
      }
      continue;
    }
    if (["false_positive", "duplicate"].includes(finding.status)) continue;
    if (finding.status === "deferred") {
      const needsApproval = ["P0", "P1"].includes(finding.priority);
      if (needsApproval && !finding.stateReason?.approvedBy) {
        blocking.push({
          id: finding.id,
          reason: `${finding.priority} finding deferred without explicit user/owner approval (--approved-by)`,
        });
      } else {
        warnings.push(`${finding.id} is deferred (${finding.priority || "unprioritized"}): ${finding.stateReason?.reason || "no reason recorded"}`);
      }
      continue;
    }
    const detail = finding.stateReason?.reason ? ` — ${finding.stateReason.reason}` : "";
    blocking.push({
      id: finding.id,
      reason: `Unresolved (${finding.status}, ${finding.priority || "unprioritized"})${detail}`,
    });
  }

  const latestByName = new Map();
  for (const record of run.verification) latestByName.set(`${record.kind}:${record.name}`, record);
  for (const record of latestByName.values()) {
    if (record.status === "fail") {
      blocking.push({
        id: `verification:${record.name}`,
        reason: `Latest ${record.kind} verification "${record.name}" failed`,
      });
    }
    if (record.epoch !== run.epoch && ["test", "typecheck", "lint", "format", "messages", "build", "security"].includes(record.kind)) {
      warnings.push(`Verification "${record.name}" was recorded before the latest code/finding change; rerun it for final confidence`);
    }
  }

  const hasFixes = run.findings.some((finding) => finding.fix || (finding.rounds && finding.rounds.length > 0));
  const needsFinalReviews = run.mode === "full" || hasFixes;
  if (needsFinalReviews) {
    for (const role of ["architect", "production"]) {
      const review = run.finalReviews[role];
      if (!review) {
        blocking.push({ id: `final:${role}`, reason: `Final ${ROLE_LABEL[role]} review is missing` });
      } else if (review.verdict !== "approved") {
        blocking.push({ id: `final:${role}`, reason: `Final ${ROLE_LABEL[role]} review requested changes` });
      } else if (review.epoch !== run.epoch) {
        blocking.push({
          id: `final:${role}`,
          reason: `Final ${ROLE_LABEL[role]} review is stale (code/findings changed after review)`,
        });
      }
    }
  }

  if (run.verification.length === 0 && (hasFixes || run.mode === "full")) {
    warnings.push("No verification commands recorded yet (lint, typecheck, tests, build)");
  } else if (run.mode === "full" || hasFixes) {
    const latestKinds = new Set([...latestByName.values()].map((record) => record.kind));
    for (const required of ["typecheck", "lint", "build"]) {
      if (!latestKinds.has(required)) warnings.push(`No "${required}" verification recorded`);
    }
  }
  if (run.findings.some((finding) => finding.status === "deferred")) {
    warnings.push("Some findings are deferred; report them as unresolved residual risks");
  }
  if (run.risks.length > 0) warnings.push(`${run.risks.length} residual risk(s) recorded; see report`);

  return {
    runId: run.id,
    mode: run.mode,
    phase: run.phase,
    ready: blocking.length === 0,
    blocking,
    warnings,
    counts,
    securityBySeverity: Object.fromEntries(
      SEVERITIES.map((severity) => [
        severity,
        {
          total: run.findings.filter((f) => f.category === "security" && f.severity === severity).length,
          resolved: run.findings.filter((f) => f.category === "security" && f.severity === severity && f.status === "resolved").length,
        },
      ]),
    ),
    needsFinalReviews,
    generatedAt: now(),
  };
}

function cell(value, max = 220) {
  const text = String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text || "—";
}

function statusLabel(status) {
  const labels = {
    open: "Open",
    triaged: "Triaged",
    assigned: "Assigned",
    fix_claimed: "Fix claimed",
    qa_verified: "QA verified",
    architect_approved: "Architect approved",
    production_approved: "Production approved",
    resolved: "Resolved",
    changes_requested: "Changes requested",
    blocked: "Blocked",
    deferred: "Deferred",
    false_positive: "False positive",
    duplicate: "Duplicate",
  };
  return labels[status] || status;
}

export function generateReport(root, runId = "latest", { write = true } = {}) {
  const { run, runDir } = loadRun(root, runId);
  normalizeEpoch(run);
  const gate = evaluateGate(root, run.id);
  const total = run.findings.length;
  const resolved = run.findings.filter((f) => f.status === "resolved");
  const unresolvedAll = run.findings.filter((f) => f.status !== "resolved");
  const actionable = unresolvedAll.filter((f) => !["deferred", "false_positive", "duplicate"].includes(f.status));
  const securityFindings = run.findings.filter((f) => f.category === "security");
  const files = new Set();
  for (const f of run.findings) {
    for (const file of f.fix?.files_changed || []) files.add(file);
    for (const file of [...(f.tests?.tests_added || []), ...(f.tests?.tests_modified || [])]) files.add(file);
  }
  const testsAdded = run.findings.flatMap((f) =>
    (f.tests?.tests_added || []).map((file) => ({ file, id: f.id })),
  );
  const testsModified = run.findings.flatMap((f) =>
    (f.tests?.tests_modified || []).map((file) => ({ file, id: f.id })),
  );
  const lines = [];
  const push = (...items) => lines.push(...items);

  push(`# Engineering Report — ${run.title}`, "");
  push(`- **Run ID:** \`${run.id}\``);
  push(`- **Generated:** ${now()}`);
  push(`- **Mode:** ${run.mode}`);
  push(`- **Phase:** ${run.phase}`);
  push(`- **Focus:** ${run.focus || "full repository"}`);
  push(`- **Release gate:** ${gate.ready ? "READY (no blocking items)" : "NOT READY"}`, "");

  push("## 1. Executive Summary", "");
  push(`- **Total issues discovered:** ${total}`);
  push(`- **Issues fixed (resolved through all gates):** ${resolved.length}`);
  push(`- **Issues still unresolved:** ${unresolvedAll.length} (${actionable.length} actionable/blocking, ${unresolvedAll.length - actionable.length} deferred/false-positive/duplicate)`);
  push(`- **Security vulnerabilities discovered:** ${securityFindings.length}`);
  push(`- **Verification records:** ${run.verification.length}`);
  push(`- **Recorded residual risks:** ${run.risks.length}`);
  push(`- **Files modified (recorded final fixes and tests):** ${files.size}`, "");

  push("## 2. Security Vulnerabilities by Severity", "");
  push("| Severity | Discovered | Resolved | Unresolved |", "| --- | ---: | ---: | ---: |");
  for (const severity of SEVERITIES) {
    const all = securityFindings.filter((f) => f.severity === severity);
    const done = all.filter((f) => f.status === "resolved");
    push(`| ${severity} | ${all.length} | ${done.length} | ${all.length - done.length} |`);
  }
  push("");
  if (securityFindings.length === 0) push("No security findings were recorded.", "");
  else {
    push("| ID | Severity | Priority | Status | Location | Title |", "| --- | --- | --- | --- | --- | --- |");
    for (const f of securityFindings) {
      const loc = f.location ? `${f.location.file}:${f.location.line}` : (f.affected_files?.[0] || "—");
      push(`| ${f.id} | ${f.severity} | ${f.priority || "—"} | ${statusLabel(f.status)} | ${cell(loc, 80)} | ${cell(f.title, 140)} |`);
    }
    push("");
  }

  push("## 3. Priority Breakdown", "");
  push("| Priority | Total | Resolved | Unresolved |", "| --- | ---: | ---: | ---: |");
  for (const priority of PRIORITIES) {
    const all = run.findings.filter((f) => f.priority === priority);
    const done = all.filter((f) => f.status === "resolved");
    push(`| ${priority} | ${all.length} | ${done.length} | ${all.length - done.length} |`);
  }
  const untriaged = run.findings.filter((f) => !f.priority);
  if (untriaged.length) push(`| Untriaged | ${untriaged.length} | 0 | ${untriaged.length} |`);
  push("");

  push("## 4. Findings Overview", "");
  if (total === 0) push("No findings recorded.", "");
  else {
    push("| ID | Priority | Severity | Category | Status | Round | Assignee | Origin | Title |", "| --- | --- | --- | --- | --- | ---: | --- | --- | --- |");
    for (const f of run.findings) {
      push(`| ${f.id} | ${f.priority || "—"} | ${f.severity || "—"} | ${f.category} | ${statusLabel(f.status)} | ${f.round} | ${f.assignee || "—"} | ${f.origin} | ${cell(f.title, 140)} |`);
    }
    push("");
  }

  push("## 5. Issues Fixed", "");
  if (resolved.length === 0) push("No issues were resolved.", "");
  else {
    for (const f of resolved) {
      push(`- **${f.id}** (${f.priority}, ${f.category}): ${f.title} — fixed by ${f.fix.recorded_by}, round ${f.round}`);
    }
    push("");
  }

  push("## 6. Issues Still Unresolved", "");
  if (unresolvedAll.length === 0) push("No unresolved issues.", "");
  else {
    push("| ID | Priority | Status | Assignee | Reason / Blocker |", "| --- | --- | --- | --- | --- |");
    for (const f of unresolvedAll) {
      const reason = f.stateReason?.reason || (f.status === "blocked" ? "blocked" : "awaiting completion of verification gates");
      push(`| ${f.id} | ${f.priority || "—"} | ${statusLabel(f.status)} | ${f.assignee || "—"} | ${cell(reason, 180)} |`);
    }
    push("");
  }

  push("## 7. Files Modified", "");
  if (files.size === 0) push("No files were modified by recorded fixes or tests.", "");
  else {
    for (const file of [...files].sort()) push(`- \`${file}\``);
    push("");
  }

  push("## 8. Tests Added", "");
  if (testsAdded.length === 0 && testsModified.length === 0) push("No test files were added or modified in recorded QA evidence.", "");
  else {
    for (const item of testsAdded) push(`- Added: \`${item.file}\` (for ${item.id})`);
    for (const item of testsModified) push(`- Modified: \`${item.file}\` (for ${item.id})`);
    push("");
  }

  push("## 9. Tests Executed and Results", "");
  const qaCommands = [];
  for (const f of run.findings) {
    for (const entry of f.tests?.commands_run || []) {
      qaCommands.push({ id: f.id, round: f.tests.round, ...entry });
    }
  }
  const testVerifications = run.verification.filter((record) => record.kind === "test");
  if (qaCommands.length === 0 && testVerifications.length === 0) push("No tests were executed and recorded.", "");
  else {
    push("| Source | Round | Command | Status | Output (excerpt) |", "| --- | ---: | --- | --- | --- |");
    for (const entry of qaCommands) {
      push(`| QA ${entry.id} | ${entry.round} | ${cell(entry.command, 100)} | ${entry.status} | ${cell(entry.output, 260)} |`);
    }
    for (const record of testVerifications) {
      push(`| Verification | ${record.epoch} | ${cell(record.command || record.name, 100)} | ${record.status} | ${cell(record.output, 260)} |`);
    }
    push("");
  }

  push("## 10. Build and Deployment Verification", "");
  if (run.verification.length === 0) push("No verification commands were recorded. This is not a completed production verification.", "");
  else {
    push("| Kind | Name / Command | Status | Output (excerpt) | Recorded by |", "| --- | --- | --- | --- | --- |");
    for (const record of run.verification) {
      push(`| ${record.kind} | ${cell(record.name, 100)} | ${record.status} | ${cell(record.output, 280)} | ${record.recorded_by} |`);
    }
    push("");
  }

  push("## 11. Senior Final Reviews", "");
  for (const role of ["architect", "production"]) {
    const review = run.finalReviews[role];
    if (!review) push(`- **${ROLE_LABEL[role]}:** NOT REVIEWED`);
    else {
      push(`- **${ROLE_LABEL[role]}:** ${review.verdict === "approved" ? "APPROVED" : "CHANGES REQUESTED"} (epoch ${review.epoch}, run epoch ${run.epoch}, ${review.at})`);
      push(`  - Notes: ${cell(review.notes, 500)}`);
      if (review.blocking_issues?.length) push(`  - Blocking issues: ${review.blocking_issues.map((item) => cell(item, 160)).join("; ")}`);
    }
  }
  push("");

  push("## 12. Remaining Production Risks", "");
  for (const risk of run.risks) {
    push(`- **${risk.id} [${risk.severity}] ${risk.title}** — ${risk.description}${risk.mitigation ? ` Mitigation: ${risk.mitigation}.` : ""}${risk.owner ? ` Owner: ${risk.owner}.` : ""}`);
  }
  for (const f of unresolvedAll.filter((item) => item.status !== "resolved")) {
    const reason = f.stateReason?.reason || `status ${f.status}`;
    push(`- **${f.id} [${f.priority || "unprioritized"}${f.severity ? `/${f.severity}` : ""}] ${f.title}** — ${statusLabel(f.status)}: ${reason}`);
  }
  if (run.risks.length === 0 && unresolvedAll.length === 0) push("- None recorded.");
  push("");

  push("## 13. Release Gate Verdict", "");
  push(`- **Ready:** ${gate.ready ? "YES" : "NO"}`);
  if (gate.blocking.length) {
    push("- **Blocking items:**");
    for (const item of gate.blocking) push(`  - ${item.id}: ${item.reason}`);
  } else push("- **Blocking items:** none");
  if (gate.warnings.length) {
    push("- **Warnings:**");
    for (const warning of gate.warnings) push(`  - ${warning}`);
  } else push("- **Warnings:** none");
  push("");

  push("## 14. Finding Details", "");
  for (const f of run.findings) {
    push(`### ${f.id} — ${f.title}`, "");
    push(`- **Category:** ${f.category} | **Priority:** ${f.priority || "untriaged"} | **Severity:** ${f.severity || "n/a"} | **Status:** ${statusLabel(f.status)}`);
    push(`- **Origin:** ${f.origin} | **Assignee:** ${f.assignee || "unassigned"} | **Round:** ${f.round}`);
    if (f.location) push(`- **Location:** \`${f.location.file}:${f.location.line}\``);
    else if (f.affected_files?.length) push(`- **Affected files:** ${f.affected_files.map((file) => `\`${file}\``).join(", ")}`);
    push(`- **Description:** ${cell(f.description, 700)}`);
    if (f.category === "security") push(`- **Attack scenario:** ${cell(f.attack_scenario, 600)}`);
    if (f.evidence) push(`- **Evidence:** ${cell(f.evidence, 600)}`);
    push(`- **Recommendation:** ${cell(f.recommendation, 500)}`);
    if (f.fix) {
      push(`- **Fix (${f.fix.recorded_by}, round ${f.fix.round}):** ${cell(f.fix.summary, 500)}`);
      push(`  - Files changed: ${f.fix.files_changed.map((file) => `\`${file}\``).join(", ")}`);
      push(`  - Breaking changes: ${cell(f.fix.breaking_changes, 200)}`);
      push(`  - Migration required: ${f.fix.migration_required ? "YES" : "no"}${f.fix.migration_notes ? ` — ${cell(f.fix.migration_notes, 300)}` : ""}`);
    }
    if (f.tests) push(`- **QA (${f.tests.verdict}, round ${f.tests.round}):** ${cell(f.tests.notes || "no notes", 400)}`);
    for (const role of ["architect", "production", "security"]) {
      const review = f.reviews?.[role];
      if (review) push(`- **${ROLE_LABEL[role]} (${review.verdict}, round ${review.round}):** ${cell(review.notes, 400)}`);
    }
    if (f.stateReason) push(`- **State reason:** ${cell(f.stateReason.reason, 400)}`);
    push("");
  }

  push("## 15. Audit Trail", "");
  push(`Events recorded: ${run.events.length}. Last ${Math.min(25, run.events.length)} event(s):`, "");
  for (const event of run.events.slice(-25)) {
    push(`- ${event.at} — [${event.actor}] (${event.type}) ${cell(event.message, 300)}${event.session ? ` (session \`${event.session}\`)` : ""}`);
  }
  push("");

  const markdown = lines.join("\n");
  const reportPath = path.join(runDir, "report.md");
  if (write) {
    fs.mkdirSync(runDir, { recursive: true });
    const tmp = `${reportPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, markdown, "utf8");
    fs.renameSync(tmp, reportPath);
  }
  return {
    reportPath,
    markdown,
    gate,
    summary: {
      runId: run.id,
      total,
      resolved: resolved.length,
      unresolved: unresolvedAll.length,
      actionableUnresolved: actionable.length,
      securityBySeverity: gate.securityBySeverity,
      ready: gate.ready,
    },
  };
}
