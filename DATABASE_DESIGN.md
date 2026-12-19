# Rokhsati Fácil Academy — Database Design

> **Database:** PostgreSQL · **ORM:** Prisma ORM v7 (`prisma-client` generator + `@prisma/adapter-pg`) · **Companion docs:** [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) · [SECURITY_REQUIREMENTS.md](./SECURITY_REQUIREMENTS.md)

---

## 1. Design principles

1. **Normalized, queryable data first.** Vocabulary, question options, attempt questions, options, answers, and notes are relational rows — not JSON blobs. No JSON is used where a relation or typed column belongs.
2. **Server-authoritative exam history.** Attempts snapshot the question text, options, correct-answer position, explanations, media reference, module, and test rules at start time. Editing the question bank later never changes an existing attempt.
3. **Academic content and assessment are decoupled.** A `Question` belongs to a `Module` and optionally to a `Lesson` (knowledge check). A `Test` is a configurable template that selects eligible published questions; it does not own questions.
4. **Explicit pass rule, no ambiguous score.** Full-simulation passing is determined by `maxIncorrectAnswers` (default 3) and stored as `passed`. Percentage is a separate value. Practice attempts leave `passed = NULL`.
5. **Provenance and review are first-class.** Lessons and questions record provenance, source citation, review state, reviewer, and an explicit `isOfficialDgt` flag. Publication requires approval; official-DGT claims require licensed provenance.
6. **Database-enforced invariants where practical.** Unique and partial-unique indexes plus `CHECK` constraints back up service validation. Cross-row rules that PostgreSQL cannot express cleanly (exact one correct option, question belongs to same module as its lesson) are enforced in transactional services and covered by integration tests.
7. **No hard deletion of academic history.** Content is archived/unpublished when referenced; users are suspended rather than deleted; audit logs are append-only.
8. **Prisma 7 conventions.** `prisma.config.ts` supplies the datasource URL; the generated client lives in `lib/generated/prisma`; version alignment is strict.

### 1.1 Prisma 7 configuration

```ts
// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
```

