import StudentShell from "@/components/student/student-shell";

export const instant = false;

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return (
    <StudentShell locale={locale} nextPath={`/${locale}/dashboard`}>
      {children}
    </StudentShell>
  );
}
