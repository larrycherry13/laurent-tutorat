import "server-only";

import { Link, Section, Text } from "react-email";

import { EmailLayout, EmailRow, emailBox, emailText } from "@/emails/email-layout";
import { formatDateTime } from "@/lib/datetime";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";

const linkStyle = { color: "#2563eb" } as const;

// -----------------------------------------------------------------------------
// A parent uploaded a document
// -----------------------------------------------------------------------------
type DocumentUploaded = {
  studentId: string;
  studentFullName: string;
  parentName: string;
  parentEmail: string;
  fileNames: string[];
  note: string | null;
};

function DocumentUploadedEmail(props: DocumentUploaded & { url: string }) {
  return (
    <EmailLayout
      preview={`${props.studentFullName} : ${props.fileNames.length > 1 ? `${props.fileNames.length} documents` : props.fileNames[0]}`}
      title={props.fileNames.length > 1 ? `${props.fileNames.length} nouveaux documents` : "Nouveau document déposé"}
    >
      <Section style={emailBox}>
        <EmailRow label="Élève">{props.studentFullName}</EmailRow>
        <EmailRow label={props.fileNames.length > 1 ? "Fichiers" : "Fichier"}>
          {props.fileNames.slice(0, 20).join(", ")}
          {props.fileNames.length > 20 ? ` et ${props.fileNames.length - 20} autres` : ""}
        </EmailRow>
        <EmailRow label="Parent">
          {props.parentName || "Non précisé"} ({props.parentEmail})
        </EmailRow>
        {props.note ? <EmailRow label="Note">{props.note}</EmailRow> : null}
      </Section>
      <Text style={emailText}>
        <Link href={props.url} style={linkStyle}>
          Ouvrir la fiche de l&apos;élève
        </Link>
      </Text>
    </EmailLayout>
  );
}

export async function sendDocumentUploadedNotice(data: DocumentUploaded): Promise<void> {
  const to = adminNotificationAddress();
  if (!to) return;
  await sendEmail({
    to,
    replyTo: data.parentEmail,
    subject:
      data.fileNames.length > 1
        ? `${data.fileNames.length} nouveaux documents : ${data.studentFullName}`
        : `Nouveau document : ${data.studentFullName}, ${data.fileNames[0]}`,
    react: <DocumentUploadedEmail {...data} url={`${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/eleves/${data.studentId}`} />,
  });
}

// -----------------------------------------------------------------------------
// A parent asked for their account to be deleted (Loi 25)
// -----------------------------------------------------------------------------
type DeletionRequest = { parentName: string; parentEmail: string; userId: string };

function DeletionRequestEmail(props: DeletionRequest) {
  return (
    <EmailLayout preview={`Demande de suppression : ${props.parentEmail}`} title="Demande de suppression de compte">
      <Section style={emailBox}>
        <EmailRow label="Parent">{props.parentName || "Non précisé"}</EmailRow>
        <EmailRow label="Courriel">{props.parentEmail}</EmailRow>
        <EmailRow label="Identifiant">{props.userId}</EmailRow>
      </Section>
      <Text style={emailText}>
        La Loi 25 demande de traiter la demande dans un délai raisonnable (30 jours au plus). Pour supprimer le compte et
        ses données : Supabase → Authentication → Users → cet utilisateur → Delete user. Ses enfants, examens et
        documents sont supprimés avec lui ; les séances passées doivent d&apos;abord être conservées ou supprimées selon vos
        obligations comptables.
      </Text>
      <Text style={emailText}>Confirmez ensuite la suppression au parent en répondant à ce courriel.</Text>
    </EmailLayout>
  );
}

export async function sendDeletionRequestNotice(data: DeletionRequest): Promise<void> {
  const to = adminNotificationAddress();
  if (!to) return;
  await sendEmail({
    to,
    replyTo: data.parentEmail,
    subject: `Demande de suppression de compte : ${data.parentEmail}`,
    react: <DeletionRequestEmail {...data} />,
  });
}

// -----------------------------------------------------------------------------
// A parent moved a session
// -----------------------------------------------------------------------------
type SessionMoved = {
  sessionId: string;
  studentFullName: string;
  parentName: string;
  parentEmail: string;
  oldStartsAt: string;
  newStartsAt: string;
};

function SessionMovedEmail(props: SessionMoved & { url: string }) {
  return (
    <EmailLayout preview={`${props.studentFullName} : ${formatDateTime(props.newStartsAt)}`} title="Séance déplacée par le parent">
      <Section style={emailBox}>
        <EmailRow label="Élève">{props.studentFullName}</EmailRow>
        <EmailRow label="Avant">{formatDateTime(props.oldStartsAt)}</EmailRow>
        <EmailRow label="Maintenant">{formatDateTime(props.newStartsAt)}</EmailRow>
        <EmailRow label="Parent">
          {props.parentName || "Non précisé"} ({props.parentEmail})
        </EmailRow>
      </Section>
      <Text style={emailText}>
        <Link href={props.url} style={linkStyle}>
          Ouvrir la séance
        </Link>
      </Text>
    </EmailLayout>
  );
}

export async function sendSessionMovedNotice(data: SessionMoved): Promise<void> {
  const to = adminNotificationAddress();
  if (!to) return;
  await sendEmail({
    to,
    replyTo: data.parentEmail,
    subject: `Séance déplacée : ${data.studentFullName}, ${formatDateTime(data.newStartsAt)}`,
    react: <SessionMovedEmail {...data} url={`${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/seances/${data.sessionId}`} />,
  });
}