```ts
// lib/db.ts (server-only)
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const createClient = () =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });

const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createClient>;
};

export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

- Pin `prisma`, `@prisma/client`, and `@prisma/adapter-pg` to the same stable 7.x version (`7.10.1` at design time). Do not use `prisma@latest`.
- **No Auth.js adapter tables are needed.** Login uses Auth.js Credentials with JWT sessions; users are read via Prisma in the server-only DAL. Do not install `@auth/prisma-adapter`.
- Check constraints and partial unique indexes are added in custom migration SQL (`prisma migrate dev --create-only`, append SQL, then apply), because Prisma schema syntax cannot express them.

---

## 2. Enumerations

| Enum | Values | Meaning |
| --- | --- | --- |
| `Language` | `ar`, `es` | Preferred UI language. Arabic is RTL; Spanish is LTR. |
| `Role` | `STUDENT`, `ADMIN` | Authorization role. Admin accounts are created only by seed/ops procedure. |
| `UserStatus` | `PENDING`, `ACTIVE`, `SUSPENDED` | Pending accounts have no password and cannot log in. |
| `JoinRequestStatus` | `NEW`, `CONTACTED`, `PAID`, `ACTIVATED`, `REJECTED` | Manual enrollment lifecycle. |
| `TestType` | `TOPIC_PRACTICE`, `FULL_SIMULATION` | Exam template type. |
| `FeedbackMode` | `IMMEDIATE`, `END_OF_TEST` | Practice feedback timing. Full simulation always `END_OF_TEST`. |
| `AttemptStatus` | `IN_PROGRESS`, `SUBMITTED`, `VOIDED` | Only `SUBMITTED` attempts count in scores, history, and readiness. |
| `SubmissionReason` | `MANUAL`, `TIMER_EXPIRED` | Reason a submitted attempt was finalized. |
| `ProvenanceKind` | `ACADEMY_AUTHORED`, `ADAPTED_VERIFIED_SOURCE`, `OFFICIAL_LICENSED` | Origin of lesson/question content. |
| `ReviewStatus` | `DRAFT`, `NEEDS_REVIEW`, `APPROVED` | Content review state. Publication requires `APPROVED`. |

---

## 3. Model overview

| Domain | Models | Purpose |
| --- | --- | --- |
| Identity & access | `User`, `ActivationToken`, `RateLimitBucket` | Accounts, activation tokens, login/join/trial rate limiting. |
| Enrollment | `JoinRequest`, `JoinRequestNote` | Public join requests, internal notes, link to created student account. |
| Curriculum | `Module`, `Lesson`, `VocabularyItem`, `LessonProgress` | License B curriculum, vocabulary cards, per-student progress. |
| Question bank | `Question`, `QuestionOption` | Bilingual questions, options, explanations, provenance/review. |
| Media | `MediaAsset` | Metadata for uploaded illustrations; binary stored in storage adapter. |
| Assessment | `Test`, `TestAttempt`, `AttemptQuestion`, `AttemptOption`, `AttemptAnswer` | Test templates, immutable attempt snapshots, answers, server scoring. |
| Readiness | `ReadinessConfig` | Single active transparent configuration for the evaluator. |
| Audit | `AuditLog` | Append-only record of sensitive administrative actions. |

Notes:

- `Readiness` states and historical trends are **derived on read** from real rows; there is no mutable "readiness score" field on `User`.
- `User.passwordHash` is nullable only for `PENDING` accounts; see constraints.
- `JoinRequest.status = ACTIVATED` is recorded only when the student actually activates via token — not when the admin creates the account or issues/copies a link.

---

## 4. Prisma schema

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../lib/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

enum Language {
  ar
  es
}

enum Role {
  STUDENT
  ADMIN
}

enum UserStatus {
  PENDING
  ACTIVE
  SUSPENDED
}

enum JoinRequestStatus {
  NEW
  CONTACTED
  PAID
  ACTIVATED
  REJECTED
}

enum TestType {
  TOPIC_PRACTICE
  FULL_SIMULATION
}

enum FeedbackMode {
  IMMEDIATE
  END_OF_TEST
}

enum AttemptStatus {
  IN_PROGRESS
  SUBMITTED
  VOIDED
}

enum SubmissionReason {
  MANUAL
  TIMER_EXPIRED
}

enum ProvenanceKind {
  ACADEMY_AUTHORED
  ADAPTED_VERIFIED_SOURCE
  OFFICIAL_LICENSED
}

enum ReviewStatus {
  DRAFT
  NEEDS_REVIEW
  APPROVED
}

// ---------------------------------------------------------------------------
// Identity, activation, rate limiting
// ---------------------------------------------------------------------------

model User {
  id                String     @id @default(cuid())
  fullName          String     @db.VarChar(160)
  email             String     @unique @db.VarChar(320)
  phone             String     @unique @db.VarChar(32)
  passwordHash      String?    @db.VarChar(100)
  role              Role       @default(STUDENT)
  status            UserStatus @default(PENDING)
  preferredLang     Language   @default(ar)
  sessionVersion    Int        @default(0)
  lastLoginAt       DateTime?
  passwordChangedAt DateTime?
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt

  joinRequest            JoinRequest?       @relation("EnrollmentAccount")
  activationTokens       ActivationToken[]  @relation("ActivationTokenOwner")
  issuedActivationTokens ActivationToken[]  @relation("ActivationTokenIssuer")
  lessonProgress         LessonProgress[]
  testAttempts           TestAttempt[]
  joinRequestNotes       JoinRequestNote[]
  reviewedLessons        Lesson[]           @relation("LessonReviewer")
  reviewedQuestions      Question[]         @relation("QuestionReviewer")
  readinessConfigs       ReadinessConfig[]  @relation("ReadinessConfigUpdatedBy")
  uploadedMedia          MediaAsset[]       @relation("MediaUploader")
  auditLogs              AuditLog[]         @relation("AuditActor")
}

model ActivationToken {
  id          String    @id @default(cuid())
  userId      String
  tokenHash   String    @unique @db.Char(64) // SHA-256 hex of the 256-bit token
  expiresAt   DateTime
  usedAt      DateTime?
  revokedAt   DateTime?
  createdById String?
  createdAt   DateTime  @default(now())

  user      User    @relation("ActivationTokenOwner", fields: [userId], references: [id], onDelete: Cascade)
  createdBy User?   @relation("ActivationTokenIssuer", fields: [createdById], references: [id], onDelete: SetNull)

  @@index([userId, expiresAt])
  @@index([expiresAt])
  @@index([createdById])
}

model RateLimitBucket {
  keyHash         String    @id @db.Char(64) // HMAC-SHA-256 of action + identifier + IP
  action          String    @db.VarChar(64)
  count           Int       @default(0)
  windowStartedAt DateTime
  windowExpiresAt DateTime
  blockedUntil    DateTime?
  updatedAt       DateTime  @updatedAt

  @@index([windowExpiresAt])
  @@index([action, windowExpiresAt])
}

// ---------------------------------------------------------------------------
// Enrollment
// ---------------------------------------------------------------------------

model JoinRequest {
  id                           String            @id @default(cuid())
  fullName                     String            @db.VarChar(160)
  whatsappPhone                String            @db.VarChar(32)
  whatsappPhoneNormalized      String            @db.VarChar(32)
  city                         String            @db.VarChar(120)
  preferredLang                Language          @default(ar)
  notes                        String?           @db.Text
  status                       JoinRequestStatus @default(NEW)
  createdUserId                String?           @unique
  activationInvitationIssuedAt DateTime?
  contactedAt                  DateTime?
  paidAt                       DateTime?
  activatedAt                  DateTime?
  rejectedAt                   DateTime?
  rejectionReason              String?           @db.VarChar(500)
  createdAt                    DateTime          @default(now())
  updatedAt                    DateTime          @updatedAt

  createdUser User?             @relation("EnrollmentAccount", fields: [createdUserId], references: [id], onDelete: SetNull)
  adminNotes  JoinRequestNote[]

  @@index([status, createdAt])
  @@index([whatsappPhoneNormalized])
}

model JoinRequestNote {
  id            String      @id @default(cuid())
  joinRequestId String
  authorId      String
  body          String      @db.Text
  createdAt     DateTime    @default(now())

  joinRequest JoinRequest @relation(fields: [joinRequestId], references: [id], onDelete: Cascade)
  author      User        @relation(fields: [authorId], references: [id], onDelete: Restrict)

  @@index([joinRequestId, createdAt])
  @@index([authorId])
}

// ---------------------------------------------------------------------------
// Curriculum & progress
// ---------------------------------------------------------------------------

model Module {
  id            String    @id @default(cuid())
  slug          String    @unique @db.VarChar(120)
  order         Int
  titleAr       String    @db.VarChar(200)
  titleEs       String    @db.VarChar(200)
  descriptionAr String    @db.Text
  descriptionEs String    @db.Text
  isPublished   Boolean   @default(false)
  isFreeTrial   Boolean   @default(false)
  archivedAt    DateTime?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  lessons   Lesson[]
  questions Question[]
  tests     Test[]

  @@index([isPublished, archivedAt, order])
  @@index([order])
}

model Lesson {
  id                String         @id @default(cuid())
  moduleId          String
  order             Int
  titleAr           String         @db.VarChar(200)
  titleEs           String         @db.VarChar(200)
  explanationDarija String         @db.Text
  summaryEs         String         @db.Text
  explanationAr     String?        @db.Text
  mediaId           String?
  isPublished       Boolean        @default(false)
  isFreeTrial       Boolean        @default(false)
  archivedAt        DateTime?

  provenanceKind   ProvenanceKind @default(ACADEMY_AUTHORED)
  sourceTitle      String?        @db.VarChar(300)
  sourceUrl        String?        @db.VarChar(1000)
  sourceAccessedAt DateTime?
  reviewStatus     ReviewStatus   @default(DRAFT)
  reviewedById     String?
  reviewedAt       DateTime?
  isOfficialDgt    Boolean        @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  module     Module          @relation(fields: [moduleId], references: [id], onDelete: Restrict)
  media      MediaAsset?     @relation("LessonMedia", fields: [mediaId], references: [id], onDelete: SetNull)
  reviewedBy User?           @relation("LessonReviewer", fields: [reviewedById], references: [id], onDelete: SetNull)
  vocabulary VocabularyItem[]
  questions  Question[]
  progress   LessonProgress[]

  @@index([moduleId, order])
  @@index([isPublished, archivedAt, isFreeTrial])
  @@index([reviewedById])
  @@index([mediaId])
}

model VocabularyItem {
  id            String   @id @default(cuid())
  lessonId      String
  order         Int
  termEs        String   @db.VarChar(200)
  pronunciation String   @db.VarChar(200)
  meaningDarija String   @db.Text
  meaningAr     String   @db.Text
  exampleEs     String?  @db.Text
  mediaId       String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  lesson Lesson      @relation(fields: [lessonId], references: [id], onDelete: Cascade)
  media  MediaAsset? @relation("VocabularyMedia", fields: [mediaId], references: [id], onDelete: SetNull)

  @@unique([lessonId, order])
  @@index([mediaId])
}

model LessonProgress {
  id           String    @id @default(cuid())
  userId       String
  lessonId     String
  completed    Boolean   @default(false)
  startedAt    DateTime  @default(now())
  lastViewedAt DateTime  @default(now())
  completedAt  DateTime?
  updatedAt    DateTime  @updatedAt

  user   User   @relation(fields: [userId], references: [id], onDelete: Restrict)
  lesson Lesson @relation(fields: [lessonId], references: [id], onDelete: Restrict)

  @@unique([userId, lessonId])
  @@index([lessonId])
  @@index([userId, completed])
  @@index([userId, lastViewedAt])
}

// ---------------------------------------------------------------------------
// Question bank & media
// ---------------------------------------------------------------------------

model MediaAsset {
  id           String   @id @default(cuid())
  storageKey   String   @unique @db.VarChar(300)
  mimeType     String   @db.VarChar(64)
  sizeBytes    Int
  width        Int?
  height       Int?
  altAr        String?  @db.VarChar(300)
  altEs        String?  @db.VarChar(300)
  uploadedById String?
  createdAt    DateTime @default(now())

  uploadedBy       User?             @relation("MediaUploader", fields: [uploadedById], references: [id], onDelete: SetNull)
  lessons          Lesson[]          @relation("LessonMedia")
  vocabularyItems  VocabularyItem[]  @relation("VocabularyMedia")
  questions        Question[]        @relation("QuestionMedia")
  attemptQuestions AttemptQuestion[] @relation("AttemptQuestionMedia")

  @@index([uploadedById])
}

model Question {
  id                String   @id @default(cuid())
  moduleId          String
  lessonId          String? // when set, eligible for that lesson's knowledge check
  questionEs        String   @db.Text
  questionAr        String   @db.Text
  explanationDarija String   @db.Text
  explanationEs     String   @db.Text
  mediaId           String?
  isPublished       Boolean  @default(false)
  archivedAt        DateTime?

  provenanceKind   ProvenanceKind @default(ACADEMY_AUTHORED)
  sourceTitle      String?        @db.VarChar(300)
  sourceUrl        String?        @db.VarChar(1000)
  sourceAccessedAt DateTime?
  reviewStatus     ReviewStatus   @default(DRAFT)
  reviewedById     String?
  reviewedAt       DateTime?
  isOfficialDgt    Boolean        @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  module           Module            @relation(fields: [moduleId], references: [id], onDelete: Restrict)
  lesson           Lesson?           @relation(fields: [lessonId], references: [id], onDelete: Restrict)
  media            MediaAsset?       @relation("QuestionMedia", fields: [mediaId], references: [id], onDelete: SetNull)
  reviewedBy       User?             @relation("QuestionReviewer", fields: [reviewedById], references: [id], onDelete: SetNull)
  options          QuestionOption[]
  attemptQuestions AttemptQuestion[]

  @@index([moduleId, isPublished, archivedAt])
  @@index([lessonId, isPublished, archivedAt])
  @@index([reviewedById])
  @@index([mediaId])
}

model QuestionOption {
  id         String  @id @default(cuid())
  questionId String
  position   Int // 1-based display order
  textEs     String  @db.Text
  textAr     String  @db.Text
  isCorrect  Boolean @default(false)

  question Question @relation(fields: [questionId], references: [id], onDelete: Cascade)

  @@unique([questionId, position])
  @@index([questionId, isCorrect])
}

// ---------------------------------------------------------------------------
// Tests & attempts
// ---------------------------------------------------------------------------

model Test {
  id                  String       @id @default(cuid())
  slug                String       @unique @db.VarChar(120)
  titleAr             String       @db.VarChar(200)
  titleEs             String       @db.VarChar(200)
  descriptionAr       String?      @db.Text
  descriptionEs       String?      @db.Text
  type                TestType
  moduleId            String? // required by constraint for TOPIC_PRACTICE
  durationMinutes     Int? // null = untimed practice; full simulation requires a positive duration
  questionCount       Int
  maxIncorrectAnswers Int? // pass rule for FULL_SIMULATION; null for TOPIC_PRACTICE
  feedbackMode        FeedbackMode @default(END_OF_TEST)
  randomizeQuestions  Boolean      @default(true)
  isPublished         Boolean      @default(false)
  archivedAt          DateTime?
  createdAt           DateTime     @default(now())
  updatedAt           DateTime     @updatedAt

  module   Module?       @relation(fields: [moduleId], references: [id], onDelete: Restrict)
  attempts TestAttempt[]

  @@index([type, isPublished, archivedAt])
  @@index([moduleId, isPublished])
}

model TestAttempt {
  id                   String            @id @default(cuid())
  userId               String
  testId               String?
  type                 TestType
  testTitleAr          String            @db.VarChar(200)
  testTitleEs          String            @db.VarChar(200)
  moduleId             String? // snapshot; null for full simulation
  moduleTitleAr        String?           @db.VarChar(200)
  moduleTitleEs        String?           @db.VarChar(200)
  feedbackMode         FeedbackMode
  status               AttemptStatus     @default(IN_PROGRESS)
  totalQuestions       Int
  durationSeconds      Int?
  maxIncorrectAnswers  Int?
  startedAt            DateTime          @default(now())
  expiresAt            DateTime?
  submittedAt          DateTime?
  submissionReason     SubmissionReason?
  correctCount         Int?
  incorrectCount       Int? // includes unanswered questions
  unansweredCount      Int?
  percentage           Decimal?          @db.Decimal(5, 2)
  passed               Boolean? // null for practice; true/false for full simulation after grading
  timeSpentSeconds     Int?
  updatedAt            DateTime          @updatedAt

  user      User              @relation(fields: [userId], references: [id], onDelete: Restrict)
  test      Test?             @relation(fields: [testId], references: [id], onDelete: SetNull)
  questions AttemptQuestion[]

  @@index([userId, status, submittedAt])
  @@index([userId, type, submittedAt])
  @@index([userId, startedAt])
  @@index([testId])
  @@index([status, expiresAt])
}

model AttemptQuestion {
  id                String   @id @default(cuid())
  attemptId         String
  questionId        String? // original question; snapshot below survives deletion
  position          Int // 1..N order shown in this attempt
  moduleId          String // snapshot for topic analytics
  questionEs        String   @db.Text
  questionAr        String   @db.Text
  explanationDarija String   @db.Text
  explanationEs     String   @db.Text
  correctPosition   Int // 1-based position in AttemptOption; never sent while key is hidden
  mediaId           String? // snapshot of the media asset at attempt start

  provenanceKind ProvenanceKind
  isOfficialDgt  Boolean        @default(false)
  sourceTitle    String?        @db.VarChar(300)
  sourceUrl      String?        @db.VarChar(1000)

  attempt  TestAttempt     @relation(fields: [attemptId], references: [id], onDelete: Cascade)
  question Question?       @relation(fields: [questionId], references: [id], onDelete: SetNull)
  media    MediaAsset?     @relation("AttemptQuestionMedia", fields: [mediaId], references: [id], onDelete: Restrict)
  options  AttemptOption[]
  answer   AttemptAnswer?

  @@unique([attemptId, position])
  @@unique([attemptId, questionId])
  @@index([attemptId])
  @@index([questionId])
  @@index([moduleId])
  @@index([mediaId])
}

model AttemptOption {
  id                String @id @default(cuid())
  attemptQuestionId String
  position          Int
  textEs            String @db.Text
  textAr            String @db.Text

  attemptQuestion AttemptQuestion @relation(fields: [attemptQuestionId], references: [id], onDelete: Cascade)

  @@unique([attemptQuestionId, position])
}

model AttemptAnswer {
  id                 String          @id @default(cuid())
  attemptQuestionId  String          @unique
  selectedPosition   Int? // null = unanswered
  isCorrect          Boolean? // null while hidden/unreleased; false for wrong or unanswered at grading
  answeredAt         DateTime?
  gradedAt           DateTime?
  feedbackReleasedAt DateTime?
  updatedAt          DateTime        @updatedAt

  attemptQuestion AttemptQuestion @relation(fields: [attemptQuestionId], references: [id], onDelete: Cascade)
}

// ---------------------------------------------------------------------------
// Readiness configuration & audit
// ---------------------------------------------------------------------------

model ReadinessConfig {
  id                             String @id @default("default") @db.VarChar(32)
  minCurriculumCompletionPct     Int    @default(90)
  minCompletedLessons            Int    @default(0) // owner must set a real launch value
  minPassedFullSimulations       Int    @default(5)
  minRecentSimulationPassRatePct Int    @default(80)
  recentSimulationWindow         Int    @default(5)
  recentPracticeWindow           Int    @default(5)
  consistencyWindow              Int    @default(5)

  weightCurriculumCompletion Int @default(20)
  weightLessonCompletion     Int @default(10)
  weightPracticePerformance  Int @default(20)
  weightSimulationPerformance Int @default(25)
  weightConsistency          Int @default(10)
  weightTopicMastery         Int @default(15)

  needsImprovementBelowPct      Int @default(50)
  almostReadyMinScorePct        Int @default(75)
  weakTopicAccuracyBelowPct     Int @default(70)
  strongTopicAccuracyAtLeastPct Int @default(85)
  minTopicAnswersForLabel       Int @default(3)

  updatedById String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  updatedBy User? @relation("ReadinessConfigUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)

  @@index([updatedById])
}

model AuditLog {
  id          String   @id @default(cuid())
  actorUserId String?
  actorLabel  String   @db.VarChar(200) // admin email/role snapshot or "system"
  action      String   @db.VarChar(80)
  entityType  String   @db.VarChar(80)
  entityId    String   @db.VarChar(80)
  metadata    Json? // safe old/new values only; never secrets, tokens, passwords, or answer keys
  ipHash      String?  @db.Char(64)
  userAgent   String?  @db.VarChar(500)
  createdAt   DateTime @default(now())

  actor User? @relation("AuditActor", fields: [actorUserId], references: [id], onDelete: SetNull)

  @@index([entityType, entityId, createdAt])
  @@index([actorUserId, createdAt])
  @@index([action, createdAt])
  @@index([createdAt])
}
```

