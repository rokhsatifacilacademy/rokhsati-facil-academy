"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

type FaqAccordionProps = {
  items: FaqItem[];
  label: string;
};

function FaqAccordion({ items, label }: FaqAccordionProps) {
  const baseId = React.useId();
  const [openId, setOpenId] = React.useState<string | null>(items[0]?.id ?? null);

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      return;
    }

    const container = event.currentTarget.closest("[data-faq-accordion]");
    const buttons = container?.querySelectorAll<HTMLButtonElement>("[data-faq-trigger]");
    if (!buttons || buttons.length === 0) {
      return;
    }

    event.preventDefault();

    let nextIndex = index;
    if (event.key === "ArrowDown") nextIndex = (index + 1) % buttons.length;
    if (event.key === "ArrowUp") nextIndex = (index - 1 + buttons.length) % buttons.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = buttons.length - 1;

    buttons[nextIndex]?.focus();
  }

  return (
    <div
      role="group"
      aria-label={label}
      data-faq-accordion
      className="rounded-xl border border-border bg-surface p-2"
    >
      <div className="divide-y divide-border">
        {items.map((item, index) => {
          const isOpen = openId === item.id;
          const triggerId = `${baseId}-faq-trigger-${item.id}`;
          const panelId = `${baseId}-faq-panel-${item.id}`;

          return (
            <div key={item.id}>
              <h3>
                <button
                  type="button"
                  id={triggerId}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  data-faq-trigger
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                  className="flex w-full items-center justify-between gap-4 rounded-lg px-4 py-4 text-start text-body font-semibold text-foreground transition-colors hover:bg-muted/60"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
                      isOpen && "rotate-180",
                    )}
                  />
                </button>
              </h3>

              <div
                id={panelId}
                role="region"
                aria-labelledby={triggerId}
                aria-hidden={!isOpen}
                inert={!isOpen}
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="overflow-hidden">
                  <p className="px-4 pb-4 text-small text-muted-foreground">{item.answer}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export { FaqAccordion };
export type { FaqItem };
