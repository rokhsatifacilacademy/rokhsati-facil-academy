"use server";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  bulkImportVocabulary,
  createVocabulary,
  deleteVocabulary,
  setVocabularyLessons,
  updateVocabulary,
  type VocabularyBulkResult,
} from "@/lib/data/vocabulary";
import {
  bulkImportQuestions,
  commitQuestionCorrectionVideoGdrive,
  createQuestion,
  deleteQuestion,
  removeQuestionImage,
  toggleQuestionPublished,
  updateQuestion,
  type QuestionBulkResult,
  type QuestionInput,
} from "@/lib/data/questions";
import {
  createQuiz,
  deleteQuiz,
  getAdminQuizPreview,
  setQuizPublished,
  setQuizQuestions,
  updateQuiz,
  type QuizInput,
} from "@/lib/data/quizzes";
import {
  createSimulation,
  deleteSimulation,
  getAdminSimulationPreview,
  setSimulationQuestions,
  setSimulationState,
  updateSimulation,
  type SimulationInput,
} from "@/lib/data/simulations";
import type { MutationResult } from "@/lib/data/academy";
import {
  markAllNotificationsRead,
  deleteNotification,
  setNotificationRead,
  type NotificationMutationResult,
} from "@/lib/data/notifications";
import {
  updateAcademySettings,
  updateSiteContent,
  type AcademySettingsInput,
  type SiteMutationResult,
} from "@/lib/data/site";

async function isAdmin() {
  return Boolean(await getActiveAdmin());
}

function safeString(value: unknown, max = 10000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function isSafeId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 8 &&
    value.length <= 80 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  );
}

/* -------------------------------------------------------------------------- */
/* Vocabulary                                                                 */
/* -------------------------------------------------------------------------- */

export async function createVocabularyAction(input: {
  spanish: string;
  darija: string;
  french?: string;
  category?: string;
  notes?: string;
  lessonIds?: string[];
}): Promise<MutationResult<{ id: string }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return createVocabulary({
    spanish: safeString(input?.spanish, 260),
    darija: safeString(input?.darija, 360),
    french: safeString(input?.french, 360),
    category: safeString(input?.category, 100),
    notes: safeString(input?.notes, 700),
    lessonIds: Array.isArray(input?.lessonIds) ? input.lessonIds.map(String) : [],
  });
}

export async function updateVocabularyAction(
  vocabularyId: string,
  input: {
    spanish: string;
    darija: string;
    french?: string;
    category?: string;
    notes?: string;
    lessonIds?: string[];
  },
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(vocabularyId)) return { ok: false, error: "notFound" };
  return updateVocabulary(vocabularyId, {
    spanish: safeString(input?.spanish, 260),
    darija: safeString(input?.darija, 360),
    french: safeString(input?.french, 360),
    category: safeString(input?.category, 100),
    notes: safeString(input?.notes, 700),
    lessonIds: Array.isArray(input?.lessonIds) ? input.lessonIds.map(String) : [],
  });
}

export async function deleteVocabularyAction(vocabularyId: string): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(vocabularyId)) return { ok: false, error: "notFound" };
  return deleteVocabulary(vocabularyId);
}

export async function setVocabularyLessonsAction(
  vocabularyId: string,
  lessonIds: string[],
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(vocabularyId)) return { ok: false, error: "notFound" };
  return setVocabularyLessons(vocabularyId, Array.isArray(lessonIds) ? lessonIds.map(String) : []);
}

export async function bulkImportVocabularyAction(text: string): Promise<VocabularyBulkResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return bulkImportVocabulary(safeString(text, 500_000));
}

/* -------------------------------------------------------------------------- */
/* Questions                                                                  */
/* -------------------------------------------------------------------------- */

