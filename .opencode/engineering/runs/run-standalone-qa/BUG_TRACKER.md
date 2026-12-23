# BUG_TRACKER.md — Rokhsati Fácil Academy

Structured list of all discovered issues. Maintained by QA & Testing Engineering.
Scope note: this run was executed standalone (no orchestrator RUN_ID / run.json exists), so artifacts live under `.opencode/engineering/runs/run-standalone-qa/`.

Status values: `open` | `investigating` | `fixed` | `verified` | `false_positive` | `duplicate` | `deferred`
Severity values: `Critical` | `High` | `Medium` | `Low`

| ID | Severity | Title | Affected Component | Status | Remediation |
|----|----------|-------|--------------------|--------|-------------|
| BUG-001 | Critical | Hardcoded administrator password seeded in migration | `supabase/migrations/20261219000000_supabase_only_app.sql:416,452` | open | Remove `crypt('Admin@Rokhsati2026', ...)` from migration; provision admin via secure out-of-band flow |
| BUG-002 | High | No test runner configured; zero test files in repository | `package.json` (no test script/deps), repo-wide | open | Add test runner (vitest/jest/playwright) + test script + initial test suite |
| BUG-003 | High | ESLint reports 5 real errors | `components/voice/audio-waveform-player.tsx:47`; `hooks/use-voice-message-transcription.ts:59`; `lib/data/admin.ts:770`; `lib/data/learning.ts:253`; `supabase/functions/transcribe-audio/index.ts:1` | open | Fix each lint error per rule |
| BUG-004 | Medium | Simulation `question_count` forced to >=1 even with zero questions | `lib/data/simulations.ts:458` | open | Set `question_count` to `ids.length` (allow 0) or block empty question sets |
| BUG-005 | Medium | Student test questions ordered by `created_at` instead of admin `sort_order` | `lib/data/learning.ts:820` | open | Sort `orderedQuestions` by `sort_order` from `test_questions` links |
| BUG-006 | Medium | Prettier format check fails on 54 files | repo-wide | open | Run prettier on scoped files |
| BUG-007 | Low | `isSameOriginRequest` returns true when Origin header is absent (weakens CSRF defense-in-depth) | `lib/http/api.ts:34-56` | open | Require same-origin match or fail closed per policy |
