import Link from "next/link";

import { cn } from "@/lib/utils";

export type MonthCell = {
  dateKey: string;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  sessionCount: number;
  examCount: number;
  href: string;
};

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const WEEKDAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** Monday-first month grid; each day links to itself (server-rendered, no JavaScript needed). */
export function MonthCalendar({ cells }: { cells: MonthCell[] }) {
  return (
    <div className="grid gap-1">
      <div className="grid grid-cols-7 gap-1" aria-hidden>
        {WEEKDAYS.map((day, index) => (
          <div key={index} className="text-center text-sm font-medium text-muted-foreground">
            {day}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {cells.map((cell, index) => {
          const parts = [
            `${WEEKDAY_NAMES[index % 7]} ${cell.dayNumber}`,
            cell.sessionCount ? `${cell.sessionCount} séance${cell.sessionCount > 1 ? "s" : ""}` : null,
            cell.examCount ? `${cell.examCount} examen${cell.examCount > 1 ? "s" : ""}` : null,
          ].filter(Boolean);
          return (
            <li key={cell.dateKey}>
              <Link
                href={cell.href}
                scroll={false}
                aria-label={parts.join(", ")}
                aria-current={cell.isSelected ? "date" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 rounded-md border text-base tabular-nums transition-colors",
                  cell.inMonth ? "bg-background" : "border-transparent bg-transparent text-muted-foreground/60",
                  cell.isToday && "font-bold text-primary",
                  cell.isSelected ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "hover:bg-accent",
                )}
              >
                <span>{cell.dayNumber}</span>
                <span className="flex h-2 gap-1" aria-hidden>
                  {cell.sessionCount ? <span className="size-2 rounded-full bg-primary" /> : null}
                  {cell.examCount ? <span className="size-2 rounded-full bg-amber-500" /> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-4 pt-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-primary" aria-hidden /> Séance
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-500" aria-hidden /> Examen
        </span>
      </div>
    </div>
  );
}
