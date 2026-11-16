import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { ClaimInviteForm, StudentSignUpForm } from "@/components/invitations/invitation-forms";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { inviteTokenSchema } from "@/validations/invitations";

export const metadata: Metadata = { title: "Votre accès", robots: { index: false } };

const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

export default async function InvitationPage({ params }: PageProps<"/invitation/[token]">) {
  const { token: rawToken } = await params;
  const user = await getCurrentUser();

  // Already activated (e.g. the link opened a second time).
  if (user?.student) {
    return (
      <AuthShell title="Votre accès est actif" description="Vous pouvez réserver vos séances et déposer vos documents.">
        <Button asChild className="h-12 w-full text-base">
          <Link href="/portail">Ouvrir mon portail</Link>
        </Button>
      </AuthShell>
    );
  }

  const token = inviteTokenSchema.safeParse(rawToken);
  const supabase = await createClient();
  const invite = token.success
    ? ((await supabase.rpc("get_student_invite", { p_token: token.data })).data?.[0] ?? null)
    : null;

  if (!token.success || !invite) {
    return (
      <AuthShell
        title="Invitation expirée"
        description="Ce lien n'est plus valide : il a peut-être déjà servi ou a expiré après 14 jours. Demandez à votre parent de vous renvoyer une invitation depuis la fiche de votre profil."
      >
        <Button asChild variant="outline" className="h-12 w-full text-base">
          <Link href="/connexion">Se connecter</Link>
        </Button>
      </AuthShell>
    );
  }

  const invitationPath = `/invitation/${token.data}`;

  if (user) {
    const sameEmail = user.email.toLowerCase() === invite.email;
    return (
      <AuthShell
        title={`Bonjour ${invite.student_first_name} !`}
        description={
          sameEmail
            ? "Dernière étape : activez votre accès pour réserver vos séances et déposer vos documents."
            : `Vous êtes connecté avec ${user.email}, mais l'invitation a été envoyée à ${invite.email}.`
        }
      >
        {sameEmail ? (
          <ClaimInviteForm token={token.data} />
        ) : (
          <Button asChild variant="outline" className="h-12 w-full text-base">
            <a href="/auth/deconnexion">Me déconnecter</a>
          </Button>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={`Bonjour ${invite.student_first_name} !`}
      description="Créez votre accès pour réserver vos séances, recevoir le lien de la rencontre et déposer vos documents. Les paiements restent au nom de votre parent."
      footer={
        <>
          Vous avez déjà un compte avec ce courriel ?{" "}
          <Link href={`/connexion?next=${encodeURIComponent(invitationPath)}`} className={linkClass}>
            Se connecter
          </Link>
        </>
      }
    >
      <StudentSignUpForm token={token.data} email={invite.email} />
    </AuthShell>
  );
}
