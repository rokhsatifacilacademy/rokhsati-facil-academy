import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import StudentDashboard from "@/components/student/student-dashboard";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.meta");

  return {
    title: t("dashboard"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return <StudentDashboard locale={locale} nextPath={`/${locale}/student`} />;
}
