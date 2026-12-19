import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminQuizzesManager } from "@/components/admin/admin-quizzes-manager";
import { listLessonSelectOptions } from "@/lib/data/options";
import { listAdminQuestions } from "@/lib/data/questions";
import { listAdminQuizAttempts, listAdminQuizzes } from "@/lib/data/quizzes";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.quizzes");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminQuizzesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, quizzes, questions, lessons, attempts] = await Promise.all([
    getTranslations("Admin.quizzes"),
    listAdminQuizzes(),
    listAdminQuestions(),
    listLessonSelectOptions(),
    listAdminQuizAttempts({ limit: 100 }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminQuizzesManager
        locale={locale}
        quizzes={quizzes}
        questions={questions.items.map((question) => ({
          id: question.id,
          prompt: question.prompt,
          category: question.category,
          difficulty: question.difficulty,
          isPublished: question.isPublished,
        }))}
        lessons={lessons}
        attempts={attempts}
      />
    </div>
  );
}
