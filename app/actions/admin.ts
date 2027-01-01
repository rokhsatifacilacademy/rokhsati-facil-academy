"use server";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  createCourse,
  createLesson,
  createUnit,
  deleteCourse,
  deleteLesson,
  deleteUnit,
  duplicateLesson,
  removeCourseThumbnail,
  removeLessonVideo,
  reorderCourses,
  reorderLessons,
  reorderUnits,
  setLessonAccess,
  setLessonPublication,
  updateCourse,
  updateLesson,
  updateLessonStructure,
  updateUnit,
  type CourseLanguage,
  type LessonInput,
  type LessonSections,
  type MutationResult,
} from "@/lib/data/academy";
import { listQuestionsForVideo, reorderQuestions } from "@/lib/data/questions";
import {
  createVideo,
  deleteVideo,
  reorderVideos,
  updateVideo,
  type VideoInput,
  type VideoMutationResult,
} from "@/lib/data/video-lessons";
import { resolveLocale } from "@/lib/locale";
import { updateAdminProfile } from "@/lib/services/profile";
import {
  setUserAccountStatus,
  setUserRole,
  type RoleMutationResult,
  type StatusMutationResult,
} from "@/lib/services/roles";
import {
  activateStudent,
  createStudentAccount,
  deactivateStudent,
  deleteStudentAccount,
  reactivateStudent,
  resetStudentPassword,
  suspendStudent,
  updateStudentAccount,
  type CreateStudentResult,
  type DeleteStudentResult,
  type ResetStudentPasswordResult,
  type StudentStatusResult,
  type UpdateStudentResult,
} from "@/lib/services/students";

export type AdminActionError = "unauthorized" | "notFound" | "invalidState" | "unexpected";

const COURSE_LANGUAGES: CourseLanguage[] = ["ar", "es", "fr", "mixed"];

function safeString(value: unknown, max = 6000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function integerOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function isUuidLike(value: string) {
  return value.length >= 8 && value.length <= 80 && /^[A-Za-z0-9_-]+$/.test(value);
}

function sectionsOrUndefined(value: unknown): Partial<LessonSections> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const next: Partial<LessonSections> = {};
  for (const key of ["vocabulary", "vocabTest", "video", "quiz", "exam"] as const) {
    if (typeof raw[key] === "boolean") next[key] = raw[key] === true;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function unitIdOrUndefined(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value === "string" && isUuidLike(value)) return value;
  return undefined;
}

export async function createStudentAction(input: {
  fullName: string;
  email: string;
  username?: string;
  whatsapp?: string;
  preferredLanguage?: string;
}): Promise<CreateStudentResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  return createStudentAccount(admin.id, {
    fullName: String(input?.fullName ?? ""),
    email: String(input?.email ?? ""),
    username: String(input?.username ?? ""),
    whatsapp: String(input?.whatsapp ?? ""),
    preferredLanguage: String(input?.preferredLanguage ?? "es"),
  });
}

export async function updateStudentAction(
  studentId: string,
  input: {
    fullName: string;
    email: string;
    username?: string;
    whatsapp?: string;
    preferredLanguage?: string;
  },
): Promise<UpdateStudentResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }
  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }
  return updateStudentAccount(admin.id, String(studentId), {
    fullName: String(input?.fullName ?? ""),
    email: String(input?.email ?? ""),
    username: String(input?.username ?? ""),
    whatsapp: String(input?.whatsapp ?? ""),
    preferredLanguage: String(input?.preferredLanguage ?? "es"),
  });
}

export async function deactivateStudentAction(studentId: string): Promise<StudentStatusResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }
  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }
  return deactivateStudent(admin.id, String(studentId));
}

export async function deleteStudentAction(studentId: string): Promise<DeleteStudentResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }
  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }
  return deleteStudentAccount(admin.id, String(studentId));
}

export async function activateStudentAction(studentId: string): Promise<StudentStatusResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }

  return activateStudent(admin.id, String(studentId));
}

export async function suspendStudentAction(studentId: string): Promise<StudentStatusResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }

  return suspendStudent(admin.id, String(studentId));
}

export async function reactivateStudentAction(studentId: string): Promise<StudentStatusResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }

  return reactivateStudent(admin.id, String(studentId));
}

export async function resetStudentPasswordAction(
  studentId: string,
): Promise<ResetStudentPasswordResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(studentId))) {
    return { ok: false, error: "notFound" };
  }

  return resetStudentPassword(admin.id, String(studentId));
}

/* -------------------------------------------------------------------------- */
/* Course management                                                          */
/* -------------------------------------------------------------------------- */

export async function createCourseAction(input: {
  title: string;
  description: string;
  language: CourseLanguage;
  sortOrder: number | string;
  isPublished: boolean;
}): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!COURSE_LANGUAGES.includes(input?.language)) {
    return { ok: false, error: "validation" };
  }

  return createCourse({
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    language: input.language,
    sortOrder: integerOrNull(input?.sortOrder) ?? -1,
    isPublished: input?.isPublished === true,
  });
}

