"use client";

import type { SessionMode } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/** One 30-minute cell of a day; `free: false` fills gaps (taken or blocked, never says by whom). */
export type GridCell = {
  start: string;
  end: string;
  timeLabel: string;
  endLabel: string;
  modes: SessionMode[];
  free: boolean;
};

export type BookingDay = { dateKey: string; label: string; cells: GridCell[] };

export function SlotGrid({
  day,
  selected,
  onToggle,
}: {
  day: BookingDay;
  selected: ReadonlySet<string>;
  onToggle: (cellStart: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={`Plages du ${day.label}`}>
      {day.cells.map((cell) => {
        if (!cell.free) {
          return (
            <div
              key={cell.start}
              className="flex h-12 items-center justify-center rounded-md border border-dashed text-base text-muted-foreground/70 tabular-nums line-through"
              aria-label={`${cell.timeLabel} : indisponible`}
            >
              {cell.timeLabel}
            </div>
          );
        }
        const isSelected = selected.has(cell.start);
        return (
          <button
            key={cell.start}
            type="button"
            onClick={() => onToggle(cell.start)}
            aria-pressed={isSelected}
            className={cn(
              "h-12 rounded-md border text-base font-medium tabular-nums transition-colors outline-none",
              "focus-visible:ring-[3px] focus-visible:ring-ring/50",
              isSelected
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background hover:border-primary hover:bg-primary/5",
            )}
          >
            {cell.timeLabel}
          </button>
        );
      })}
    </div>
  );
}
