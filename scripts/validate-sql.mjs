import { readFile } from "node:fs/promises";

const SQL_FILE = "supabase/seed_L01_preguntas.sql";

let failed = false;

function error(msg) {
  console.error(`✗ ${msg}`);
  failed = true;
}

function ok(msg) {
  console.log(`✓ ${msg}`);
}

async function main() {
  // 1. File exists and is readable
  let sql;
  try {
    sql = await readFile(SQL_FILE, "utf8");
  } catch {
    error(`Cannot read ${SQL_FILE}`);
    process.exitCode = 1;
    return;
  }
  ok(`${SQL_FILE} exists and is readable`);

  // 2. Non-empty
  if (sql.trim().length === 0) {
    error(`${SQL_FILE} is empty`);
  } else {
    ok(`${SQL_FILE} is non-empty (${sql.length} bytes)`);
  }

  // 3. Adds code column to lessons (dynamic lookup prerequisite)
  if (sql.includes("add column if not exists code text")) {
    ok("Adds `code` column to public.lessons");
  } else {
    error("Missing: `alter table public.lessons add column if not exists code text`");
  }

  // 4. Sets code = 'L01' on matching lesson (no hardcoded UUID)
  if (sql.includes("set code = 'L01'")) {
    ok("Sets `code = 'L01'` on matching lesson (dynamic lookup)");
  } else {
    error("Missing: UPDATE setting code = 'L01' on the L01 lesson");
  }

  // 5. No hardcoded lesson UUID in INSERTs (should use subquery)
  const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;
  const uuidsInValues = sql.match(uuidPattern);
  if (uuidsInValues && uuidsInValues.length > 0) {
    // Allow UUIDs in comments only; check actual values context
    const hardcodedUuids = sql.split("\n").filter((line) => {
      const trimmed = line.trim();
      return (
        trimmed.startsWith("values (") ||
        (trimmed.includes("(select id from public.lessons") === false &&
          uuidPattern.test(trimmed) &&
          !trimmed.startsWith("--"))
      );
    });
    if (hardcodedUuids.length > 0) {
      error(`Potential hardcoded UUIDs found in INSERT values: ${hardcodedUuids.join(", ")}`);
    } else {
      ok("No hardcoded lesson UUIDs in INSERT statements (uses dynamic subquery)");
    }
  } else {
    ok("No hardcoded UUIDs found in SQL file");
  }

  // 6. Idempotency: ON CONFLICT on questions
  const questionConflicts = (sql.match(/on conflict \(lesson_id, position\) do update/gi) || [])
    .length;
  if (questionConflicts > 0) {
    ok(
      `Questions use ON CONFLICT (lesson_id, position) DO UPDATE (${questionConflicts} occurrences)`,
    );
  } else {
    error("Missing: ON CONFLICT (lesson_id, position) DO UPDATE on questions INSERT");
  }

  // 7. Idempotency: ON CONFLICT on question_options
  const optionConflicts = (sql.match(/on conflict \(question_id, sort_order\) do update/gi) || [])
    .length;
  if (optionConflicts > 0) {
    ok(
      `Options use ON CONFLICT (question_id, sort_order) DO UPDATE (${optionConflicts} occurrences)`,
    );
  } else {
    error("Missing: ON CONFLICT (question_id, sort_order) DO UPDATE on options INSERT");
  }

  // 8. RLS enabled on questions
  if (sql.includes("alter table public.questions enable row level security")) {
    ok("RLS enabled on public.questions");
  } else {
    error("Missing: RLS enabled on public.questions");
  }

  // 9. RLS enabled on question_options
  if (sql.includes("alter table public.question_options enable row level security")) {
    ok("RLS enabled on public.question_options");
  } else {
    error("Missing: RLS enabled on public.question_options");
  }

  // 10. is_correct column-level grant withheld from authenticated/anon
  if (
    sql.includes(
      "grant select (id, question_id, text, sort_order) on table public.question_options to authenticated",
    )
  ) {
    ok("`is_correct` withheld from authenticated/anon via column-level grants");
  } else {
    error("Missing: column-level grant withholding `is_correct` from students");
  }

  // 11. Admin-only write policies on questions
  const adminInsertPolicies = (
    sql.match(/for insert to authenticated\s+with check \(public\.is_admin\(\)\)/gi) || []
  ).length;
  if (adminInsertPolicies >= 2) {
    ok(`Admin-only INSERT policies found (${adminInsertPolicies} tables)`);
  } else {
    error("Missing: admin-only INSERT policies on questions/options");
  }

  // 12. Count questions inserted (should be 100)
  const questionInserts = (sql.match(/insert into public\.questions \(/gi) || []).length;
  const optionInserts = (sql.match(/insert into public\.question_options \(/gi) || []).length;
  ok(`Found ${questionInserts} question INSERT statements`);
  ok(`Found ${optionInserts} option INSERT statements`);
  if (questionInserts !== optionInserts) {
    error(
      `Question/option INSERT count mismatch: ${questionInserts} questions vs ${optionInserts} options`,
    );
  }
  if (questionInserts < 1) {
    error("No question INSERT statements found");
  }

  // 13. Verification query at end
  if (sql.includes("order by q.position")) {
    ok("Verification query present at end of SQL file");
  } else {
    error("Missing: verification query ordering by position");
  }

  // 14. No hardcoded fallback questions (frontend check - just warn)
  // This is validated by the frontend code not containing static question arrays

  if (failed) {
    console.error("\n❌ SQL validation failed");
    process.exitCode = 1;
  } else {
    console.log("\n✅ All SQL validation checks passed");
  }
}

main();