### 4.1 Mapping from Prompt 03 draft field names

| Prompt 03 draft | Final design | Reason |
| --- | --- | --- |
| `Lesson.darijaExplanation`, `spanishSummary` | `Lesson.explanationDarija`, `summaryEs` (+ optional `explanationAr`) | Consistent naming and explicit language roles. |
| `Lesson.vocabularyJson` | Normalized `VocabularyItem[]` | Queryable, editable vocabulary cards with order and optional media. |
| `Lesson.mediaUrl`, `Question.imageUrl` | `mediaId` relation to `MediaAsset` | Central metadata, controlled delivery, upload validation, attempt snapshot integrity. |
| `Question.testId` | Removed; `Question.moduleId` + optional `lessonId` | Questions are reusable across tests/trial checks; a `Test` selects eligible questions. |
| `Question.optionsJson`, `correctOptionIndex` | `QuestionOption[]` with `isCorrect` (one correct enforced) | Relational validation, bilingual option text, safe snapshots. |
| `Test.passingScore` | `Test.maxIncorrectAnswers` (nullable) | Removes ambiguity with percentage; simulation passes on error count, practice has no pass/fail. |
| `Test.isFreeTrial` | Omitted from `Test`; trial is a `Lesson.isFreeTrial` lesson knowledge check | The public trial uses one real seeded lesson and its five-question quiz, not a `Test` attempt. |
| `TestAttempt.score`, `answersJson` | `correctCount`, `incorrectCount`, `unansweredCount`, `percentage`, `passed`, `timeSpentSeconds`; normalized `AttemptQuestion`, `AttemptOption`, `AttemptAnswer` | Server-authoritative scoring, immutable snapshots, detail corrections, queryable analytics. |
| `passwordHash` always required | `User.passwordHash String?` (NULL for `PENDING`) | Pending accounts created before activation have no password; DB constraint enforces lifecycle. |
| No readiness criteria in draft | `ReadinessConfig` singleton | Configurable transparent gates, weights, windows, and thresholds from Prompt 08. |
| No provenance/review in draft | Provenance + review fields on `Lesson`/`Question`, `isOfficialDgt` | Prevents unverified official-DGT claims and enforces review before publication. |

