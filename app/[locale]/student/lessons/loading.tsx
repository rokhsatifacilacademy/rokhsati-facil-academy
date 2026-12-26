import { Card } from "@/components/ui/card";

export default function StudentLessonsLoading() {
  return (
    <div className="flex flex-col gap-8 animate-pulse" aria-busy="true">
      <header className="max-w-3xl space-y-3">
        <div className="h-4 w-28 rounded bg-muted" />
        <div className="h-9 w-56 rounded bg-muted" />
        <div className="h-5 w-80 max-w-full rounded bg-muted" />
      </header>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-lg bg-muted" />
            <div className="space-y-2">
              <div className="h-4 w-32 rounded bg-muted" />
              <div className="h-4 w-44 rounded bg-muted" />
            </div>
          </div>
          <div className="w-full md:max-w-sm space-y-2">
            <div className="h-4 w-full rounded bg-muted" />
            <div className="h-2 w-full rounded bg-muted" />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-border bg-surface p-5 sm:p-6 space-y-3">
          <div className="h-4 w-24 rounded bg-muted" />
          <div className="h-6 w-64 rounded bg-muted" />
          <div className="h-4 w-96 max-w-full rounded bg-muted" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 3 }, (_, idx) => (
            <div key={idx} className="p-5 sm:p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="hidden sm:block h-16 w-28 rounded-lg bg-muted shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-5 w-52 max-w-full rounded bg-muted" />
                  <div className="h-4 w-72 max-w-full rounded bg-muted" />
                </div>
              </div>
              <div className="h-9 w-28 rounded-md bg-muted shrink-0" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