function sanitizeQuestionInput(input: QuestionInput): QuestionInput {
  return {
    lessonId: input?.lessonId ?? null,
    videoId: input?.videoId ?? null,
    questionType: input?.questionType === "multiple" ? "multiple" : "single",
    prompt: safeString(input?.prompt, 1000),
    explanationDarija: safeString(input?.explanationDarija, 2000),
    explanationSpanish: safeString(input?.explanationSpanish, 2000),
    category: safeString(input?.category, 100),
    difficulty: safeString(input?.difficulty, 20),
    isPublished: input?.isPublished === true,
    imagePath:
      input?.imagePath === undefined
        ? undefined
        : typeof input.imagePath === "string"
          ? input.imagePath.slice(0, 900)
          : null,
    options: Array.isArray(input?.options)
      ? input.options.map((option) => ({
          text: safeString(option?.text, 500),
          isCorrect: option?.isCorrect === true,
        }))
      : [],
  };
}

export async function createQuestionAction(
  input: QuestionInput,
): Promise<MutationResult<{ id: string }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return createQuestion(sanitizeQuestionInput(input));
}

export async function updateQuestionAction(
  questionId: string,
  input: QuestionInput,
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(questionId)) return { ok: false, error: "notFound" };
  return updateQuestion(questionId, sanitizeQuestionInput(input));
}

export async function deleteQuestionAction(questionId: string): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(questionId)) return { ok: false, error: "notFound" };
  return deleteQuestion(questionId);
}

export async function bulkImportQuestionsAction(text: string): Promise<QuestionBulkResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return bulkImportQuestions(safeString(text, 500_000));
}

export async function removeQuestionImageAction(questionId: string): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(questionId)) return { ok: false, error: "notFound" };
  return removeQuestionImage(questionId);
}

export async function toggleQuestionPublishedAction(
  questionId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(questionId)) return { ok: false, error: "notFound" };
  return toggleQuestionPublished(questionId, isPublished);
}

export async function updateQuestionCorrectionVideoGdriveAction(
  questionId: string,
  gdriveUrl: string | null,
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(questionId)) return { ok: false, error: "notFound" };
  return commitQuestionCorrectionVideoGdrive(questionId, { gdriveUrl });
}

/* -------------------------------------------------------------------------- */
/* Quizzes                                                                    */
/* -------------------------------------------------------------------------- */

export async function createQuizAction(input: QuizInput): Promise<MutationResult<{ id: string }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return createQuiz({
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    lessonId: typeof input?.lessonId === "string" ? input.lessonId : null,
    passingScore: input?.passingScore as number | string,
    questionCount: input?.questionCount as number | string | undefined,
    timeLimitMinutes: input?.timeLimitMinutes as number | string,
    isPublished: input?.isPublished === true,
  });
}

export async function updateQuizAction(quizId: string, input: QuizInput): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(quizId)) return { ok: false, error: "notFound" };
  return updateQuiz(quizId, {
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    lessonId: typeof input?.lessonId === "string" ? input.lessonId : null,
    passingScore: input?.passingScore as number | string,
    questionCount: input?.questionCount as number | string | undefined,
    timeLimitMinutes: input?.timeLimitMinutes as number | string,
    isPublished: input?.isPublished === true,
  });
}

export async function setQuizPublishedAction(
  quizId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(quizId)) return { ok: false, error: "notFound" };
  return setQuizPublished(quizId, isPublished === true);
}

export async function setQuizQuestionsAction(
  quizId: string,
  questionIds: string[],
): Promise<MutationResult<{ count: number }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(quizId)) return { ok: false, error: "notFound" };
  return setQuizQuestions(quizId, Array.isArray(questionIds) ? questionIds.map(String) : []);
}

export async function deleteQuizAction(quizId: string): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(quizId)) return { ok: false, error: "notFound" };
  return deleteQuiz(quizId);
}

export async function getQuizPreviewAction(quizId: string) {
  if (!(await isAdmin())) return { ok: false as const, error: "unauthorized" as const };
  if (!isSafeId(quizId)) return { ok: false as const, error: "notFound" as const };
  const preview = await getAdminQuizPreview(quizId);
  if (!preview) return { ok: false as const, error: "notFound" as const };
  return { ok: true as const, ...preview };
}

