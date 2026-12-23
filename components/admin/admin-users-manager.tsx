"use client";

import * as React from "react";
import {
  Ban,
  LoaderCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { setUserAccountStatusAction, setUserRoleAction } from "@/app/actions/admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LtrText } from "@/components/shared/bilingual-text";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRouter } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/format";
import type { AdminUserRoleItem } from "@/lib/services/roles";
import { cn } from "@/lib/utils";

const ERROR_KEYS = {
  unauthorized: "errors.unauthorized",
  notFound: "errors.notFound",
  invalidState: "errors.invalidState",
  unexpected: "errors.unexpected",
} as const;

type ConfirmAction =
  | { kind: "role"; user: AdminUserRoleItem; nextRole: "ADMIN" | "STUDENT" }
  | { kind: "suspend"; user: AdminUserRoleItem }
  | { kind: "reactivate"; user: AdminUserRoleItem };

type AdminUsersManagerProps = {
  locale: string;
  users: AdminUserRoleItem[];
  currentUserId: string;
};

function AdminUsersManager({ locale, users, currentUserId }: AdminUsersManagerProps) {
  const t = useTranslations("Admin.users");
  const statusT = useTranslations("Admin.status");
  const router = useRouter();
  const [confirm, setConfirm] = React.useState<ConfirmAction | null>(null);
  const [pending, setPending] = React.useState<{ id: string; kind: ConfirmAction["kind"] } | null>(
    null,
  );
  const [query, setQuery] = React.useState("");

  const runConfirm = async () => {
    if (!confirm || pending) return;
    const action = confirm;
    setPending({ id: action.user.id, kind: action.kind });
    try {
      const result =
        action.kind === "role"
          ? await setUserRoleAction(action.user.id, action.nextRole)
          : await setUserAccountStatusAction(
              action.user.id,
              action.kind === "suspend" ? "SUSPENDED" : "ACTIVE",
            );

      if (!result.ok) {
        const key = ERROR_KEYS[result.error as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.unexpected;
        toast.error(t(key as never));
        setConfirm(null);
        return;
      }

      toast.success(action.kind === "role" ? t("roleChanged") : t("statusChanged"));
      setConfirm(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setPending(null);
    }
  };

  const roleLabel = (role: "ADMIN" | "STUDENT") =>
    role === "ADMIN" ? t("roles.admin") : t("roles.student");

  const statusLabel = (status: AdminUserRoleItem["status"]) => {
    if (status === "ACTIVE") return statusT("active");
    if (status === "SUSPENDED") return statusT("suspended");
    return statusT("pending");
  };

  const normalizedQuery = query.trim().toLocaleLowerCase(locale === "ar" ? "ar" : locale);
  const filteredUsers = React.useMemo(() => {
    if (!normalizedQuery) return users;
    const lowerLocale = locale === "ar" ? "ar" : locale;
    return users.filter((user) => {
      const roleText = user.role === "ADMIN" ? t("roles.admin") : t("roles.student");
      const statusText =
        user.status === "ACTIVE"
          ? statusT("active")
          : user.status === "SUSPENDED"
            ? statusT("suspended")
            : statusT("pending");
      const haystack = [user.fullName, user.email, user.username ?? "", roleText, statusText]
        .join("\n")
        .toLocaleLowerCase(lowerLocale);
      return haystack.includes(normalizedQuery);
    });
  }, [locale, normalizedQuery, statusT, t, users]);

  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-start gap-2 rounded-lg border border-border bg-surface p-3 text-small text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>{t("selfNotice")}</span>
      </p>

      {users.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <UsersRound className="size-5" />
          </span>
          <p className="text-small text-muted-foreground">{t("empty")}</p>
        </Card>
      ) : (
        <>
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="admin-users-search">{t("searchLabel")}</Label>
              <div className="relative max-w-xl">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="admin-users-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value.slice(0, 120))}
                  placeholder={t("searchPlaceholder")}
                  maxLength={120}
                  className="ps-10 pe-10"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={t("searchClear")}
                    title={t("searchClear")}
                    className="absolute end-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <p className="text-caption text-muted-foreground" role="status">
                {t("resultsCount", { count: filteredUsers.length, total: users.length })}
              </p>
            </div>
          </Card>

          {filteredUsers.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 p-8 text-center">
              <span
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
              >
                <Search className="size-5" />
              </span>
              <p className="text-small text-muted-foreground">{t("noResults")}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => setQuery("")}>
                {t("searchClear")}
              </Button>
            </Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <Table className="min-w-[62rem]">
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">{t("columns.user")}</TableHead>
                      <TableHead scope="col">{t("columns.role")}</TableHead>
                      <TableHead scope="col">{t("columns.status")}</TableHead>
                      <TableHead scope="col">{t("columns.createdAt")}</TableHead>
                      <TableHead scope="col">{t("columns.lastLogin")}</TableHead>
                      <TableHead scope="col" className="text-end">
                        {t("columns.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((user) => {
                      const isSelf = user.id === currentUserId;
                      const roleBusy = pending?.id === user.id && pending.kind === "role";
                      const statusBusy =
                        pending?.id === user.id &&
                        (pending.kind === "suspend" || pending.kind === "reactivate");

                      return (
                        <TableRow key={user.id}>
                          <TableCell className="align-top whitespace-normal">
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-small font-semibold text-foreground">
                                  {user.fullName}
                                </span>
                                {isSelf ? <Badge variant="accent">{t("you")}</Badge> : null}
                              </div>
                              <LtrText
                                lang="en"
                                dir="ltr"
                                className="text-caption break-all text-muted-foreground"
                              >
                                {user.email}
                              </LtrText>
                              {user.username ? (
                                <span className="text-caption text-muted-foreground">
                                  @
                                  <LtrText lang="en" dir="ltr">
                                    {user.username}
                                  </LtrText>
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="align-top">
                            <Badge variant={user.role === "ADMIN" ? "default" : "secondary"}>
                              {user.role === "ADMIN" ? (
                                <ShieldCheck className="size-3.5" aria-hidden="true" />
                              ) : (
                                <UserRound className="size-3.5" aria-hidden="true" />
                              )}
                              {roleLabel(user.role)}
                            </Badge>
                          </TableCell>
                          <TableCell className="align-top">
                            <Badge
                              variant={
                                user.status === "ACTIVE"
                                  ? "success"
                                  : user.status === "PENDING"
                                    ? "warning"
                                    : "destructive"
                              }
                            >
                              {statusLabel(user.status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="align-top text-caption text-muted-foreground">
                            {formatDateTime(user.createdAt, locale)}
                          </TableCell>
                          <TableCell className="align-top text-caption text-muted-foreground">
                            {user.lastLoginAt ? formatDateTime(user.lastLoginAt, locale) : "—"}
                          </TableCell>
                          <TableCell className="align-top">
                            {isSelf ? (
                              <p className="text-end text-caption text-muted-foreground">
                                {t("selfNotice")}
                              </p>
                            ) : (
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={Boolean(pending)}
                                  onClick={() =>
                                    setConfirm({
                                      kind: "role",
                                      user,
                                      nextRole: user.role === "ADMIN" ? "STUDENT" : "ADMIN",
                                    })
                                  }
                                >
                                  {roleBusy ? (
                                    <LoaderCircle
                                      className="size-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : user.role === "ADMIN" ? (
                                    <ShieldOff className="size-3.5" aria-hidden="true" />
                                  ) : (
                                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                                  )}
                                  <span>
                                    {roleBusy
                                      ? t("updatingRole")
                                      : user.role === "ADMIN"
                                        ? t("makeStudent")
                                        : t("makeAdmin")}
                                  </span>
                                </Button>
                                {user.status === "SUSPENDED" ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={Boolean(pending)}
                                    onClick={() => setConfirm({ kind: "reactivate", user })}
                                  >
                                    {statusBusy ? (
                                      <LoaderCircle
                                        className="size-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <RotateCcw className="size-3.5" aria-hidden="true" />
                                    )}
                                    <span>{statusBusy ? t("reactivating") : t("reactivate")}</span>
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                                    disabled={Boolean(pending)}
                                    onClick={() => setConfirm({ kind: "suspend", user })}
                                  >
                                    {statusBusy ? (
                                      <LoaderCircle
                                        className="size-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Ban className="size-3.5" aria-hidden="true" />
                                    )}
                                    <span>{statusBusy ? t("suspending") : t("suspend")}</span>
                                  </Button>
                                )}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </>
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "role"
                ? t("roleConfirmTitle")
                : confirm?.kind === "suspend"
                  ? t("suspendConfirmTitle")
                  : t("reactivateConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "role"
                ? t("roleConfirmDescription", {
                    name: confirm.user.fullName,
                    role: roleLabel(confirm.nextRole),
                  })
                : confirm?.kind === "suspend"
                  ? t("suspendConfirmDescription", { name: confirm.user.fullName })
                  : confirm
                    ? t("reactivateConfirmDescription", { name: confirm.user.fullName })
                    : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(pending)}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={cn(
                confirm?.kind === "suspend"
                  ? buttonVariants({ variant: "destructive" })
                  : buttonVariants({ variant: "default" }),
              )}
              onClick={(event) => {
                event.preventDefault();
                void runConfirm();
              }}
            >
              <button type="button" disabled={Boolean(pending)}>
                {pending ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                <span>
                  {pending
                    ? confirm?.kind === "role"
                      ? t("updatingRole")
                      : confirm?.kind === "suspend"
                        ? t("suspending")
                        : t("reactivating")
                    : t("confirm")}
                </span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AdminUsersManager };
