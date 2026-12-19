"use client";

import * as React from "react";
import {
  Activity,
  Bell,
  BellOff,
  CheckCheck,
  CircleAlert,
  Clock3,
  GraduationCap,
  Info,
  LoaderCircle,
  Mail,
  MailOpen,
  Search,
  Settings,
  Trash2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  setNotificationReadAction,
} from "@/app/actions/admin-content";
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
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminNotification, AdminNotificationType } from "@/lib/data/notifications";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type NotificationsManagerProps = {
  locale: string;
  notifications: AdminNotification[];
};

const TYPE_ICONS: Record<AdminNotificationType, LucideIcon> = {
  registration: UserPlus,
  pending: Clock3,
  activity: Activity,
  system: Settings,
  exam: GraduationCap,
};

const TYPES: AdminNotificationType[] = [
  "registration",
  "pending",
  "activity",
  "system",
  "exam",
];

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "notFound") return "errors.notFound";
  return "errors.unexpected";
}

function notificationEntityHref(notification: AdminNotification): string | null {
  const { entityType, entityId } = notification;
  if (!entityType) return null;
  const safeId = entityId && /^[A-Za-z0-9_-]{8,80}$/.test(entityId) ? entityId : null;
  if ((entityType === "student" || entityType === "user") && safeId) {
    return `/admin/students/${safeId}`;
  }
  if (entityType === "lesson" && safeId) return `/admin/lessons/${safeId}`;
  if (entityType === "course") return "/admin/courses";
  if (entityType === "question") return "/admin/questions";
  if (entityType === "quiz") return "/admin/quizzes";
  if (entityType === "simulation") return "/admin/simulator";
  if (entityType === "settings") return "/admin/settings";
  if (entityType === "content" || entityType === "site_content") return "/admin/content";
  if (entityType === "free_trial") return "/admin/free-trial";
  return null;
}

function AdminNotificationsManager({ locale, notifications }: NotificationsManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [typeFilter, setTypeFilter] = React.useState<"" | AdminNotificationType>("");
  const [readFilter, setReadFilter] = React.useState<"" | "unread" | "read">("");
  const [query, setQuery] = React.useState("");
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminNotification | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const unreadCount = React.useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications],
  );

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return notifications.filter((item) => {
      if (typeFilter && item.type !== typeFilter) return false;
      if (readFilter === "unread" && item.isRead) return false;
      if (readFilter === "read" && !item.isRead) return false;
      if (!needle) return true;
      return `${item.title} ${item.message}`.toLowerCase().includes(needle);
    });
  }, [notifications, typeFilter, readFilter, query]);

  const hasFilters = Boolean(typeFilter || readFilter || query.trim());

  const toggleRead = async (notification: AdminNotification) => {
    if (pendingId) return;
    setPendingId(notification.id);
    try {
      const result = await setNotificationReadAction(notification.id, !notification.isRead);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setPendingId(null);
    }
  };

  const markAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const result = await markAllNotificationsReadAction();
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("notifications.markAllSuccess"));
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setMarkingAll(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteNotificationAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("notifications.deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const typeLabel = (type: AdminNotificationType) =>
    t(`notifications.types.${type}` as never);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={unreadCount > 0 ? "default" : "outline"}>
            {t("notifications.unreadCount", { count: unreadCount })}
          </Badge>
          <Badge variant="outline">
            {t("notifications.totalCount", { count: notifications.length })}
          </Badge>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void markAllRead()}
          disabled={markingAll || unreadCount === 0}
        >
          <CheckCheck aria-hidden="true" />
          <span>{markingAll ? t("notifications.markingAll") : t("notifications.markAll")}</span>
        </Button>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="notification-search">{t("notifications.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="notification-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("notifications.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="notification-type">{t("notifications.typeFilterLabel")}</Label>
            <select
              id="notification-type"
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(event.target.value as "" | AdminNotificationType)
              }
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("notifications.allTypes")}</option>
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {typeLabel(type)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="notification-read">{t("notifications.readFilterLabel")}</Label>
            <select
              id="notification-read"
              value={readFilter}
              onChange={(event) =>
                setReadFilter(event.target.value as "" | "unread" | "read")
              }
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("notifications.allReadStates")}</option>
              <option value="unread">{t("notifications.unreadOnly")}</option>
              <option value="read">{t("notifications.readOnly")}</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-caption text-muted-foreground" role="status">
            <Bell className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {hasFilters
                ? t("notifications.resultsFiltered", { count: filtered.length })
                : t("notifications.resultsCount", { count: filtered.length })}
            </span>
          </p>
          {hasFilters ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setTypeFilter("");
                setReadFilter("");
              }}
            >
              {t("notifications.clearFilters")}
            </Button>
          ) : null}
        </div>
      </Card>

      {notifications.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <BellOff className="size-5" />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">
            {t("notifications.emptyTitle")}
          </h2>
          <p className="max-w-md text-small text-muted-foreground">
            {t("notifications.emptyBody")}
          </p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-small text-muted-foreground">{t("notifications.emptyFiltered")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((notification) => {
            const Icon = TYPE_ICONS[notification.type] ?? Info;
            const busy = pendingId === notification.id;
            const href = notificationEntityHref(notification);
            return (
              <li key={notification.id}>
                <Card
                  className={cn(
                    "p-4 sm:p-5",
                    !notification.isRead ? "border-primary/30 bg-secondary/30" : undefined,
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg",
                        notification.isRead
                          ? "bg-muted text-muted-foreground"
                          : "bg-secondary text-primary",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-small font-semibold text-foreground">
                          {notification.title}
                        </p>
                        {!notification.isRead ? (
                          <span className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-caption font-semibold text-accent-foreground">
                            {t("notifications.unreadBadge")}
                          </span>
                        ) : null}
                        <Badge variant="outline">{typeLabel(notification.type)}</Badge>
                      </div>
                      {notification.message ? (
                        <p className="mt-1 text-small text-muted-foreground">
                          {notification.message}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-caption text-muted-foreground">
                        <span>{formatDateTime(notification.createdAt, locale)}</span>
                        {href ? (
                          <Link
                            href={href}
                            className="font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {t("notifications.openRelated")}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void toggleRead(notification)}
                      >
                        {notification.isRead ? (
                          <Mail className="size-3.5" aria-hidden="true" />
                        ) : (
                          <MailOpen className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {notification.isRead
                            ? t("notifications.markUnread")
                            : t("notifications.markRead")}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => setDeleteTarget(notification)}
                        aria-label={t("notifications.delete")}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("notifications.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("notifications.deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground">
                  {deleteTarget.title}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={cn(buttonVariants({ variant: "destructive" }))}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              <button type="button" disabled={deleting}>
                {deleting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-4" aria-hidden="true" />
                )}
                <span>{deleting ? t("common.deleting") : t("common.delete")}</span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AdminNotificationsManager };
