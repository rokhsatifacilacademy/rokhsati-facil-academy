"use client";

import { ArrowRight, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { AdminCreateStudentDialog } from "@/components/admin/admin-create-student-dialog";
import { AdminStudentActions } from "@/components/admin/admin-student-actions";
import { LtrText } from "@/components/shared/bilingual-text";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";

export type AdminStudentListRow = {
  id: string;
  fullName: string;
  email: string;
  username: string | null;
  whatsapp: string | null;
  preferredLanguage: "es" | "fr" | "ar";
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
  createdAt: string;
  activatedAt: string | null;
  lastLoginAt: string | null;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  attemptsCount: number;
  quizAttemptsCount: number;
  examAttemptsCount: number;
  bestScorePercent: number | null;
};

type AdminStudentsManagerProps = {
  locale: string;
  students: AdminStudentListRow[];
};

function AdminStudentsManager({ locale, students }: AdminStudentsManagerProps) {
  const t = useTranslations("Admin");

  const statusLabel = {
    ACTIVE: t("status.active"),
    PENDING: t("status.pending"),
    SUSPENDED: t("status.suspended"),
    INACTIVE: t("status.inactive"),
  } as const;

  return (
    <section aria-labelledby="students-list-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="students-list-title" className="text-h2 font-semibold text-foreground">
            {t("dashboard.studentsTitle")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {t("dashboard.studentsDescription")}
          </p>
        </div>
        <AdminCreateStudentDialog />
      </div>

      {students.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <UsersRound className="size-5" />
          </span>
          <p className="text-small text-muted-foreground">{t("dashboard.empty")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {students.map((student) => (
            <li key={student.id}>
              <Card className="p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-body-lg font-semibold text-foreground">
                        {student.fullName}
                      </h3>
                      <Badge
                        variant={
                          student.status === "ACTIVE"
                            ? "success"
                            : student.status === "PENDING"
                              ? "warning"
                              : student.status === "INACTIVE"
                                ? "outline"
                                : "destructive"
                        }
                      >
                        {statusLabel[student.status]}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex flex-col gap-0.5 text-small text-muted-foreground">
                      <LtrText lang="en" dir="ltr" className="break-all">
                        {student.email}
                      </LtrText>
                      {student.username ? (
                        <span className="text-caption">
                          @
                          <LtrText lang="en" dir="ltr">
                            {student.username}
                          </LtrText>
                        </span>
                      ) : null}
                      {student.whatsapp ? (
                        <span className="text-caption">
                          WhatsApp:{" "}
                          <LtrText lang="en" dir="ltr">
                            {student.whatsapp}
                          </LtrText>
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-caption text-muted-foreground">
                      {t("dashboard.createdLabel", {
                        date: formatDate(student.createdAt, locale),
                      })}
                      {student.lastLoginAt
                        ? ` · ${t("dashboard.lastLoginLabel", {
                            date: formatDate(student.lastLoginAt, locale),
                          })}`
                        : ""}
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_auto] sm:items-center xl:shrink-0">
                    <div className="rounded-lg border border-border bg-background p-3">
                      <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                        <span>{t("dashboard.colProgress")}</span>
                        <span>{student.progressPercent}%</span>
                      </div>
                      <Progress
                        value={student.progressPercent}
                        aria-label={`${student.fullName} — ${t("dashboard.colProgress")}`}
                        className="mt-2"
                      />
                      <p className="mt-2 text-caption text-muted-foreground">
                        {t("dashboard.progressLessons", {
                          completed: student.completedLessons,
                          total: student.totalLessons,
                        })}
                        {" · "}
                        {t("dashboard.progressTests", { count: student.attemptsCount })}
                      </p>
                      {student.bestScorePercent !== null ? (
                        <p className="text-caption text-muted-foreground">
                          {t("dashboard.bestScore", { percent: student.bestScorePercent })}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-3">
                      <Link
                        href={`/admin/students/${student.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        <span>{t("dashboard.viewDetail")}</span>
                        <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                      </Link>
                      <AdminStudentActions student={student} />
                    </div>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export { AdminStudentsManager };
