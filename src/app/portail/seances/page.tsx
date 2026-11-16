import type { Metadata } from "next";
import { ChevronRight, FileText } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { PAYMENT_STATUS_LABELS, SESSION_MODE_LABELS, sessionStatusLabel } from "@/lib/catalog";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { listMySessions } from "@/queries/parent-sessions";

export const metadata: Metadata = { title: "Mes séances" };

type Row = Awaited<ReturnType<typeof listMySessions>>["upcoming"][number];

function SessionRow({ session, past, showPayment }: { session: Row; past?: boolean; showPayment: boolean }) {
  const hasReport = Boolean(session.session_reports?.published_at);
  return (
    <Link href={`/portail/seances/${session.id}`} className="flex items-center gap-3 rounded-lg border p-4 hover:bg-accent">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-base font-medium first-letter:uppercase">{formatDateTime(session.starts_at)}</span>
        <span className="text-sm text-muted-foreground">
          {session.students?.first_name} · {formatDuration(minutesBetween(session.starts_at, session.ends_at))} ·{" "}
          {SESSION_MODE_LABELS[session.mode]}
          {past ? ` · ${sessionStatusLabel(session.status, session.cancellation_fee_cents)}` : ""}
        </span>
        {showPayment && session.amount_due_cents > 0 && session.payment_status === "pending" ? (
          <span className="text-sm font-medium text-amber-700 dark:text-amber-400">
            {formatCents(session.amount_due_cents)} · {PAYMENT_STATUS_LABELS.pending}
          </span>
        ) : null}
        {hasReport ? (
          <span className="flex items-center gap-1 text-sm font-medium text-primary">
            <FileText className="size-4" aria-hidden /> Compte-rendu disponible
          </span>
        ) : null}
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export default async function ParentSessionsPage() {
  const user = await requirePortalUser();
  const { upcoming, past } = await listMySessions();
  // Payments are the parent's business; a student account sees its sessions only.
  const showPayment = user.student === null;

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Mes séances</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">À venir</CardTitle>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune séance à venir.</p>
          ) : (
            <ul className="grid gap-2">
              {upcoming.map((s) => (
                <li key={s.id}>
                  <SessionRow session={s} showPayment={showPayment} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Historique</CardTitle>
        </CardHeader>
        <CardContent>
          {past.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune séance passée pour l&apos;instant.</p>
          ) : (
            <ul className="grid gap-2">
              {past.map((s) => (
                <li key={s.id}>
                  <SessionRow session={s} past showPayment={showPayment} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