---

## 5. Database-level constraints and indexes (custom migration SQL)

These statements are appended to the initial migration after Prisma generates the base DDL. They are part of the migration history and must not be dropped by later migrations.

### 5.1 Identity and enrollment

```sql
-- Pending accounts must not have a password; active/suspended accounts must.
ALTER TABLE "User" ADD CONSTRAINT "User_password_by_status_check" CHECK (
  ("status" = 'PENDING' AND "passwordHash" IS NULL)
  OR ("status" IN ('ACTIVE', 'SUSPENDED') AND "passwordHash" IS NOT NULL)
);

-- Emails are stored normalized (lowercase + trimmed) before insert/update.
ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase_check" CHECK ("email" = lower("email"));

-- Duplicate active enrollment requests for the same normalized WhatsApp number are blocked.
-- ACTIVE statuses here = requests that have not been activated or rejected.
CREATE UNIQUE INDEX "JoinRequest_one_active_per_phone"
  ON "JoinRequest" ("whatsappPhoneNormalized")
  WHERE "status" IN ('NEW', 'CONTACTED', 'PAID');

-- Activated/rejected requests must have their timestamps.
ALTER TABLE "JoinRequest" ADD CONSTRAINT "JoinRequest_status_timestamps_check" CHECK (
  ("status" <> 'ACTIVATED' OR ("activatedAt" IS NOT NULL AND "createdUserId" IS NOT NULL))
  AND ("status" <> 'PAID' OR "paidAt" IS NOT NULL)
  AND ("status" <> 'REJECTED' OR "rejectedAt" IS NOT NULL)
);

-- Activation token invariants.
ALTER TABLE "ActivationToken" ADD CONSTRAINT "ActivationToken_dates_check" CHECK (
  "expiresAt" > "createdAt"
  AND NOT ("usedAt" IS NOT NULL AND "revokedAt" IS NOT NULL)
);

-- At most one live (unused, unrevoked) token per user. Reissue revokes existing tokens first.
-- Note: expired-but-unused tokens still occupy this slot until the service revokes them on reissue.
CREATE UNIQUE INDEX "ActivationToken_one_live_per_user"
  ON "ActivationToken" ("userId")
  WHERE "usedAt" IS NULL AND "revokedAt" IS NULL;
```

### 5.2 Curriculum, questions, and content provenance

```sql
-- Published content must be approved and have a reviewer/timestamp.
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_publish_check" CHECK (
  NOT "isPublished" OR (
    "reviewStatus" = 'APPROVED'
    AND "reviewedById" IS NOT NULL
    AND "reviewedAt" IS NOT NULL
    AND "archivedAt" IS NULL
  )
);

ALTER TABLE "Question" ADD CONSTRAINT "Question_publish_check" CHECK (
  NOT "isPublished" OR (
    "reviewStatus" = 'APPROVED'
    AND "reviewedById" IS NOT NULL
    AND "reviewedAt" IS NOT NULL
    AND "archivedAt" IS NULL
  )
);

-- Official DGT claims require licensed provenance and a citation.
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_official_claim_check" CHECK (
  NOT "isOfficialDgt" OR (
    "provenanceKind" = 'OFFICIAL_LICENSED'
    AND "sourceTitle" IS NOT NULL
    AND "sourceUrl" IS NOT NULL
  )
);

ALTER TABLE "Question" ADD CONSTRAINT "Question_official_claim_check" CHECK (
  NOT "isOfficialDgt" OR (
    "provenanceKind" = 'OFFICIAL_LICENSED'
    AND "sourceTitle" IS NOT NULL
    AND "sourceUrl" IS NOT NULL
  )
);

-- Each question may have at most one correct option (at least one is enforced by the publish service).
CREATE UNIQUE INDEX "QuestionOption_one_correct_per_question"
  ON "QuestionOption" ("questionId")
  WHERE "isCorrect" = true;

ALTER TABLE "QuestionOption" ADD CONSTRAINT "QuestionOption_position_check" CHECK ("position" >= 1);
```

**Rules enforced by the publish service inside a transaction** (because they involve multiple rows or cross-table comparisons):