export async function updateCourseAction(
  courseId: string,
  input: {
    title: string;
    description: string;
    language: CourseLanguage;
    sortOrder: number | string;
    isPublished: boolean;
  },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(courseId))) {
    return { ok: false, error: "notFound" };
  }

  if (!COURSE_LANGUAGES.includes(input?.language)) {
    return { ok: false, error: "validation" };
  }

  return updateCourse(String(courseId), {
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    language: input.language,
    sortOrder: integerOrNull(input?.sortOrder) ?? -1,
    isPublished: input?.isPublished === true,
  });
}

export async function deleteCourseAction(courseId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(courseId))) {
    return { ok: false, error: "notFound" };
  }

  return deleteCourse(String(courseId));
}

/* -------------------------------------------------------------------------- */
/* Lesson management                                                          */
/* -------------------------------------------------------------------------- */

export async function createLessonAction(input: {
  title: string;
  description: string;
  courseId: string;
  unitId?: string | null;
  lessonOrder: number | string;
  durationSeconds: number | string | null;
  isFree: boolean;
  isPublished: boolean;
  sections?: Partial<LessonSections>;
}): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  return createLesson({
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    courseId: safeString(input?.courseId, 90),
    unitId: unitIdOrUndefined(input?.unitId) ?? null,
    lessonOrder: integerOrNull(input?.lessonOrder) ?? -1,
    durationSeconds:
      input?.durationSeconds === null || input?.durationSeconds === ""
        ? null
        : (integerOrNull(input?.durationSeconds) ?? -1),
    isFree: input?.isFree === true,
    isPublished: input?.isPublished === true,
    sections: sectionsOrUndefined(input?.sections),
  });
}

export async function updateLessonAction(
  lessonId: string,
  input: {
    title: string;
    description: string;
    courseId: string;
    unitId?: string | null;
    lessonOrder: number | string;
    durationSeconds: number | string | null;
    isFree: boolean;
    isPublished: boolean;
    sections?: Partial<LessonSections>;
  },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(lessonId))) {
    return { ok: false, error: "notFound" };
  }

  const lesson: LessonInput = {
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    courseId: safeString(input?.courseId, 90),
    unitId: unitIdOrUndefined(input?.unitId),
    lessonOrder: integerOrNull(input?.lessonOrder) ?? -1,
    durationSeconds:
      input?.durationSeconds === null || input?.durationSeconds === ""
        ? null
        : (integerOrNull(input?.durationSeconds) ?? -1),
    isFree: input?.isFree === true,
    isPublished: input?.isPublished === true,
    sections: sectionsOrUndefined(input?.sections),
  };

  return updateLesson(String(lessonId), lesson);
}

export async function setLessonAccessAction(
  lessonId: string,
  isFree: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(lessonId))) {
    return { ok: false, error: "notFound" };
  }

  return setLessonAccess(String(lessonId), isFree === true);
}

export async function setLessonPublicationAction(
  lessonId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(lessonId))) {
    return { ok: false, error: "notFound" };
  }

  return setLessonPublication(String(lessonId), isPublished === true);
}

export async function deleteLessonAction(lessonId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuidLike(String(lessonId))) {
    return { ok: false, error: "notFound" };
  }

  return deleteLesson(String(lessonId));
}

/* -------------------------------------------------------------------------- */
/* Video management                                                           */
/* -------------------------------------------------------------------------- */

function sanitizeVideoInput(input: VideoInput): VideoInput {
  return {
    title: typeof input?.title === "string" ? input.title.trim().slice(0, 160) : "",
    description: typeof input?.description === "string" ? input.description.trim().slice(0, 2000) : "",
    videoStoragePath: typeof input?.videoStoragePath === "string" ? input.videoStoragePath : null,
    videoMimeType:
      input?.videoMimeType === "video/mp4" || input?.videoMimeType === "video/webm"
        ? input.videoMimeType
        : null,
    durationSeconds:
      input?.durationSeconds === null || input?.durationSeconds === undefined
        ? null
        : integerOrNull(input.durationSeconds),
    position: integerOrNull(input?.position) ?? 0,
    isActive: input?.isActive === true,
    passingScore: integerOrNull(input?.passingScore) ?? 70,
  };
}

export async function createVideoAction(
  lessonId: string,
  input: VideoInput,
): Promise<VideoMutationResult<{ id: string }>> {
  if (!(await getActiveAdmin())) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(lessonId))) return { ok: false, error: "notFound" };
  return createVideo(String(lessonId), sanitizeVideoInput(input));
}

export async function updateVideoAction(
  videoId: string,
  input: VideoInput,
): Promise<VideoMutationResult> {
  if (!(await getActiveAdmin())) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(videoId))) return { ok: false, error: "notFound" };
  return updateVideo(String(videoId), sanitizeVideoInput(input));
}

export async function deleteVideoAction(videoId: string): Promise<VideoMutationResult> {
  if (!(await getActiveAdmin())) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(videoId))) return { ok: false, error: "notFound" };
  return deleteVideo(String(videoId));
}

