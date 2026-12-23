"use server";

import { redirect } from "next/navigation";

import { completeLesson, startLesson, submitTestAttempt } from "@/lib/data/learning";
import { resolveLocale } from "@/lib/locale";

export async function startLessonAndOpenAction(formData: FormData) {
  const locale = resolveLocale(formData.get("locale"));
  const slug = String(formData.get("slug") ?? "").slice(0, 120);
  const result = await startLesson(locale, slug);

  if (!result.ok) {
    if (result.error === "unauthorized") {
      redirect(`/${locale}/login`);
    }
    redirect(`/${locale}/student/lessons`);
  }

  redirect(`/${locale}/student/lessons/${encodeURIComponent(slug)}`);
}

export async function completeLessonAction(formData: FormData) {
  const locale = resolveLocale(formData.get("locale"));
  const slug = String(formData.get("slug") ?? "").slice(0, 120);
  const result = await completeLesson(locale, slug);

  if (!result.ok) {
    if (result.error === "unauthorized") {
      redirect(`/${locale}/login`);
    }
    redirect(`/${locale}/student/lessons`);
  }

  redirect(`/${locale}/student/lessons/${encodeURIComponent(slug)}?completed=1`);
}

export type SubmitTestActionResult =
  | { ok: true; attemptId: string }
  | { ok: false, error: "unauthorized" | "notFound" | "incomplete" | "unexpected" };

export async function submitTestAction(input: {
  locale: string;
  slug: string;
  answers: Record<string, string>;
}): Promise<SubmitTestActionResult> {
  const locale = resolveLocale(input?.locale);
  const slug = String(input?.slug ?? "").slice(0, 120);
  const answers = input && input.answers && typeof input.answers === "object" ? input.answers : {};

  if (!slug) {
    return { ok: false, error: "notFound" };
  }

  return submitTestAttempt(locale, slug, answers);
}
