import { Link, Section, Text } from "react-email";

import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";

export type EmailSessionLine = { when: string; duration: string; mode: string; price: string };

export type BookingConfirmationProps = {
  parentFirstName: string;
  studentFirstName: string;
  sessions: EmailSessionLine[];
  total: string;
  interacEmail: string;
  inPersonAddress: string | null;
  hasOnline: boolean;
  cancellationPolicy: string;
  portalUrl: string;
};

/** One line per session, shared with the admin notice. */
export function EmailSessionList({ sessions, total }: { sessions: EmailSessionLine[]; total: string }) {
  return (
    <Section style={emailBox}>
      {sessions.map((s, index) => (
        <Text key={index} style={{ ...emailText, margin: "0 0 8px" }}>
          <strong>{s.when}</strong>
          <br />
          {s.duration} · {s.mode} · {s.price}
        </Text>
      ))}
      {sessions.length > 1 ? <EmailRow label="Total">{total}</EmailRow> : null}
    </Section>
  );
}

export function BookingConfirmationEmail({
  parentFirstName,
  studentFirstName,
  sessions,
  total,
  interacEmail,
  inPersonAddress,
  hasOnline,
  cancellationPolicy,
  portalUrl,
}: BookingConfirmationProps) {
  const plural = sessions.length > 1;

  return (
    <EmailLayout
      preview={`${plural ? "Séances confirmées" : "Séance confirmée"} pour ${studentFirstName} : ${sessions[0]?.when ?? ""}`}
      title={plural ? "Vos séances sont confirmées" : "Votre séance est confirmée"}
    >
      <Text style={emailText}>Bonjour {parentFirstName},</Text>
      <Text style={emailText}>
        Merci pour votre réservation pour {studentFirstName}. Voici le récapitulatif :
      </Text>

      <EmailSessionList sessions={sessions} total={total} />

      {inPersonAddress ? <EmailRow label="Lieu des séances en personne">{inPersonAddress}</EmailRow> : null}
      {hasOnline ? (
        <Text style={emailText}>Le lien de la rencontre en ligne vous sera envoyé avant la séance.</Text>
      ) : null}

      <Text style={{ ...emailText, fontWeight: "bold" }}>Paiement par virement Interac</Text>
      <Text style={emailText}>
        Envoyez <strong>{total}</strong> à <strong>{interacEmail}</strong>. Dans le message du virement, indiquez le
        prénom de votre enfant et {plural ? "les dates des séances" : "la date de la séance"}.
      </Text>

      <Text style={emailText}>
        <strong>Politique d&apos;annulation :</strong> {cancellationPolicy} Pour annuler, rendez-vous dans
        votre portail.
      </Text>

      <Text style={emailText}>
        <Link href={portalUrl} style={{ color: "#2563eb" }}>
          Ouvrir mon portail
        </Link>
      </Text>

      <Text style={emailText}>Au plaisir,</Text>
      <Text style={emailText}>Laurent</Text>
    </EmailLayout>
  );
}
