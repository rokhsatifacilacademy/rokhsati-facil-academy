import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

async function NotFoundView() {
  const t = await getTranslations("NotFound");

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-4 py-16 outline-none"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-8 text-center">
        <p className="font-latin text-overline font-semibold text-muted-foreground uppercase">
          {t("code")}
        </p>
        <h1 className="mt-3 text-h2 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-2 text-body text-muted-foreground">{t("description")}</p>
        <div className="mt-6 flex justify-center">
          <Link href="/" className={buttonVariants()}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("backHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}

export { NotFoundView };
