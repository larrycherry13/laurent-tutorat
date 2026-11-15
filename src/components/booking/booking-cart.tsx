"use client";

import { X } from "lucide-react";

import { MAX_SESSION_MINUTES, sessionIssue, sessionPriceCents, type PlannedSession, type SessionIssue } from "@/lib/booking";
import { formatDuration } from "@/lib/datetime";
import { formatCents } from "@/lib/money";

const ISSUE_MESSAGES: Record<SessionIssue, string> = {
  too_short: "Une séance dure au moins 1 h : touchez la case suivante pour compléter.",
  too_long: `Une séance dure au plus ${formatDuration(MAX_SESSION_MINUTES)}.`,
  no_common_mode: "Le format offert change pendant cette plage : raccourcissez la séance.",
};

export type CartLine = {
  session: PlannedSession;
  dayLabel: string;
  startLabel: string;
  endLabel: string;
};

export function BookingCart({
  lines,
  hourlyCents,
  onRemove,
}: {
  lines: CartLine[];
  hourlyCents: number;
  onRemove: (session: PlannedSession) => void;
}) {
  if (lines.length === 0) {
    return (
      <p className="text-base text-muted-foreground">
        Touchez une heure libre pour réserver 1 h. Touchez la case suivante pour prolonger de 30 minutes. Vous pouvez
        aussi ajouter des séances sur d&apos;autres jours.
      </p>
    );
  }

  const total = lines.reduce((sum, line) => sum + sessionPriceCents(hourlyCents, line.session.minutes), 0);

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {lines.map(({ session, dayLabel, startLabel, endLabel }) => {
          const issue = sessionIssue(session);
          return (
            <li key={session.start} className="flex items-start gap-2 rounded-lg border bg-background p-3">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-base font-medium first-letter:uppercase">{dayLabel}</p>
                <p className="text-base tabular-nums">
                  {startLabel} à {endLabel} · {formatDuration(session.minutes)}
                  {issue ? null : ` · ${formatCents(sessionPriceCents(hourlyCents, session.minutes))}`}
                </p>
                {issue ? <p className="text-sm font-medium text-destructive">{ISSUE_MESSAGES[issue]}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => onRemove(session)}
                className="-m-1 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={`Retirer la séance du ${dayLabel} à ${startLabel}`}
              >
                <X className="size-5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {lines.length > 1 ? (
        <p className="text-base">
          Total : <strong>{formatCents(total)}</strong> pour {lines.length} séances
        </p>
      ) : null}
    </div>
  );
}
