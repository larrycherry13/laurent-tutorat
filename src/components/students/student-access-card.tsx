import { resendStudentInvite, revokeStudentAccess } from "@/actions/students";
import { ActionButton } from "@/components/forms/action-button";
import { formatDate } from "@/lib/datetime";

type StudentAccessCardProps = {
  studentId: string;
  firstName: string;
  email: string | null;
  /** The child already has their own account. */
  linked: boolean;
  /** Latest invitation still waiting to be accepted. */
  pendingInvite: { createdAt: string; expired: boolean } | null;
};

/** Parent side: the child's own access (invite, resend, revoke). */
export function StudentAccessCard({ studentId, firstName, email, linked, pendingInvite }: StudentAccessCardProps) {
  const expired = pendingInvite?.expired ?? false;

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">Accès de {firstName}</h2>

      {linked ? (
        <>
          <p className="text-base text-muted-foreground">
            {firstName} a son propre accès{email ? ` (${email})` : ""} : {firstName} peut réserver ses séances, déposer
            ses documents et voir ses comptes-rendus. Vous recevez toujours les confirmations et les paiements restent à
            votre nom.
          </p>
          <ActionButton
            action={revokeStudentAccess}
            fields={{ studentId }}
            confirm={`Retirer l'accès de ${firstName} ? ${firstName} ne pourra plus se connecter.`}
            pendingLabel="Retrait…"
            className="text-destructive hover:text-destructive"
          >
            Retirer l&apos;accès
          </ActionButton>
        </>
      ) : !email ? (
        <p className="text-base text-muted-foreground">
          Ajoutez le courriel de {firstName} dans le profil ci-dessus : {firstName} recevra une invitation pour créer son
          propre accès (réserver ses séances, déposer ses documents).
        </p>
      ) : (
        <>
          <p className="text-base text-muted-foreground">
            {pendingInvite && !expired
              ? `Invitation envoyée à ${email} le ${formatDate(pendingInvite.createdAt)}. ${firstName} n'a pas encore créé son accès.`
              : pendingInvite
                ? `L'invitation envoyée à ${email} a expiré.`
                : `${firstName} n'a pas encore d'accès. Envoyez une invitation à ${email}.`}
          </p>
          <ActionButton action={resendStudentInvite} fields={{ studentId }} pendingLabel="Envoi…">
            {pendingInvite ? "Renvoyer l'invitation" : "Envoyer l'invitation"}
          </ActionButton>
        </>
      )}
    </section>
  );
}
