import type { Metadata } from "next";
import Link from "next/link";

import { setPaymentStatus } from "@/actions/admin-sessions";
import { ActionButton } from "@/components/forms/action-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { listRecentlyPaidSessions, listUnpaidSessions } from "@/queries/admin";

export const metadata: Metadata = { title: "Paiements" };

type UnpaidRow = Awaited<ReturnType<typeof listUnpaidSessions>>[number];

function UnpaidList({ rows }: { rows: UnpaidRow[] }) {
  return (
    <ul className="grid gap-3">
      {rows.map((s) => (
        <li key={s.id} className="grid gap-3 rounded-lg border p-4">
          <Link href={`/admin/seances/${s.id}`} className="grid gap-0.5 hover:underline">
            <span className="text-base font-medium first-letter:uppercase">{formatDateTime(s.starts_at)}</span>
            <span className="text-sm text-muted-foreground">
              {s.students ? `${s.students.first_name} ${s.students.last_name}` : "Élève"}
              {s.students?.parent?.full_name ? ` · ${s.students.parent.full_name}` : ""}
              {s.status === "cancelled" ? " · frais d'annulation tardive" : ""}
              {s.status === "no_show" ? " · absence" : ""}
            </span>
            <span className="text-base font-semibold">{formatCents(s.amount_due_cents)}</span>
          </Link>
          <ActionButton
            action={setPaymentStatus}
            fields={{ sessionId: s.id, paymentStatus: "paid" }}
            variant="default"
            pendingLabel="Enregistrement…"
          >
            Marquer payée
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminPaymentsPage() {
  await requireAdmin();
  const [unpaid, paid] = await Promise.all([listUnpaidSessions(), listRecentlyPaidSessions()]);

  const nowMs = Date.parse(new Date().toISOString());
  const past = unpaid.filter((s) => Date.parse(s.starts_at) < nowMs);
  const upcoming = unpaid.filter((s) => Date.parse(s.starts_at) >= nowMs);
  const total = (rows: UnpaidRow[]) => rows.reduce((sum, s) => sum + s.amount_due_cents, 0);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Paiements</h1>
        <p className="text-base text-muted-foreground">
          Quand un virement Interac arrive, touchez « Marquer payée » sur la séance correspondante.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">À recevoir · séances passées ({formatCents(total(past))})</CardTitle>
        </CardHeader>
        <CardContent>
          {past.length === 0 ? <p className="text-base text-muted-foreground">Tout est payé. 🎉</p> : <UnpaidList rows={past} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Séances à venir non payées ({formatCents(total(upcoming))})</CardTitle>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune.</p>
          ) : (
            <UnpaidList rows={upcoming} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Derniers paiements reçus</CardTitle>
        </CardHeader>
        <CardContent>
          {paid.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucun paiement enregistré pour l&apos;instant.</p>
          ) : (
            <ul className="grid gap-2">
              {paid.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/seances/${s.id}`} className="flex justify-between gap-3 rounded-lg border p-3 hover:bg-accent">
                    <span className="min-w-0 text-base">
                      {s.students ? `${s.students.first_name} ${s.students.last_name}` : "Élève"}
                      <span className="block text-sm text-muted-foreground">
                        Séance du {formatDate(s.starts_at)}
                        {s.paid_at ? ` · reçu le ${formatDate(s.paid_at)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-base font-medium">{formatCents(s.amount_due_cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
