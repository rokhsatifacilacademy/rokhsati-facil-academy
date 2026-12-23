"use client";

import * as React from "react";
import {
  Ban,
  CircleAlert,
  KeyRound,
  LoaderCircle,
  PlayCircle,
  RotateCcw,
  Trash2,
  UserMinus,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  activateStudentAction,
  deactivateStudentAction,
  deleteStudentAction,
  reactivateStudentAction,
  resetStudentPasswordAction,
  suspendStudentAction,
} from "@/app/actions/admin";
import { AdminStudentEditDialog, type EditableStudent } from "@/components/admin/admin-student-edit-dialog";
import { TempPasswordPanel } from "@/components/admin/temp-password-panel";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";

type AdminActionKind =
  | "activate"
  | "suspend"
  | "reactivate"
  | "deactivate"
  | "resetPassword"
  | "delete";

type AdminStudentActionsProps = {
  student: EditableStudent & {
    status: "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
  };
};

const CONFIRM_KEYS = {
  activate: {
    title: "activateConfirmTitle",
    description: "activateConfirmDescription",
    action: "activate",
    pending: "activating",
    success: "activatedSuccess",
  },
  suspend: {
    title: "suspendConfirmTitle",
    description: "suspendConfirmDescription",
    action: "suspend",
    pending: "suspending",
    success: "suspendedSuccess",
    destructive: true,
  },
  reactivate: {
    title: "reactivateConfirmTitle",
    description: "reactivateConfirmDescription",
    action: "reactivate",
    pending: "reactivating",
    success: "reactivatedSuccess",
  },
  deactivate: {
    title: "deactivateConfirmTitle",
    description: "deactivateConfirmDescription",
    action: "deactivate",
    pending: "deactivating",
    success: "deactivatedSuccess",
    destructive: true,
  },
  resetPassword: {
    title: "resetConfirmTitle",
    description: "resetConfirmDescription",
    action: "resetPassword",
    pending: "resetting",
    success: "resetSuccess",
    destructive: true,
  },
  delete: {
    title: "deleteConfirmTitle",
    description: "deleteConfirmDescription",
    action: "delete",
    pending: "deleting",
    success: "deletedSuccess",
    destructive: true,
  },
} as const satisfies Record<
  AdminActionKind,
  {
    title: string;
    description: string;
    action: string;
    pending: string;
    success: string;
    destructive?: boolean;
  }
>;

function AdminStudentActions({ student }: AdminStudentActionsProps) {
  const t = useTranslations("Admin.actions");
  const router = useRouter();
  const [confirmKind, setConfirmKind] = React.useState<AdminActionKind | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [tempPassword, setTempPassword] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const primaryKind: AdminActionKind =
    student.status === "PENDING"
      ? "activate"
      : student.status === "ACTIVE"
        ? "suspend"
        : "reactivate";

  const canDeactivate = student.status !== "INACTIVE";

  const runAction = (kind: AdminActionKind) => {
    setError(null);
    startTransition(async () => {
      try {
        if (kind === "resetPassword") {
          const result = await resetStudentPasswordAction(student.id);
          if (!result.ok) {
            setError(t(`errors.${result.error}`));
            return;
          }
          setConfirmKind(null);
          setTempPassword(result.tempPassword);
          toast.success(t("resetSuccess"));
          router.refresh();
          return;
        }

        if (kind === "delete") {
          const result = await deleteStudentAction(student.id);
          if (!result.ok) {
            setError(t(`errors.${result.error}`));
            return;
          }
          setConfirmKind(null);
          toast.success(t("deletedSuccess"));
          router.push("/admin/students");
          router.refresh();
          return;
        }

        const result =
          kind === "activate"
            ? await activateStudentAction(student.id)
            : kind === "suspend"
              ? await suspendStudentAction(student.id)
              : kind === "deactivate"
                ? await deactivateStudentAction(student.id)
                : await reactivateStudentAction(student.id);

        if (!result.ok) {
          setError(t(`errors.${result.error}`));
          return;
        }

        setConfirmKind(null);
        toast.success(t(CONFIRM_KEYS[kind].success));
        router.refresh();
      } catch (caught) {
        unstable_rethrow(caught);
        setError(t("errors.unexpected"));
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={student.status === "ACTIVE" ? "outline" : "default"}
          onClick={() => setConfirmKind(primaryKind)}
          disabled={isPending}
        >
          {primaryKind === "activate" ? (
            <PlayCircle aria-hidden="true" />
          ) : primaryKind === "suspend" ? (
            <Ban aria-hidden="true" />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}
          <span>{t(primaryKind)}</span>
        </Button>
        {canDeactivate && primaryKind !== "suspend" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setConfirmKind("deactivate")}
            disabled={isPending}
          >
            <UserMinus aria-hidden="true" />
            <span>{t("deactivate")}</span>
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setConfirmKind("resetPassword")}
          disabled={isPending}
        >
          <KeyRound aria-hidden="true" />
          <span>{t("resetPassword")}</span>
        </Button>
        <AdminStudentEditDialog student={student} />
        <Button
          type="button"
          size="sm"
          variant="destructive-outline"
          onClick={() => setConfirmKind("delete")}
          disabled={isPending}
        >
          <Trash2 aria-hidden="true" />
          <span>{t("delete")}</span>
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive-border bg-destructive-soft p-2.5 text-caption text-destructive"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      <AlertDialog
        open={confirmKind !== null}
        onOpenChange={(open) => {
          if (!open && !isPending) {
            setConfirmKind(null);
            setError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmKind
                ? t(CONFIRM_KEYS[confirmKind].title, { name: student.fullName })
                : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmKind
                ? t(CONFIRM_KEYS[confirmKind].description, { name: student.fullName })
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmKind(null)}
              disabled={isPending}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant={
                confirmKind && "destructive" in CONFIRM_KEYS[confirmKind]
                  ? "destructive"
                  : "default"
              }
              onClick={() => confirmKind && runAction(confirmKind)}
              disabled={isPending}
              aria-busy={isPending}
            >
              {isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
              <span>
                {confirmKind
                  ? isPending
                    ? t(CONFIRM_KEYS[confirmKind].pending)
                    : t(CONFIRM_KEYS[confirmKind].action)
                  : ""}
              </span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={tempPassword !== null}
        onOpenChange={(open) => {
          if (!open) setTempPassword(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("resetDialogTitle", { name: student.fullName })}</DialogTitle>
            <DialogDescription>{t("resetDialogDescription")}</DialogDescription>
          </DialogHeader>
          {tempPassword ? (
            <TempPasswordPanel tempPassword={tempPassword} onDone={() => setTempPassword(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { AdminStudentActions };
