import { CircleQuestionMark, CircleX, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PreviewSection } from "@/components/preview/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export async function ControlsSection() {
  const t = await getTranslations("Preview.controls");
  const common = await getTranslations("Common");

  return (
    <PreviewSection
      id="controls"
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={t("description")}
    >
      <div className="grid gap-5">
        <Card>
          <CardHeader>
            <CardTitle>{t("buttonsTitle")}</CardTitle>
            <CardDescription>{t("buttonsDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button type="button">{t("primary")}</Button>
            <Button type="button" variant="secondary">
              {t("secondary")}
            </Button>
            <Button type="button" variant="outline">
              {t("outline")}
            </Button>
            <Button type="button" variant="ghost">
              {t("ghost")}
            </Button>
            <Button type="button" variant="destructive">
              {t("destructive")}
            </Button>
            <Button type="button" variant="accent">
              {t("accent")}
            </Button>
          </CardContent>
          <CardContent className="flex flex-wrap items-center gap-3 border-t border-border p-5">
            <Button type="button" size="sm">
              {t("small")}
            </Button>
            <Button type="button" size="lg">
              {t("large")}
            </Button>
            <Button type="button" disabled>
              {t("disabled")}
            </Button>
            <Button type="button" variant="outline" size="icon" aria-label={t("iconButton")}>
              <Plus aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("inputsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="preview-name">{t("inputLabel")}</Label>
              <Input
                id="preview-name"
                name="preview-name"
                autoComplete="off"
                placeholder={t("inputPlaceholder")}
                aria-describedby="preview-name-hint"
              />
              <p id="preview-name-hint" className="text-caption text-muted-foreground">
                {t("inputHint")}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="preview-email">{t("inputErrorLabel")}</Label>
              <Input
                id="preview-email"
                name="preview-email"
                type="email"
                dir="ltr"
                autoComplete="off"
                placeholder={t("inputErrorPlaceholder")}
                aria-invalid="true"
                aria-describedby="preview-email-error"
              />
              <p
                id="preview-email-error"
                className="flex items-center gap-1.5 text-caption font-medium text-destructive"
              >
                <CircleX className="size-3.5 shrink-0" aria-hidden="true" />
                {t("inputErrorHint")}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="preview-language">{t("selectLabel")}</Label>
              <Select defaultValue="arabic">
                <SelectTrigger id="preview-language">
                  <SelectValue placeholder={t("selectPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="arabic">{t("selectArabic")}</SelectItem>
                  <SelectItem value="spanish">{t("selectSpanish")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="preview-notes">{t("textareaLabel")}</Label>
              <Textarea
                id="preview-notes"
                name="preview-notes"
                rows={4}
                placeholder={t("textareaPlaceholder")}
                aria-describedby="preview-notes-hint"
              />
              <p id="preview-notes-hint" className="text-caption text-muted-foreground">
                {t("textareaHint")}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("tooltipLabel")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button type="button" variant="outline">
                    <CircleQuestionMark aria-hidden="true" />
                    {t("tooltipTrigger")}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("tooltipContent")}</TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("progressTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex items-center justify-between gap-3 text-small">
                <span className="font-medium text-foreground">{t("progressLabel")}</span>
                <span
                  dir="ltr"
                  className="font-latin text-caption font-semibold text-muted-foreground"
                >
                  {t("progressValue")}
                </span>
              </div>
              <Progress value={64} aria-label={t("progressLabel")} />
              <p className="text-caption text-muted-foreground">{t("progressDescription")}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("skeletonTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div role="status" aria-busy="true" className="flex items-center gap-4">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="grid flex-1 gap-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <span className="sr-only">{common("loading")}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("badgeTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Badge>{t("badges.primary")}</Badge>
              <Badge variant="secondary">{t("badges.secondary")}</Badge>
              <Badge variant="accent">{t("badges.accent")}</Badge>
              <Badge variant="outline">{t("badges.outline")}</Badge>
              <Badge variant="success">{t("badges.success")}</Badge>
              <Badge variant="destructive">{t("badges.destructive")}</Badge>
            </CardContent>
          </Card>
        </div>
      </div>
    </PreviewSection>
  );
}
