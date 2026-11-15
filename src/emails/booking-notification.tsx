import { Link, Section, Text } from "react-email";

import { EmailSessionList, type EmailSessionLine } from "@/emails/booking-confirmation";
import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";

export type BookingNotificationProps = {
  studentFullName: string;
  sessions: EmailSessionLine[];
  total: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string | null;
  parentMessage: string | null;
  calendarUrl: string;
  studentUrl: string;
};

export function BookingNotificationEmail({
  studentFullName,
  sessions,
  total,
  parentName,
  parentEmail,
  parentPhone,
  parentMessage,
  calendarUrl,
  studentUrl,
}: BookingNotificationProps) {
  return (
    <EmailLayout
      preview={`${studentFullName} : ${sessions[0]?.when ?? ""}`}
      title={sessions.length > 1 ? `Nouvelle réservation (${sessions.length} séances)` : "Nouvelle réservation"}
    >
      <Text style={emailText}>
        <strong>{studentFullName}</strong> · virement Interac de {total} en attente
      </Text>

      <EmailSessionList sessions={sessions} total={total} />

      <Section style={emailBox}>
        <EmailRow label="Parent">{parentName || "Non précisé"}</EmailRow>
        <EmailRow label="Courriel">{parentEmail}</EmailRow>
        <EmailRow label="Téléphone">{parentPhone ?? "Non précisé"}</EmailRow>
      </Section>

      {parentMessage ? (
        <>
          <Text style={{ ...emailText, fontWeight: "bold" }}>Message du parent</Text>
          <Text style={{ ...emailText, whiteSpace: "pre-line" }}>{parentMessage}</Text>
        </>
      ) : null}

      <Text style={emailText}>
        <Link href={calendarUrl} style={{ color: "#2563eb" }}>
          Ouvrir mon calendrier
        </Link>
        {" · "}
        <Link href={studentUrl} style={{ color: "#2563eb" }}>
          Voir la fiche de l&apos;élève
        </Link>
      </Text>
    </EmailLayout>
  );
}
