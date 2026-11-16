import "server-only";

import { Link, Section, Text } from "react-email";

import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";
import { formatCents } from "@/lib/money";

const linkStyle = { color: "#2563eb" } as const;

// -----------------------------------------------------------------------------
// The tutor cancelled a session
// -----------------------------------------------------------------------------
type TutorCancellation = {
  parentEmail: string;
  /** The student's own address (students.email), copied on the email. */
  studentEmail: string | null;
  parentFirstName: string;
  studentFirstName: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
  paidCents: number | null;
};

function TutorCancellationEmail(props: TutorCancellation & { bookingUrl: string }) {
  const when = formatDateTime(props.startsAt);
  return (
    <EmailLayout preview={`Séance du ${when} annulée`} title="Séance annulée">
      <Text style={emailText}>Bonjour {props.parentFirstName},</Text>
      <Text style={emailText}>
        Je dois malheureusement annuler la séance de {props.studentFirstName} prévue le <strong>{when}</strong> (
        {formatDuration(minutesBetween(props.startsAt, props.endsAt))}). Aucuns frais ne s&apos;appliquent.
      </Text>
      {props.reason ? (
        <Section style={emailBox}>
          <EmailRow label="Motif">{props.reason}</EmailRow>
        </Section>
      ) : null}
      {props.paidCents ? (
        <Text style={emailText}>
          Vous aviez déjà payé {formatCents(props.paidCents)} : je vous rembourse par virement Interac ou je
          l&apos;applique à votre prochaine séance, selon votre préférence. Répondez simplement à ce courriel.
        </Text>
      ) : null}
      <Text style={emailText}>
        Désolé pour l&apos;inconvénient.{" "}
        <Link href={props.bookingUrl} style={linkStyle}>
          Choisir une autre plage
        </Link>
      </Text>
      <Text style={emailText}>Laurent</Text>
    </EmailLayout>
  );
}

export async function sendTutorCancellation(data: TutorCancellation): Promise<void> {
  await sendEmail({
    to: data.parentEmail,
    cc: data.studentEmail,
    replyTo: adminNotificationAddress() ?? undefined,
    subject: `Séance annulée : ${formatDateTime(data.startsAt)}`,
    react: <TutorCancellationEmail {...data} bookingUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/portail/reserver`} />,
  });
}

// -----------------------------------------------------------------------------
// A session report was published
// -----------------------------------------------------------------------------
type ReportPublished = {
  parentEmail: string;
  /** The student's own address (students.email), copied on the email. */
  studentEmail: string | null;
  parentFirstName: string;
  studentFirstName: string;
  startsAt: string;
};

function ReportPublishedEmail(props: ReportPublished & { url: string }) {
  return (
    <EmailLayout
      preview={`Compte-rendu de la séance de ${props.studentFirstName}`}
      title="Nouveau compte-rendu de séance"
    >
      <Text style={emailText}>Bonjour {props.parentFirstName},</Text>
      <Text style={emailText}>
        Le compte-rendu de la séance de {props.studentFirstName} du {formatDateTime(props.startsAt)} est disponible :
        ce qu&apos;on a travaillé, les exercices à faire et la suite.
      </Text>
      <Text style={emailText}>
        <Link href={props.url} style={linkStyle}>
          Lire le compte-rendu
        </Link>
      </Text>
      <Text style={emailText}>Laurent</Text>
    </EmailLayout>
  );
}

export async function sendReportPublished(data: ReportPublished & { sessionId: string }): Promise<void> {
  await sendEmail({
    to: data.parentEmail,
    cc: data.studentEmail,
    replyTo: adminNotificationAddress() ?? undefined,
    subject: `Compte-rendu de la séance de ${data.studentFirstName}`,
    react: <ReportPublishedEmail {...data} url={`${publicEnv.NEXT_PUBLIC_SITE_URL}/portail/seances/${data.sessionId}`} />,
  });
}
