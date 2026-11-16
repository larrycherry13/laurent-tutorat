import "server-only";

import { Button, Text } from "react-email";

import { EmailLayout, emailText } from "@/emails/email-layout";
import { adminNotificationAddress, sendEmail } from "@/lib/email";
import { publicEnv } from "@/lib/env";

type StudentInvite = {
  studentEmail: string;
  studentFirstName: string;
  parentName: string;
  token: string;
};

const buttonStyle = {
  backgroundColor: "#2563eb",
  borderRadius: "8px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "16px",
  fontWeight: 600,
  padding: "12px 20px",
  textDecoration: "none",
} as const;

function StudentInviteEmail({ studentFirstName, parentName, url }: StudentInvite & { url: string }) {
  return (
    <EmailLayout preview="Votre accès à Laurent Tutorat" title="Votre accès à Laurent Tutorat">
      <Text style={emailText}>Bonjour {studentFirstName},</Text>
      <Text style={emailText}>
        {parentName || "Votre parent"} vous a créé un accès à Laurent Tutorat. Avec votre propre compte, vous pourrez
        réserver vos séances, recevoir le lien de la rencontre et déposer vos documents (examens, notes de cours,
        exercices).
      </Text>
      <Text style={emailText}>
        <Button href={url} style={buttonStyle}>
          Créer mon accès
        </Button>
      </Text>
      <Text style={emailText}>Il suffit de choisir un mot de passe. Ce lien est valide pendant 14 jours.</Text>
      <Text style={emailText}>Laurent</Text>
    </EmailLayout>
  );
}

/** Invitation to the child's own address. Never throws (see sendEmail). */
export async function sendStudentInvite(data: StudentInvite): Promise<boolean> {
  const url = `${publicEnv.NEXT_PUBLIC_SITE_URL}/invitation/${data.token}`;
  return sendEmail({
    to: data.studentEmail,
    replyTo: adminNotificationAddress() ?? undefined,
    subject: `${data.studentFirstName}, votre accès à Laurent Tutorat`,
    react: <StudentInviteEmail {...data} url={url} />,
  });
}