- A question has 2–4 options, all with non-empty `textEs` and `textAr`, and **exactly one** correct option.
- A question's `lessonId`, when present, belongs to the same `moduleId`.
- A question/lesson has non-empty Arabic, Spanish, and Darija fields; optional media asset exists.
- A lesson in a published module can be published only if it has at least 3 published approved questions linked to it; a lesson marked `isFreeTrial` requires at least 5 for the public trial.
- A `Test` template's question pool contains at least `questionCount` eligible published, non-archived questions:
  - `TOPIC_PRACTICE`: approved published questions in the template's `moduleId` (non-archived module);
  - `FULL_SIMULATION`: approved published questions across all published non-archived modules.
- Publishing/module unpublishing rules: admin can publish a module only when it contains at least one approved published lesson.
- Editing published lesson/question content, options, or provenance resets `reviewStatus = NEEDS_REVIEW` and `isPublished = false` until re-approved (historical attempts keep snapshots). The admin UI must explain this before saving.

### 5.3 Tests, attempts, and progress

```sql
-- Test template rule consistency.
ALTER TABLE "Test" ADD CONSTRAINT "Test_rules_check" CHECK (
  "questionCount" > 0
  AND ("durationMinutes" IS NULL OR "durationMinutes" > 0)
  AND (
    "maxIncorrectAnswers" IS NULL
    OR ("maxIncorrectAnswers" >= 0 AND "maxIncorrectAnswers" < "questionCount")
  )
  AND (
    ("type" = 'FULL_SIMULATION'
      AND "moduleId" IS NULL
      AND "durationMinutes" IS NOT NULL
      AND "maxIncorrectAnswers" IS NOT NULL
      AND "feedbackMode" = 'END_OF_TEST')
    OR
    ("type" = 'TOPIC_PRACTICE'
      AND "moduleId" IS NOT NULL
      AND "maxIncorrectAnswers" IS NULL)
  )
);

-- One in-progress attempt per student per test template.
CREATE UNIQUE INDEX "TestAttempt_one_in_progress_per_user_test"
  ON "TestAttempt" ("userId", "testId")
  WHERE "status" = 'IN_PROGRESS' AND "testId" IS NOT NULL;

-- Submitted attempts must have complete, consistent totals.
-- incorrectCount includes unanswered questions; unansweredCount is a subset.
ALTER TABLE "TestAttempt" ADD CONSTRAINT "TestAttempt_submitted_check" CHECK (
  ("status" <> 'SUBMITTED') OR (
    "submittedAt" IS NOT NULL
    AND "correctCount" IS NOT NULL
    AND "incorrectCount" IS NOT NULL
    AND "unansweredCount" IS NOT NULL
    AND "percentage" IS NOT NULL
    AND "timeSpentSeconds" IS NOT NULL
    AND "correctCount" + "incorrectCount" = "totalQuestions"
    AND "unansweredCount" >= 0
    AND "unansweredCount" <= "incorrectCount"
    AND (
      ("maxIncorrectAnswers" IS NULL AND "passed" IS NULL)
      OR ("maxIncorrectAnswers" IS NOT NULL AND "passed" IS NOT NULL)
    )
  )
);

ALTER TABLE "TestAttempt" ADD CONSTRAINT "TestAttempt_percentage_check" CHECK (
  "percentage" IS NULL OR ("percentage" >= 0 AND "percentage" <= 100)
);

ALTER TABLE "TestAttempt" ADD CONSTRAINT "TestAttempt_time_check" CHECK (
  "durationSeconds" IS NULL OR "durationSeconds" > 0
);

ALTER TABLE "AttemptQuestion" ADD CONSTRAINT "AttemptQuestion_correct_position_check" CHECK ("correctPosition" >= 1);
ALTER TABLE "AttemptOption" ADD CONSTRAINT "AttemptOption_position_check" CHECK ("position" >= 1);
ALTER TABLE "AttemptAnswer" ADD CONSTRAINT "AttemptAnswer_selected_position_check" CHECK (
  "selectedPosition" IS NULL OR "selectedPosition" >= 1
);

-- Lesson progress completion timestamp consistency.
ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_completed_check" CHECK (
  ("completed" = true AND "completedAt" IS NOT NULL)
  OR ("completed" = false AND "completedAt" IS NULL)
);
```

Additional invariants enforced in services/transactions:

- Every `AttemptQuestion.correctPosition` is between `1` and that question's `AttemptOption` count, and exactly one option exists at that position.
- `AttemptAnswer.selectedPosition`, when non-null, refers to an existing `AttemptOption.position` for its question.
- An in-progress attempt whose `expiresAt <= now()` cannot accept new answers: the service finalizes it as `SUBMITTED` / `TIMER_EXPIRED` before rejecting the answer.
- `correctCount`, `incorrectCount`, `unansweredCount`, `percentage`, `passed`, and `timeSpentSeconds` are computed only on the server at finalization.
- `AttemptAnswer.isCorrect` is `NULL` for hidden/unreleased answers, set to `true/false` when graded. For `END_OF_TEST`, it stays `NULL` on the wire and in DB until finalization; for `IMMEDIATE` practice it is computed on answer submission and the answer is locked (`feedbackReleasedAt` set).
- Answers for a submitted attempt are immutable; later submit calls return the existing result (idempotent) or 409 conflict, never re-score.

### 5.4 Readiness configuration checks

```sql
ALTER TABLE "ReadinessConfig" ADD CONSTRAINT "ReadinessConfig_percentages_check" CHECK (
  "minCurriculumCompletionPct" BETWEEN 1 AND 100
  AND "minRecentSimulationPassRatePct" BETWEEN 0 AND 100
  AND "needsImprovementBelowPct" BETWEEN 0 AND 99
  AND "almostReadyMinScorePct" BETWEEN 1 AND 100
  AND "weakTopicAccuracyBelowPct" BETWEEN 0 AND 100
  AND "strongTopicAccuracyAtLeastPct" BETWEEN 0 AND 100
  AND "strongTopicAccuracyAtLeastPct" > "weakTopicAccuracyBelowPct"
  AND "almostReadyMinScorePct" > "needsImprovementBelowPct"
);

ALTER TABLE "ReadinessConfig" ADD CONSTRAINT "ReadinessConfig_counts_check" CHECK (
  "minCompletedLessons" >= 0
  AND "minPassedFullSimulations" >= 0
  AND "recentSimulationWindow" BETWEEN 1 AND 20
  AND "recentPracticeWindow" BETWEEN 1 AND 20
  AND "consistencyWindow" BETWEEN 2 AND 20
  AND "minTopicAnswersForLabel" >= 1
  AND "weightCurriculumCompletion" >= 0
  AND "weightLessonCompletion" >= 0
  AND "weightPracticePerformance" >= 0
  AND "weightSimulationPerformance" >= 0
  AND "weightConsistency" >= 0
  AND "weightTopicMastery" >= 0
  AND (
    "weightCurriculumCompletion" + "weightLessonCompletion"
    + "weightPracticePerformance" + "weightSimulationPerformance"
    + "weightConsistency" + "weightTopicMastery"
  ) = 100
);
```

The same rules are validated in Zod and the admin readiness service, returning localized field errors before touching the database.

---

## 6. Key transactional workflows

### 6.1 Enrollment request (`JoinRequest`)

