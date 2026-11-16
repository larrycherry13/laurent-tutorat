import "server-only";

import { Link, Section, Text } from "react-email";

import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";
import { SESSION_MODE_LABELS, type SessionMode } from "@/lib/catalog";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";

export type ReminderData = {
  sessionId: string;
  parentEmail: string;
  /** The student's own address (students.email), copied on the email. */
  studentEmail: string | null;
  parentFirstName: string;
  studentFirstName: string;
  startsAt: string;
  endsAt: string;
  mode: SessionMode;
  meetingUrl: string | null;
  address: string | null;
};

function ReminderEmail(props: ReminderData & { sessionUrl: string }) {
  const when = formatDateTime(props.startsAt);
  return (
    <EmailLayout preview={`Rappel : séance de ${props.studentFirstName}, ${when}`} title="Rappel : séance demain">
      <Text style={emailText}>Bonjour {props.parentFirstName},</Text>
      <Text style={emailText}>Petit rappel de la séance de {props.studentFirstName} :</Text>
      <Section style={emailBox}>
        <EmailRow label="Date">{when}</EmailRow>
        <EmailRow label="Durée">{formatDuration(minutesBetween(props.startsAt, props.endsAt))}</EmailRow>
        <EmailRow label="Format">{SESSION_MODE_LABELS[props.mode]}</EmailRow>
        {props.mode === "in_person" && props.address ? <EmailRow label="Lieu">{props.address}</EmailRow> : null}
      </Section>
      {props.mode === "online" ? (
        props.meetingUrl ? (
          <Text style={emailText}>
            Lien de la rencontre :{" "}
            <Link href={props.meetingUrl} style={{ color: "#2563eb" }}>
              {props.meetingUrl}
            </Link>
          </Text>
        ) : (
          <Text style={emailText}>Le lien de la rencontre vous sera envoyé avant la séance.</Text>
        )
      ) : null}
      <Text style={emailText}>
        Pensez à apporter les notes de cours et les exercices sur lesquels votre enfant bloque. Un empêchement ?{" "}
        <Link href={props.sessionUrl} style={{ color: "#2563eb" }}>
          Gérer la séance
        </Link>
        .
      </Text>
      <Text style={emailText}>À demain,</Text>
      <Text style={emailText}>Laurent</Text>
    </EmailLayout>
  );
}

export function sendSessionReminder(data: ReminderData): Promise<boolean> {
  return sendEmail({
    to: data.parentEmail,
    cc: data.studentEmail,
    replyTo: adminNotificationAddress() ?? undefined,
    subject: `Rappel : séance de ${data.studentFirstName}, ${formatDateTime(data.startsAt)}`,
    react: <ReminderEmail {...data} sessionUrl={`${publicEnv.NEXT_PUBLIC_SITE_URL}/portail/seances/${data.sessionId}`} />,
  });
}
