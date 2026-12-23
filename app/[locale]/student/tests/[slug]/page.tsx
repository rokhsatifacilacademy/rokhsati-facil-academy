import type { Metadata } from "next";
import { ArrowLeft, Clock3, Info } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { TestRunner } from "@/components/student/test-runner";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getStudentTestDetail } from "@/lib/data/learning";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.tests");
  return {
    title: t("title"),
    description: t("description"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentTestPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const t = await getTranslations("Student.tests");
  const detail = await getStudentTestDetail(locale, slug);

  if (!detail) {
    notFound();
  }

  const { test, questions } = detail;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/student/tests"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("backToTests")}</span>
        </Link>
      </div>

      <header className="max-w-3xl">
        <Badge variant={test.kind === "MOCK_EXAM" ? "accent" : "secondary"}>
          {test.kind === "MOCK_EXAM" ? t("mockExam") : t("practice")}
        </Badge>
        <h1 className="mt-3 text-h1 font-semibold text-foreground">{test.title}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{test.description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-small text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Clock3 className="size-4" aria-hidden="true" />
            {t("questionsCount", { count: test.questionCount })}
          </span>
          <span className="flex items-start gap-1.5">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("academicNote")}</span>
          </span>
        </div>
      </header>

      <div className="max-w-3xl">
        <TestRunner locale={locale} slug={test.slug} questions={questions} />
      </div>
    </div>
  );
}