1. Visitor submits fullName, WhatsApp phone, city, preferredLang, notes.
2. Server normalizes phone (E.164-style with country code; UI defaults to Morocco `+212` or Spain `+34`, user can enter full international number), lowercases/trims other text, validates with Zod.
3. Rate limiter checks IP + phone hash.
4. Duplicate protection: if an active request (`NEW`, `CONTACTED`, `PAID`) already exists for the normalized phone, return a neutral message explaining an existing request is being processed and how to contact the academy; do not create a second row. The partial unique index also prevents a race.
5. Insert with `status = NEW`, timestamps; audit optional for public creation (no actor). Response includes request reference (cuid) and a prefilled WhatsApp link built from configured academy number. It does not claim a message was sent.

Admin transitions are service-enforced:

| From | Allowed to | Side effects |
| --- | --- | --- |
| `NEW` | `CONTACTED`, `PAID`, `REJECTED` | Set matching timestamp; `REJECTED` requires reason. |
| `CONTACTED` | `PAID`, `REJECTED` | Set matching timestamp; `REJECTED` requires reason. |
| `PAID` | `ACTIVATED`, `REJECTED` | `ACTIVATED` only from the activation transaction; reject requires reason and is blocked if an account is already active. |
| `ACTIVATED` | — (terminal) | — |
| `REJECTED` | `NEW` (explicit admin reopen, audited) | Clears rejection fields; optional but supported with confirmation. |

Each status change, note addition, rejection, account creation, and token reissue writes `AuditLog` in the same transaction.

### 6.2 Account creation and activation token issuance

Triggered by admin from a `PAID` request (service exists in Phase 2; UI in Phase 8):

1. Validate request is `PAID`, has no `createdUserId`, and no student account already exists for the normalized email/phone. Admin supplies the student's email (request only has WhatsApp phone) and confirms/edits full name and phone.
2. Transaction:
   - create `User` with `status = PENDING`, normalized lowercase email, normalized phone, `preferredLang` from request, `passwordHash = NULL`, role `STUDENT`;
   - link `JoinRequest.createdUserId = user.id`, set `activationInvitationIssuedAt = now()`, keep status `PAID`;
   - generate 32 random bytes from a CSPRNG, encode base64url (43 chars) as the only plaintext copy;
   - store `ActivationToken` with `tokenHash = sha256(token)`, `expiresAt = now() + ttl` (default 72h), `createdById = admin.id`;
   - revoke any previous live tokens for that user (none for a new account);
   - audit `STUDENT_ACCOUNT_CREATED` and `ACTIVATION_TOKEN_ISSUED` without token/hash.
3. Return plaintext activation link once to the admin UI (fragment URL `/ar/activate#token=...` or `/es/...`). It is never persisted or logged.

### 6.3 Activation

Server action receives `{ token, password, confirmPassword }` over HTTPS:

1. Validate password policy (min 12 characters, max 72 UTF-8 bytes; confirmation matches). Hash password with bcrypt cost 12 **before** opening the transaction to keep transactions short.
2. Transaction:
   - `SELECT ... FOR UPDATE` on the token row matched by `tokenHash` (computed from submitted token), joining user and `createdUser`/JoinRequest.
   - Reject uniformly for invalid/expired/used/revoked token or non-`PENDING` user.
   - Update token `usedAt = now()`.
   - Revoke all other unused, unrevoked tokens of the user.
   - Update user: `passwordHash`, `status = ACTIVE`, `passwordChangedAt = now()`, `sessionVersion += 1`.
   - Update JoinRequest: status `ACTIVATED`, `activatedAt = now()`.
   - Audit `ACCOUNT_ACTIVATED` (actor = new user or system; no password/token data).
3. Redirect to login. No automatic login is required.

Concurrency: partial unique index plus row lock ensures only one activation can succeed; duplicate/replayed requests receive the same safe "invalid or expired link" error.

### 6.4 Reissue invitation

Admin-only, allowed only for a `PENDING` user linked to a `PAID`/non-rejected request (i.e., not activated or suspended):

- Transaction revokes all live tokens for the user (`revokedAt = now()`), creates a new token with fresh TTL, updates `JoinRequest.activationInvitationIssuedAt`, and audits `ACTIVATION_TOKEN_REISSUED`.
- Plaintext link is returned once; UI labels the action as generating a new link / reissuing an invitation and reminds the admin to send it manually via WhatsApp. No "resent" delivery claim is shown unless an actual delivery integration exists (none in V1).
- A `PENDING` user can never have more than one live token row.

### 6.5 Starting a test attempt

Service `startOrResumeAttempt(actor, testId)`:

1. Require active student; load test; require `isPublished`, not archived, module published for topic practice.
2. Look for an existing `IN_PROGRESS` attempt for `(userId, testId)`.
   - If found and timed attempt is expired, finalize it (`TIMER_EXPIRED`) and then allow a new attempt.
   - If found and still valid, return it (resume).
3. Validate question pool size:
   - `TOPIC_PRACTICE`: eligible questions = published, non-archived, approved, moduleId = test.moduleId, module published.
   - `FULL_SIMULATION`: eligible questions = published, non-archived, approved across all published non-archived modules.
   - Require pool size >= `test.questionCount`; otherwise fail safely ("not enough published questions") — admin templates cannot open broken attempts.
4. Select `questionCount` random eligible questions. For topic practice optionally prefer questions not recently seen? Not required; selection is random via server; no client control over sampled questions.
5. Transaction creates:
   - `TestAttempt` with snapshots: type, titles, module id/titles, feedbackMode, totalQuestions, durationSeconds = durationMinutes ? minutes*60 : null, maxIncorrectAnswers, startedAt = now, expiresAt = now + durationSeconds (if timed), status `IN_PROGRESS`.
   - For each selected question, ordered by randomized position:
     - `AttemptQuestion` snapshotting texts, explanations, correctPosition (mapped to snapshot option order), moduleId, mediaId, provenance fields, `questionId`.
     - `AttemptOption` rows in original option order (or shuffled server-side with `correctPosition` remapped if shuffle is enabled for the template; V1 keeps option order).
     - `AttemptAnswer` row `{ selectedPosition: null }` (unanswered placeholder).
6. Partial unique index prevents concurrent duplicate active attempts; handle unique violation by re-reading the active attempt.

### 6.6 Answering / navigating

`saveAnswer(actor, attemptId, attemptQuestionId, selectedPosition)`:

1. Require active student and attempt ownership.
2. Transaction locks the attempt row (`SELECT ... FOR UPDATE`).
3. If attempt `IN_PROGRESS` and timed with `expiresAt <= now()`: finalize inside the transaction as `SUBMITTED`/`TIMER_EXPIRED`, commit, and return "attempt expired" result to the client (no answer accepted).
4. If attempt already `SUBMITTED`/`VOIDED`: reject with 409/expired state (no mutation).
5. Validate question belongs to attempt and selectedPosition matches an existing snapshot option (or allow clearing only in end-of-test mode before submit).
6. Apply answer rules:
   - `IMMEDIATE` feedback: if answer already locked (`answeredAt`/`feedbackReleasedAt` set), reject change. Otherwise set `selectedPosition`, `isCorrect`, `answeredAt`, `gradedAt`, `feedbackReleasedAt = now()`. Return correctness, correct position, and explanations for this practice question.
   - `END_OF_TEST`: upsert `selectedPosition`, `answeredAt`; keep `isCorrect = null`, `gradedAt = null`, `feedbackReleasedAt = null`. Return only acknowledgment (no correctness or key).
7. Navigation (previous/next/grid) is client-side over already loaded question DTOs; selected answers are persisted through this action and reloaded from server on resume.

### 6.7 Finalization and scoring

