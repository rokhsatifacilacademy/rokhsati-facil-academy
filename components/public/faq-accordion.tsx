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
      className="max-w-3xl mx-auto space-y-3"
    >
      {items.map((item, index) => {
        const isOpen = openId === item.id;
        const triggerId = `${baseId}-faq-trigger-${item.id}`;
        const panelId = `${baseId}-faq-panel-${item.id}`;

        return (
          <div key={item.id}>
            <div className="rounded-xl border border-brand-border-hairline bg-brand-surface-white shadow-xs">
              <button
                type="button"
                id={triggerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                data-faq-trigger
                onClick={() => setOpenId(isOpen ? null : item.id)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                className={cn(
                  "flex w-full items-center justify-between gap-4 rounded-xl border-b border-brand-border-hairline bg-brand-surface-white p-5 text-start text-body font-semibold text-brand-navy-deep transition-colors hover:bg-brand-section-tint",
                  isOpen ? "border-b-0 rounded-b-none" : null,
                )}
              >
                <span>{item.question}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-brand-navy-deep transition-transform duration-300 motion-reduce:transition-none",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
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
                  <p className="px-5 pb-5 text-small text-brand-text-muted-slate">
                    {item.answer}
                  </p>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { FaqAccordion };
export type { FaqItem };
