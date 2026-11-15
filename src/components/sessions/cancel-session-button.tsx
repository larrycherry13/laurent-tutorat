"use client";

import { useActionState } from "react";

import { cancelSession } from "@/actions/sessions";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { initialFormState } from "@/lib/forms";

type CancelSessionButtonProps = {
  sessionId: string;
  /** « mercredi 18 novembre à 16 h 00 » */
  label: string;
  /** Inside the cancellation window: the fee the parent accepts by confirming. */
  lateFee?: { amount: string; percent: number; interacEmail: string | null };
};

export function CancelSessionButton({ sessionId, label, lateFee }: CancelSessionButtonProps) {
  const [state, action] = useActionState(cancelSession, initialFormState);

  const confirmMessage = lateFee
    ? `Il reste moins de 24 h avant la séance du ${label}.\n\n` +
      `Des frais d'annulation tardive de ${lateFee.amount} (${lateFee.percent} % de la séance) resteront à payer` +
      (lateFee.interacEmail ? ` par virement Interac à ${lateFee.interacEmail}` : "") +
      ".\n\nAnnuler quand même ?"
    : `Annuler la séance du ${label} ? La plage sera libérée pour d'autres familles.`;

  return (
    <form
      action={action}
      className="grid gap-2"
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      {lateFee ? <input type="hidden" name="acceptLateFee" value="true" /> : null}
      <SubmitButton variant="outline" pendingLabel="Annulation…" className="text-destructive hover:text-destructive">
        {lateFee ? `Annuler (frais de ${lateFee.amount})` : "Annuler cette séance"}
      </SubmitButton>
      {lateFee ? (
        <p className="text-sm text-muted-foreground">
          Moins de 24 h avant la séance : {lateFee.percent} % du montant reste dû en cas d&apos;annulation.
        </p>
      ) : null}
    </form>
  );
}