`finalizeAttempt(attemptId, reason, actorOrSystem)` runs inside a transaction with the attempt row locked. It is idempotent: if already `SUBMITTED`, return stored result; if `VOIDED`, reject.

1. Determine effective submission time:
   - `MANUAL`: server `now()`; must be before `expiresAt` if timed (if now >= expiresAt, use `TIMER_EXPIRED` and `submittedAt = expiresAt`).
   - `TIMER_EXPIRED`: `submittedAt = expiresAt`.
2. For every `AttemptQuestion` in attempt:
   - answer `selectedPosition == null` → `isCorrect = false`, unansweredCount + 1;
   - `selectedPosition == correctPosition` → `isCorrect = true`, correctCount + 1;
   - otherwise → `isCorrect = false`, incorrectCount + 1.
   - unanswered is also included in incorrectCount. Update `AttemptAnswer` (`isCorrect`, `gradedAt`, `feedbackReleasedAt = now()` if null).
3. Set `correctCount`, `incorrectCount = totalQuestions - correctCount`, `unansweredCount`, `percentage = round((correctCount / totalQuestions) * 100, 2)`.
4. `passed`:
   - if `maxIncorrectAnswers != null`: `incorrectCount <= maxIncorrectAnswers`;
   - else `NULL` (practice).
5. `timeSpentSeconds = max(0, floor((submittedAt - startedAt)/1000))`; for timed attempts clamp to `durationSeconds`.
6. Set `status = SUBMITTED`, `submittedAt`, `submissionReason`, audit if admin/void involved (not for normal student auto-submit).
7. Duplicate submit: second call finds `SUBMITTED` and returns existing result (no re-grade). UI confirmation prevents accidental submits; server remains authoritative.

**Default seeded rules:**

| Template | Type | Questions | Duration | Pass rule | Feedback | Randomize |
| --- | --- | --- | --- | --- | --- | --- |
| `full-simulation-b` | `FULL_SIMULATION` | 30 | 30 min | max 3 incorrect (≥27 correct) | `END_OF_TEST` | yes |
| Per-module `topic-practice-<moduleSlug>` | `TOPIC_PRACTICE` | 10 | none (untimed) | none (`passed = null`) | `END_OF_TEST` | yes |

Admin can create/edit published templates subject to validation; full simulation keeps `END_OF_TEST`, a positive duration, and a max-incorrect rule.

### 6.8 Voiding an in-progress attempt

A student may restart an **untimed** topic practice attempt: transaction marks the old attempt `VOIDED` (clears nothing needed for history; voided attempts are excluded from history/analytics), then start/resume creates a new attempt. Timed attempts cannot be voided/restarted after start; they expire and are graded. Admin does not edit or delete submitted attempt results.

---

## 7. Exam data access and result visibility

| Consumer | Data exposed | Never exposed |
| --- | --- | --- |
| Student during `IN_PROGRESS` exam (DAL DTO) | attempt metadata, remaining time derived from server clock, each `AttemptQuestion` id/position/type, localized question text, options (id/position/text), current selected position; immediate-feedback practice may also receive released correctness/explanations for locked questions | `correctPosition` of unreleased questions, explanations before release, other students' attempts, full option table with `isCorrect` |
| Student after `SUBMITTED` / own history | full result, percentage, passed (or null), time, per-question snapshot, selected vs correct answer, Darija and Spanish explanations, provenance label | other users' attempts; internal audit data |
| Admin student view | same result/history and readiness/progress data for that student | password hash, activation token hashes or plaintext, other secrets |
| Readiness evaluator | only `SUBMITTED` attempts and published curriculum/progress | `IN_PROGRESS`/`VOIDED` attempts, fabricated defaults |

Admin `view student attempt` screens reuse the same result DTO; no admin mutation of attempt scores exists.

---

## 8. Readiness evaluation specification

Readiness is computed server-side by the pure domain evaluator from persisted rows and the active `ReadinessConfig` (`id = "default"`). It is transparent, deterministic, and covered by unit tests. It is not stored on `User`.

### 8.1 Definitions

- **Published curriculum lessons** `L`: lessons where `isPublished = true`, `archivedAt = null`, `reviewStatus = APPROVED`, and parent module `isPublished = true`, `archivedAt = null`.
- **Completed lessons** `C`: `LessonProgress.completed = true` for lessons in `L`.
- **Curriculum completion** `curriculumPct = L.count == 0 ? 0 : (C / L.count) * 100`.
- **Valid attempts**: `TestAttempt.status = SUBMITTED` (including timer-expired; excludes `IN_PROGRESS` and `VOIDED`), owned by the student.
- **Valid full simulations**: valid attempts with `type = FULL_SIMULATION`.
- **Valid practice attempts**: valid attempts with `type = TOPIC_PRACTICE`.
- **Recent windows** are ordered by `submittedAt DESC` (tie-break `id DESC`).
- **Answer dataset for topic mastery/weak topics**: `AttemptAnswer` rows joined to `AttemptQuestion` for the student's valid attempts. Grouped by snapshotted `moduleId`, joined to currently published non-archived modules so unpublished/archived modules do not count in the denominator.

### 8.2 Gates for `READY`

All four gates must pass (values come from active `ReadinessConfig`):

| Gate | Condition | Initial value |
| --- | --- | --- |
| G1 Curriculum completion | `curriculumPct >= minCurriculumCompletionPct` | 90% |
| G2 Completed lessons | `C >= minCompletedLessons` | `0` seeded (gate effectively disabled until owner sets a real value) |
| G3 Passed full simulations | lifetime count of valid full simulations with `passed = true` `>= minPassedFullSimulations` | 5 |
| G4 Recent simulation pass rate | `recentSimulationPassRatePct >= minRecentSimulationPassRatePct` | 80% |

`recentSimulationPassRatePct = (passed valid full simulations among latest recentSimulationWindow valid full simulations) / recentSimulationWindow * 100`. Missing slots count as not passed (e.g., 4 attempts with 4 passes in a 5-window = 80%, not 100%). This avoids misleading readiness from too little data.

### 8.3 Weighted composite score (0–100)

| Component | Weight default | Formula (0–100) |
| --- | --- | --- |
| Curriculum completion | 20 | `curriculumPct` |
| Lesson completion | 10 | If `minCompletedLessons > 0`: `min(C / minCompletedLessons, 1) * 100`; otherwise `curriculumPct` (so the weight is not free points when the floor is disabled). |
| Practice performance | 20 | Average `percentage` of latest `recentPracticeWindow` valid practice attempts; `0` if none. |
| Simulation performance | 25 | Average `percentage` of latest `recentSimulationWindow` valid full simulation attempts; `0` if none. |
| Consistency | 10 | If at least 2 valid attempts (any type): take accuracies of latest `consistencyWindow` valid attempts; `max(0, 100 - (maxAccuracy - minAccuracy))`. Fewer than 2: `0` (insufficient data). |
| Topic mastery | 15 | For every currently published non-archived module `m`: module accuracy = correct answers / total answers in `m` (0 if no answers). Average of module accuracies across all published modules. Unattempted modules pull the component down, rewarding breadth. |

`score = round(Σ(component_i * weight_i) / 100, 1)`. Weights must sum to 100 (DB + service validation). Insufficient-data components are shown as "Not enough data yet" and contribute 0 unless otherwise noted; the UI explains this instead of presenting a misleading average.

### 8.4 State precedence

Evaluated in this order:

