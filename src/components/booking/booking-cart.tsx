"use client";

import { X } from "lucide-react";

import { sessionPriceCents } from "@/lib/booking";
import { formatDuration } from "@/lib/datetime";
import { formatCents } from "@/lib/money";

export type CartLine = {
  start: string;
  minutes: number;
  dayLabel: string;
  startLabel: string;
  endLabel: string;
};

export function BookingCart({
  lines,
  hourlyCents,
  travelFeeCents,
  onRemove,
}: {
  lines: CartLine[];
  hourlyCents: number;
  /** Added to each session (in person, outside the free zone). */
  travelFeeCents: number;
  onRemove: (start: string) => void;
}) {
  if (lines.length === 0) {
    return (
      <p className="text-base text-muted-foreground">
        Choisissez le format, la durée, puis touchez une heure de début. Vous pouvez ajouter des séances sur
        d&apos;autres jours avant de confirmer.
      </p>
    );
  }

  const priceOf = (minutes: number) => sessionPriceCents(hourlyCents, minutes) + travelFeeCents;
  const total = lines.reduce((sum, line) => sum + priceOf(line.minutes), 0);

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {lines.map(({ start, minutes, dayLabel, startLabel, endLabel }) => (
          <li key={start} className="flex items-start gap-2 rounded-lg border bg-background p-3">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="text-base font-medium first-letter:uppercase">{dayLabel}</p>
              <p className="text-base tabular-nums">
                {startLabel} à {endLabel} · {formatDuration(minutes)} · {formatCents(priceOf(minutes))}
              </p>
              {travelFeeCents > 0 ? (
                <p className="text-sm text-muted-foreground">
                  dont {formatCents(travelFeeCents)} de frais de déplacement
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onRemove(start)}
              className="-m-1 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label={`Retirer la séance du ${dayLabel} à ${startLabel}`}
            >
              <X className="size-5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {lines.length > 1 ? (
        <p className="text-base">
          Total : <strong>{formatCents(total)}</strong> pour {lines.length} séances
        </p>
      ) : null}
    </div>
  );
}
