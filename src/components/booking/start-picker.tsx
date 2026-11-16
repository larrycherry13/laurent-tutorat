"use client";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/** A start time to pick, or a session already chosen (shown with its end time, tap to remove). */
export type PickerItem = { start: string; label: string; selected: boolean };

export function StartPicker({
  dayLabel,
  items,
  onToggle,
}: {
  dayLabel: string;
  items: readonly PickerItem[];
  onToggle: (start: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={`Heures du ${dayLabel}`}>
      {items.map((item) => (
        <button
          key={item.start}
          type="button"
          onClick={() => onToggle(item.start)}
          aria-pressed={item.selected}
          className={cn(
            "inline-flex h-12 items-center justify-center gap-1.5 rounded-md border px-2 text-base font-medium tabular-nums transition-colors outline-none",
            "focus-visible:ring-[3px] focus-visible:ring-ring/50",
            item.selected
              ? "col-span-2 border-primary bg-primary text-primary-foreground"
              : "bg-background hover:border-primary hover:bg-primary/5",
          )}
        >
          {item.selected ? <Check className="size-4 shrink-0" aria-hidden /> : null}
          {item.label}
        </button>
      ))}
    </div>
  );
}