1. **`NOT_STARTED`** — no `LessonProgress` rows (neither started nor completed lessons) and no valid attempts. (If no published curriculum exists, still `NOT_STARTED` with an `insufficientData` reason; cannot be `READY` because `minCurriculumCompletionPct >= 1` and `curriculumPct = 0`.)
2. **`READY`** — all gates G1–G4 pass. State is strictly gate-based; composite score is informational and transparent.
3. **`ALMOST_READY`** — not `READY` and `score >= almostReadyMinScorePct` (default 75).
4. **`NEEDS_IMPROVEMENT`** — not `READY`, at least one valid attempt exists, and `score < needsImprovementBelowPct` (default 50).
5. **`LEARNING_IN_PROGRESS`** — all other started cases, including students who have started lessons but have no valid attempt yet, and scores between the two thresholds.

`READY` is an academy preparation indicator only. UI copy must say it is not a guarantee of passing the official DGT exam.

### 8.5 Weak-topic detection and recommendations

For each published non-archived module `m` with at least `minTopicAnswersForLabel` graded answers from valid attempts:

- **Strong topic:** accuracy `>= strongTopicAccuracyAtLeastPct` (default 85%).
- **Weak topic / requires revision:** accuracy `< weakTopicAccuracyBelowPct` (default 70%).
- **Developing:** otherwise.
- Modules with fewer answers than `minTopicAnswersForLabel` are shown as "Not enough data yet", never forced into strong/weak.

"Frequently incorrect concepts" are derived from incorrect `AttemptQuestion` snapshots grouped by snapshot question (using `questionId` when present; otherwise snapshot text identity is not reliable for grouping across attempts, so only questions with a non-null `questionId` are grouped). Only groups with at least `minTopicAnswersForLabel` answers are labelled; the UI links to the related lesson/question module when available.

Recommendation priority (real data only, no invented items):

1. No activity → start the first published lesson.
2. Unfinished lesson (`LessonProgress.completed = false`, most recent `lastViewedAt`) → continue it.
3. Weak topic exists → recommend that module's next incomplete lesson; if all its lessons are complete, recommend its topic practice test.
4. `READY` false and simulation gates unmet → recommend next full simulation (when fewer than `recentSimulationWindow` recent attempts, or recent pass rate below threshold); if curriculum gate unmet, prioritize incomplete lessons first.
5. All gates pass → suggest optional review practice or full simulation to maintain readiness.
6. If no eligible recommendation exists because content is unpublished/missing → show a clear empty state, never a broken link.

Analytics uses only valid attempts for score/pass-rate/trend calculations. Trends plot attempt history and readiness components over time; when insufficient history exists, show an explanatory empty state.

### 8.6 Admin average readiness

Admin overview computes the same evaluator for every `ACTIVE` student in the same active config. V1 uses batched queries (evaluating groups of students) and reports only students with at least one activity ("Not started" students counted separately, excluded from average score). If performance becomes an issue at scale, a cached projection keyed by config version + user event timestamp can be introduced later without changing the source-of-truth design. No random or seeded "average" is ever displayed.

---

## 9. Deletion, archival, and retention rules

| Entity | Rule |
| --- | --- |
| `User` | Never hard-deleted through the app. `ACTIVE` → `SUSPENDED` → `ACTIVE`; pending accounts may remain pending until activation or rejection. Suspension blocks login immediately. |
| `JoinRequest` | Not deleted by the app; rejected/archived by status. Notes cascade only if a request were ever removed at DB level. |
| `ActivationToken` | Tokens are revoked/used, not reused. Old rows may be pruned only after a documented retention period once expired/used/revoked, never while a pending user has no replacement; pruning is an ops task (not required in V1 UI). |
| `Module` | Archive/unpublish (`isPublished=false`, `archivedAt`) when referenced. Hard delete allowed only if it has no lessons, no questions, no tests, and no attempt snapshots referencing it. UI uses confirmation and explains why deletion is blocked. |
| `Lesson` | Archive/unpublish by default. Hard delete only if no `LessonProgress`, no `Question`, and no `AttemptQuestion` snapshots depend on its questions/progress. Vocabulary cascades with an unreferenced lesson only. |
| `VocabularyItem` | Deletable when editing a draft/lesson; removing a vocabulary row never touches student progress. |
| `Question` | Archive/unpublish is default. Hard delete only if never referenced by any `AttemptQuestion`; otherwise archive so history/traceability stays intact. Options cascade only with that hard delete. |
| `Test` | Archive (`isPublished=false`, `archivedAt`) if any attempt references it. Hard delete only when no attempts exist. |
| `TestAttempt` / snapshots | Never deleted or edited by the app; `VOIDED` attempts remain for integrity/audit but are excluded from analytics/history UI (or shown as voided if useful). |
| `MediaAsset` | Not hard-deleted while referenced by lessons, vocabulary, questions, or attempts (`Restrict`). Replacement leaves old asset if an attempt references it; storage deletion is only allowed after checking references. |
| `AuditLog` | Append-only. No update/delete from application code. Admin read-only view is paginated. |

**Retention decisions needed from the owner:** retention period for rejected join requests, old activation tokens, rate-limit buckets (operational cleanup is safe after expiry), and audit logs. Defaults proposed in `SECURITY_REQUIREMENTS.md` are operational starting points, not legal advice.

---

## 10. Seeding and administrator bootstrap

- **Production/development content seed:**
  - Creates the singleton `ReadinessConfig` (`id = "default"`) idempotently with documented defaults (`minCompletedLessons = 0` until owner sets it).
  - Creates initial License B modules/lessons/vocabulary/questions/tests from structured files under `prisma/seed/content/` only when running the seed; all seed content is `ACADEMY_AUTHORED`, `NEEDS_REVIEW`/`APPROVED` only when explicitly reviewed, and `isOfficialDgt = false`. No questions are labelled official DGT.
  - Default test templates are seeded (`full-simulation-b` and per-module topic practice) and may start unpublished until the pool size requirement is met.
  - **Never seeds fake students, attempts, readiness values, or statistics.**
- **Development/test fixtures** (if added for tests) live in separate test setup, never in production seed, and are clearly separate from runtime data.
- **Administrator creation:** explicit CLI (`npm run admin:create`) available from Phase 2. It reads `DATABASE_URL`, requires name/email and a password entered via hidden prompt or secret env, validates password policy, hashes with bcrypt 12, and creates/updates only that admin via a controlled procedure. No default `admin@admin.com` / `password` credentials exist. The operator must have direct DB/env access; the CLI refuses to run without an explicit confirmation flag against production.
- **Environment validation:** `lib/env.ts` validates required server variables at startup (see `SECURITY_REQUIREMENTS.md` / Phase 2 `.env.example`). Database credentials and secrets are never exposed via `NEXT_PUBLIC_*`.

---

## 11. Open decisions affecting the data model

| Decision | Current handling |
| --- | --- |
| Initial `minCompletedLessons` | Seeded `0`, configurable; owner sets launch value. |
| Production media storage backend | `MediaAsset.storageKey` independent of provider; storage adapter selected before production. |
| Self-service password reset | Not modeled in V1; would require a new single-use reset-token model and security review if approved. |
| Exact audit/rate-limit retention windows | Operational cleanup policies defined in Phase 10/`SECURITY_REQUIREMENTS.md`; no app deletes audit rows. |
| Whether to offer a non-zero practice pass rule in future | V1 practice `passed` stays `NULL`; future rules would extend `Test`/attempt fields cleanly. |
