"use client";

import { useActionState } from "react";

import { adminCancelSession } from "@/actions/admin-sessions";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import { initialFormState } from "@/lib/forms";

export function AdminCancelForm({ sessionId }: { sessionId: string }) {
  const [state, action] = useActionState(adminCancelSession, initialFormState);

  return (
    <form
      action={action}
      className="grid gap-3"
      onSubmit={(event) => {
        if (!window.confirm("Annuler cette séance ? Le parent recevra un courriel, sans frais.")) event.preventDefault();
      }}
    >
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <TextareaField
        name="reason"
        label="Motif envoyé au parent (facultatif)"
        rows={2}
        maxLength={500}
        error={state.fieldErrors?.reason}
      />
      <SubmitButton variant="outline" pendingLabel="Annulation…" className="text-destructive hover:text-destructive">
        Annuler la séance
      </SubmitButton>
    </form>
  );
}
