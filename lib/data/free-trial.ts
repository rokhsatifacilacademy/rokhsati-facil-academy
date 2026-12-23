import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  getPublishedCatalog,
  listAdminLessons,
  type AdminLesson,
  type CatalogLesson,
} from "@/lib/data/academy";

export type FreeTrialOverview = {
  freeLessons: AdminLesson[];
  lockedLessons: AdminLesson[];
  publicFreeLessons: CatalogLesson[];
};

/**
 * Free-trial management reads: which lessons are currently free, which are
 * locked, and the publicly visible subset (published courses + published
 * lessons with a verified video).
 */
export async function getFreeTrialOverview(): Promise<FreeTrialOverview> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");

  const lessons = await listAdminLessons();
  const freeLessons = lessons.filter((lesson) => lesson.isFree);
  const lockedLessons = lessons.filter((lesson) => !lesson.isFree);

  const catalog = await getPublishedCatalog();
  const publicFreeLessons = catalog.courses.flatMap((course) =>
    course.lessons.filter((lesson) => lesson.isFree),
  );

  return { freeLessons, lockedLessons, publicFreeLessons };
}

export async function getFreeTrialCounts() {
  const lessons = await listAdminLessons();
  const freeCount = lessons.filter((lesson) => lesson.isFree).length;
  return { total: lessons.length, free: freeCount, locked: lessons.length - freeCount };
}

export async function getFreeTrialCountsSync() {
  return getFreeTrialCounts();
}

export async function getFreeTrialCountsAsync() {
  return getFreeTrialCounts();
}

export async function getFreeTrialLessons() {
  const lessons = await listAdminLessons();
  return lessons.filter((lesson) => lesson.isFree);
}