/* -------------------------------------------------------------------------- */
/* Simulations                                                                */
/* -------------------------------------------------------------------------- */

export async function createSimulationAction(
  input: SimulationInput,
): Promise<MutationResult<{ id: string }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return createSimulation({
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    questionCount: input?.questionCount as number | string,
    durationMinutes: input?.durationMinutes as number | string,
    passingScore: input?.passingScore as number | string,
    isPublished: input?.isPublished === true,
    isAvailable: input?.isAvailable !== false,
  });
}

export async function updateSimulationAction(
  simulationId: string,
  input: SimulationInput,
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(simulationId)) return { ok: false, error: "notFound" };
  return updateSimulation(simulationId, {
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    questionCount: input?.questionCount as number | string,
    durationMinutes: input?.durationMinutes as number | string,
    passingScore: input?.passingScore as number | string,
    isPublished: input?.isPublished === true,
    isAvailable: input?.isAvailable !== false,
  });
}

export async function setSimulationStateAction(
  simulationId: string,
  input: { isPublished?: boolean; isAvailable?: boolean },
): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(simulationId)) return { ok: false, error: "notFound" };
  return setSimulationState(simulationId, {
    isPublished: typeof input?.isPublished === "boolean" ? input.isPublished : undefined,
    isAvailable: typeof input?.isAvailable === "boolean" ? input.isAvailable : undefined,
  });
}

export async function setSimulationQuestionsAction(
  simulationId: string,
  questionIds: string[],
): Promise<MutationResult<{ count: number }>> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(simulationId)) return { ok: false, error: "notFound" };
  return setSimulationQuestions(
    simulationId,
    Array.isArray(questionIds) ? questionIds.map(String) : [],
  );
}

export async function deleteSimulationAction(simulationId: string): Promise<MutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(simulationId)) return { ok: false, error: "notFound" };
  return deleteSimulation(simulationId);
}

export async function getSimulationPreviewAction(simulationId: string) {
  if (!(await isAdmin())) return { ok: false as const, error: "unauthorized" as const };
  if (!isSafeId(simulationId)) return { ok: false as const, error: "notFound" as const };
  const preview = await getAdminSimulationPreview(simulationId);
  if (!preview) return { ok: false as const, error: "notFound" as const };
  return { ok: true as const, ...preview };
}

/* -------------------------------------------------------------------------- */
/* Settings, website content & notifications                                  */
/* -------------------------------------------------------------------------- */

export async function updateAcademySettingsAction(
  input: AcademySettingsInput,
): Promise<SiteMutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return updateAcademySettings({
    academyName: safeString(input?.academyName, 200),
    logoUrl: safeString(input?.logoUrl, 600),
    contactEmail: safeString(input?.contactEmail, 320),
    contactPhone: safeString(input?.contactPhone, 60),
    whatsappNumber: safeString(input?.whatsappNumber, 40),
    defaultLanguage: safeString(input?.defaultLanguage, 8),
    availableLanguages: Array.isArray(input?.availableLanguages)
      ? input.availableLanguages.map(String)
      : [],
    maintenanceMode: input?.maintenanceMode === true,
    coursesVisibility: safeString(input?.coursesVisibility, 20),
  });
}

export async function updateSiteContentAction(input: unknown): Promise<SiteMutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return updateSiteContent(input);
}

export async function setNotificationReadAction(
  notificationId: string,
  isRead: boolean,
): Promise<NotificationMutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(notificationId)) return { ok: false, error: "notFound" };
  return setNotificationRead(notificationId, isRead === true);
}

export async function markAllNotificationsReadAction(): Promise<NotificationMutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  return markAllNotificationsRead();
}

export async function deleteNotificationAction(
  notificationId: string,
): Promise<NotificationMutationResult> {
  if (!(await isAdmin())) return { ok: false, error: "unauthorized" };
  if (!isSafeId(notificationId)) return { ok: false, error: "notFound" };
  return deleteNotification(notificationId);
}
