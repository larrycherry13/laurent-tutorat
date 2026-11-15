"use client";

import { useActionState } from "react";

import { updatePassword } from "@/actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";

export function NewPasswordForm() {
  const [state, action] = useActionState(updatePassword, initialFormState);

  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />
      <TextField
        name="password"
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        required
        hint="Au moins 8 caractères."
        error={state.fieldErrors?.password}
      />
      <TextField
        name="confirmPassword"
        label="Confirmer le mot de passe"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
    </form>
  );
}