export async function reorderVideosAction(
  lessonId: string,
  orderedVideoIds: string[],
): Promise<{ ok: true } | { ok: false, error: "unauthorized" | "notFound" | "validation" | "unexpected" }> {
  if (!(await getActiveAdmin())) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(lessonId))) return { ok: false, error: "notFound" };
  return reorderVideos(String(lessonId), orderedVideoIds.map(String));
}

/* -------------------------------------------------------------------------- */
/* Question video association & ordering                                      */
/* -------------------------------------------------------------------------- */

export async function reorderQuestionsAction(
  videoId: string,
  orderedQuestionIds: string[],
): Promise<{ ok: true } | { ok: false, error: "unauthorized" | "notFound" | "validation" | "unexpected" }> {
  if (!(await getActiveAdmin())) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(videoId))) return { ok: false, error: "notFound" };
  return reorderQuestions(String(videoId), orderedQuestionIds.map(String));
}

/* -------------------------------------------------------------------------- */
/* Roles & account status                                                     */
/* -------------------------------------------------------------------------- */

export async function setUserRoleAction(
  targetUserId: string,
  nextRole: "ADMIN" | "STUDENT",
): Promise<RoleMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (nextRole !== "ADMIN" && nextRole !== "STUDENT") {
    return { ok: false, error: "notFound" };
  }

  return setUserRole(String(targetUserId), nextRole);
}

export async function setUserAccountStatusAction(
  targetUserId: string,
  nextStatus: "ACTIVE" | "SUSPENDED",
): Promise<StatusMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (nextStatus !== "ACTIVE" && nextStatus !== "SUSPENDED") {
    return { ok: false, error: "notFound" };
  }

  return setUserAccountStatus(String(targetUserId), nextStatus);
}

/* -------------------------------------------------------------------------- */
/* Units, structure, reordering & media cleanup                               */
/* -------------------------------------------------------------------------- */

export async function createUnitAction(input: {
  courseId: string;
  title: string;
  description: string;
  sortOrder: number | string;
  isPublished: boolean;
}): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  return createUnit({
    courseId: safeString(input?.courseId, 90),
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    sortOrder: integerOrNull(input?.sortOrder) ?? 0,
    isPublished: input?.isPublished === true,
  });
}

export async function updateUnitAction(
  unitId: string,
  input: {
    courseId: string;
    title: string;
    description: string;
    sortOrder: number | string;
    isPublished: boolean;
  },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(unitId))) return { ok: false, error: "notFound" };
  return updateUnit(String(unitId), {
    courseId: safeString(input?.courseId, 90),
    title: safeString(input?.title, 200),
    description: safeString(input?.description, 5200),
    sortOrder: integerOrNull(input?.sortOrder) ?? 0,
    isPublished: input?.isPublished === true,
  });
}

export async function deleteUnitAction(unitId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(unitId))) return { ok: false, error: "notFound" };
  return deleteUnit(String(unitId));
}

export async function reorderUnitsAction(
  courseId: string,
  orderedIds: string[],
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(courseId)) || !Array.isArray(orderedIds)) {
    return { ok: false, error: "validation" };
  }
  return reorderUnits(String(courseId), orderedIds.map(String));
}

export async function reorderCoursesAction(orderedIds: string[]): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!Array.isArray(orderedIds)) return { ok: false, error: "validation" };
  return reorderCourses(orderedIds.map(String));
}

export async function reorderLessonsAction(
  courseId: string,
  orderedIds: string[],
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(courseId)) || !Array.isArray(orderedIds)) {
    return { ok: false, error: "validation" };
  }
  return reorderLessons(String(courseId), orderedIds.map(String));
}

export async function updateLessonStructureAction(
  lessonId: string,
  input: { unitId?: string | null; sections?: Partial<LessonSections> },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(lessonId))) return { ok: false, error: "notFound" };
  return updateLessonStructure(String(lessonId), {
    unitId: unitIdOrUndefined(input?.unitId),
    sections: sectionsOrUndefined(input?.sections),
  });
}

export async function removeLessonVideoAction(
  lessonId: string,
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(lessonId))) return { ok: false, error: "notFound" };
  return removeLessonVideo(String(lessonId));
}

export async function duplicateLessonAction(
  lessonId: string,
  locale?: string,
): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(lessonId))) return { ok: false, error: "notFound" };
  return duplicateLesson(String(lessonId), resolveLocale(locale));
}

export async function removeCourseThumbnailAction(courseId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuidLike(String(courseId))) return { ok: false, error: "notFound" };
  return removeCourseThumbnail(String(courseId));
}

/* -------------------------------------------------------------------------- */
/* Admin profile                                                              */
/* -------------------------------------------------------------------------- */

export async function updateAdminProfileAction(input: {
  fullName: string;
  username?: string;
  preferredLanguage: string;
}) {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false as const, error: "unauthorized" as const };
  return updateAdminProfile(admin.id, {
    fullName: safeString(input?.fullName, 120),
    username: safeString(input?.username, 30),
    preferredLanguage: safeString(input?.preferredLanguage, 8),
  });
}
