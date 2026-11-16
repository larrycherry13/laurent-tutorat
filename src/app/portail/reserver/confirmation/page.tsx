import type { Metadata } from "next";
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { cancellationPolicyText } from "@/lib/booking";
import { SESSION_MODE_LABELS } from "@/lib/catalog";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { getBookingSettings, getMySessions } from "@/queries/booking";
import { sessionIdListSchema } from "@/validations/booking";

export const metadata: Metadata = { title: "Séance réservée" };

export default async function BookingConfirmationPage({ searchParams }: PageProps<"/portail/reserver/confirmation">) {
  const user = await requirePortalUser();
  const { seances } = await searchParams;

  const ids = sessionIdListSchema.safeParse(typeof seances === "string" ? seances : "");
  if (!ids.success) notFound();

  // RLS: a parent can only read their own sessions.
  const [sessions, settings] = await Promise.all([getMySessions(ids.data), getBookingSettings()]);
  if (sessions.length === 0) notFound();

  const plural = sessions.length > 1;
  const total = formatCents(sessions.reduce((sum, s) => sum + s.price_cents, 0));
  const hasInPerson = sessions.some((s) => s.mode === "in_person");
  const hasOnline = sessions.some((s) => s.mode === "online");
  const inPersonLocation =
    sessions.find((s) => s.mode === "in_person" && s.location)?.location ?? settings?.in_person_address ?? null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <CircleCheck className="size-10 text-success" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight">C&apos;est réservé !</h1>
        <p className="text-base text-muted-foreground">
          Vous recevrez aussi un courriel de confirmation dans quelques minutes.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {plural ? `Vos ${sessions.length} séances` : "Votre séance"} · {sessions[0].students?.first_name}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-base">
          <ul className="grid gap-2">
            {sessions.map((session) => (
              <li key={session.id} className="rounded-lg border p-3">
                <p className="font-medium first-letter:uppercase">{formatDateTime(session.starts_at)}</p>
                <p className="text-muted-foreground">
                  {formatDuration(minutesBetween(session.starts_at, session.ends_at))} ·{" "}
                  {SESSION_MODE_LABELS[session.mode]} · {formatCents(session.price_cents)}
                  {session.travel_fee_cents > 0 ? ` (dont ${formatCents(session.travel_fee_cents)} de déplacement)` : ""}
                </p>
              </li>
            ))}
          </ul>
          {hasInPerson && inPersonLocation ? <p>Lieu des séances en personne : {inPersonLocation}</p> : null}
          {hasOnline ? (
            <p className="text-muted-foreground">Le lien de la rencontre en ligne vous sera envoyé avant la séance.</p>
          ) : null}
        </CardContent>
      </Card>

      {user.student ? (
        <p className="text-base text-muted-foreground">
          Votre parent a reçu la confirmation et les instructions de paiement par courriel.
        </p>
      ) : settings ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-lg">Paiement par virement Interac</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-base">
            <p>
              Montant{plural ? " total" : ""} : <strong>{total}</strong>
            </p>
            <p>
              Envoyez le virement à : <strong className="break-all">{settings.interac_email}</strong>
            </p>
            <p className="text-muted-foreground">
              Dans le message du virement, indiquez le prénom de votre enfant et{" "}
              {plural ? "les dates des séances" : "la date de la séance"}.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {settings ? (
        <p className="text-sm text-muted-foreground">
          {cancellationPolicyText(settings.cancellation_window_hours, settings.late_cancellation_fee_percent)} Pour
          annuler, rendez-vous dans votre portail.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button asChild className="h-12 text-base">
          <Link href="/portail">Retour à mon portail</Link>
        </Button>
        <Button asChild variant="outline" className="h-12 text-base">
          <Link href="/portail/reserver">Réserver une autre séance</Link>
        </Button>
      </div>
    </div>
  );
}
