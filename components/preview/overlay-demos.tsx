"use client";

import { useState } from "react";
import {
  Bell,
  CircleCheck,
  CircleQuestionMark,
  CircleX,
  Info,
  LockKeyhole,
  SlidersHorizontal,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function OverlayDemos() {
  const t = useTranslations("Preview.overlays");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const showInfoToast = () => {
    toast(t("toastInfoTitle"), { description: t("toastInfoBody") });
  };

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dialogTitle")}</CardTitle>
            <CardDescription>{t("dialogDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button type="button">{t("dialogTrigger")}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("dialogHeading")}</DialogTitle>
                  <DialogDescription>{t("dialogBody")}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      {t("dialogClose")}
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("confirmTitle")}</CardTitle>
            <CardDescription>{t("confirmDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline">
                  {t("confirmTrigger")}
                </Button>
              }
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title={t("confirmHeading")}
              description={t("confirmBody")}
              confirmLabel={t("confirmAction")}
              cancelLabel={t("confirmCancel")}
              onConfirm={() => toast.success(t("confirmToast"))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dropdownTitle")}</CardTitle>
            <CardDescription>{t("dropdownDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline">
                  {t("dropdownTrigger")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-56">
                <DropdownMenuLabel>{t("dropdownHeading")}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => setDialogOpen(true)}>
                  <CircleQuestionMark aria-hidden="true" />
                  {t("dropdownDialog")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={showInfoToast}>
                  <Bell aria-hidden="true" />
                  {t("dropdownToast")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a href="#controls">
                    <SlidersHorizontal aria-hidden="true" />
                    {t("dropdownAnchor")}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem disabled>
                  <LockKeyhole aria-hidden="true" />
                  {t("dropdownDisabled")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("toastTitle")}</CardTitle>
            <CardDescription>{t("toastDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                toast.success(t("toastSuccessTitle"), {
                  description: t("toastSuccessBody"),
                })
              }
            >
              <CircleCheck aria-hidden="true" />
              {t("toastSuccess")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                toast.error(t("toastErrorTitle"), {
                  description: t("toastErrorBody"),
                })
              }
            >
              <CircleX aria-hidden="true" />
              {t("toastError")}
            </Button>
            <Button type="button" variant="outline" onClick={showInfoToast}>
              <Info aria-hidden="true" />
              {t("toastInfo")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
