import "server-only";

import { Link, Section, Text } from "react-email";

import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";
import { SESSION_MODE_LABELS, type SessionMode } from "@/lib/catalog";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { formatCents } from "@/lib/money";

type CancellationData = {
  startsAt: string;
  endsAt: string;
  mode: SessionMode;
  priceCents: number;
  /** Set when the parent cancelled inside the window. */
  lateFeeCents: number | null;
  alreadyPaid: boolean;
  studentFullName: string;
  parentName: string;
  parentEmail: string;
};

function SessionCancelledEmail({ data, calendarUrl }: { data: CancellationData; calendarUrl: string }) {
  const when = formatDateTime(data.startsAt);
  return (
    <EmailLayout preview={`${data.studentFullName} : ${when}`} title={data.lateFeeCents ? "Annulation tardive par le parent" : "Séance annulée par le parent"}>
      <Section style={emailBox}>
        <EmailRow label="Élève">{data.studentFullName}</EmailRow>
        <EmailRow label="Date">{when}</EmailRow>
        <EmailRow label="Durée">{formatDuration(minutesBetween(data.startsAt, data.endsAt))}</EmailRow>
        <EmailRow label="Format">{SESSION_MODE_LABELS[data.mode]}</EmailRow>
        <EmailRow label="Parent">
          {data.parentName || "Non précisé"} ({data.parentEmail})
        </EmailRow>
      </Section>
      {data.lateFeeCents ? (
        <Text style={{ ...emailText, fontWeight: "bold" }}>
          Annulation tardive : frais de {formatCents(data.lateFeeCents)}
          {data.alreadyPaid
            ? `. La séance était déjà payée (${formatCents(data.priceCents)}) : remboursez la différence de ${formatCents(data.priceCents - data.lateFeeCents)}.`
            : " à recevoir par virement Interac."}
        </Text>
      ) : data.alreadyPaid ? (
        <Text style={{ ...emailText, fontWeight: "bold" }}>
          Cette séance était déjà payée ({formatCents(data.priceCents)}) : un remboursement est à prévoir.
        </Text>
      ) : null}
      <Text style={emailText}>La plage est de nouveau libre pour les autres familles.</Text>
      <Text style={emailText}>
        <Link href={calendarUrl} style={{ color: "#2563eb" }}>
          Ouvrir mon calendrier
        </Link>
      </Text>
    </EmailLayout>
  );
}

/** Notice to the tutor when a parent cancels. Never throws (see sendEmail). */
export async function sendCancellationNotice(data: CancellationData): Promise<void> {
  const to = adminNotificationAddress();
  if (!to) return;
  await sendEmail({
    to,
    replyTo: data.parentEmail,
    subject: `Séance annulée : ${data.studentFullName}, ${formatDateTime(data.startsAt)}`,
    react: <SessionCancelledEmail data={data} calendarUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/calendrier`} />,
  });
}
