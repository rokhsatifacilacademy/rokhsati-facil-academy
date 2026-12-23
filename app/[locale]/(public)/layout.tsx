import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";

export const instant = false;

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 text-center outline-none">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
