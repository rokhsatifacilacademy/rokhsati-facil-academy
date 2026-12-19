import Image from "next/image";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  name: string;
  descriptor: string;
  className?: string;
  compact?: boolean;
};

function BrandMark({ name, descriptor, className, compact = false }: BrandMarkProps) {
  const logoText = "RF";
  const accessibleName = compact ? `${logoText} ${name}` : `${logoText} ${name} ${descriptor}`;

  return (
    <Link
      href="/"
      aria-label={accessibleName}
      className={cn("flex min-w-0 items-center gap-2.5 rounded-md", className)}
    >
      <Image
        src="/brand/09-app-icon-white.png"
        alt=""
        width={36}
        height={36}
        loading="eager"
        aria-hidden="true"
        className="size-9 shrink-0 rounded-lg"
      />{" "}
      <span className="flex min-w-0 flex-col">
        <span
          lang="es"
          dir="ltr"
          className="truncate font-latin text-small leading-tight font-semibold tracking-tight text-foreground"
        >
          {name}
        </span>{" "}
        {compact ? null : (
          <span className="truncate text-caption leading-tight text-muted-foreground">
            {descriptor}
          </span>
        )}
      </span>
    </Link>
  );
}

export { BrandMark };
