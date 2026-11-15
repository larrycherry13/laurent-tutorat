"use client";

import { useActionState } from "react";

import { requestPasswordReset } from "@/actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);

  return (
    <form key={state.values?.email ?? ""} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />
      <TextField
        name="email"
        label="Courriel du compte"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton pendingLabel="Envoi…">Recevoir un code</SubmitButton>
    </form>
  );
}
