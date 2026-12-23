"use client";

import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type SampleFormValues = {
  name: string;
  email: string;
  goal: string;
  notes: string;
};

export function SampleForm() {
  const t = useTranslations("Preview.forms");

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(2, t("errors.name")),
        email: z
          .string()
          .trim()
          .pipe(z.email(t("errors.email"))),
        goal: z.string().min(1, t("errors.goal")),
        notes: z.string().trim().max(200, t("errors.notes")),
      }),
    [t],
  );

  const form = useForm<SampleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      email: "",
      goal: "",
      notes: "",
    },
  });

  function onSubmit() {
    toast.success(t("successTitle"), { description: t("successBody") });
  }

  return (
    <Card className="max-w-2xl">
      <CardContent className="p-5 sm:p-6">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-5"
            aria-label={t("title")}
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t("nameLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="name"
                      placeholder={t("namePlaceholder")}
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t("emailLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      dir="ltr"
                      inputMode="email"
                      autoComplete="email"
                      placeholder={t("emailPlaceholder")}
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="goal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>{t("goalLabel")}</FormLabel>
                  <Select
                    name={field.name}
                    value={field.value === "" ? undefined : field.value}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger ref={field.ref} aria-required="true">
                        <SelectValue placeholder={t("goalPlaceholder")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="arabic">{t("goalArabic")}</SelectItem>
                      <SelectItem value="spanish">{t("goalSpanish")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("notesLabel")}</FormLabel>
                  <FormControl>
                    <Textarea rows={4} placeholder={t("notesPlaceholder")} {...field} />
                  </FormControl>
                  <FormDescription>{t("notesHint")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-3 border-t border-border pt-5">
              <div className="flex">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? t("submitting") : t("submit")}
                </Button>
              </div>
              <p className="text-caption text-muted-foreground">{t("privacy")}</p>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
