import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import { getServiceClient, throwIfError } from "@/lib/supabase/data";

export type LessonSelectOption = {
  id: string;
  title: string;
  courseTitle: string;
};

/** Lightweight lesson list for admin selects (vocabulary, questions, quizzes). */
export async function listLessonSelectOptions(): Promise<LessonSelectOption[]> {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }

  const client = getServiceClient();
  const [{ data: courses, error: coursesError }, { data: lessons, error: lessonsError }] =
    await Promise.all([
      client.from("courses").select("id, title, sort_order, created_at"),
      client.from("lessons").select("id, course_id, title, lesson_order, created_at"),
    ]);
  throwIfError(coursesError, "Failed to load courses");
  throwIfError(lessonsError, "Failed to load lessons");

  const courseById = new Map(
    ((courses ?? []) as Array<{
      id: string;
      title: string;
      sort_order: number;
      created_at: string;
    }>).map((course) => [course.id, course]),
  );

  const rows = ((lessons ?? []) as Array<{
    id: string;
    course_id: string;
    title: string;
    lesson_order: number;
    created_at: string;
  }>)
    .filter((lesson) => courseById.has(lesson.course_id))
    .sort((a, b) => {
      const courseA = courseById.get(a.course_id)!;
      const courseB = courseById.get(b.course_id)!;
      return (
        courseA.sort_order - courseB.sort_order ||
        courseA.created_at.localeCompare(courseB.created_at) ||
        a.lesson_order - b.lesson_order ||
        a.created_at.localeCompare(b.created_at)
      );
    })
    .slice(0, 1000);

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    courseTitle: courseById.get(row.course_id)!.title,
  }));
}
