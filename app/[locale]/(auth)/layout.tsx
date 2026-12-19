import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/layout/brand-mark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const brand = await getTranslations("Brand");

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border bg-surface">
        <div className="container-page flex h-16 items-center gap-3">
          <BrandMark name={brand("name")} descriptor={brand("descriptor")} compact />
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <LocaleSwitcher />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-12 outline-none sm:px-6"
      >
        {children}
      </main>
    </div>
  );
}
