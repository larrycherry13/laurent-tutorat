"use client";

import Link from "next/link";
import { useActionState } from "react";

import { claimStudentInvite, studentSignUp } from "@/actions/invitations";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";

/** Account creation for an invited child: the email is fixed by the invitation. */
export function StudentSignUpForm({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(studentSignUp, initialFormState);
  const v = state.values ?? {};

  return (
    <form key={JSON.stringify(v)} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />
      <input type="hidden" name="token" value={token} />

      <div className="grid gap-1 rounded-lg border bg-muted/40 p-3">
        <span className="text-sm text-muted-foreground">Courriel</span>
        <span className="text-base font-medium break-all">{email}</span>
      </div>
      <TextField
        name="fullName"
        label="Votre prénom et nom"
        autoComplete="name"
        required
        defaultValue={v.fullName}
        error={state.fieldErrors?.fullName}
      />
      <TextField
        name="password"
        label="Choisissez un mot de passe"
        type="password"
        autoComplete="new-password"
        required
        hint="Au moins 8 caractères."
        error={state.fieldErrors?.password}
      />

      <div className="grid gap-2">
        <label className="flex cursor-pointer items-start gap-3 text-base">
          <input
            type="checkbox"
            name="privacyConsent"
            value="on"
            required
            defaultChecked={v.privacyConsent === "on"}
            aria-invalid={state.fieldErrors?.privacyConsent ? true : undefined}
            aria-describedby={state.fieldErrors?.privacyConsent ? "field-privacyConsent-error" : undefined}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span>
            J&apos;accepte la{" "}
            <Link href="/confidentialite" target="_blank" className="text-primary underline underline-offset-4">
              politique de confidentialité
            </Link>
            .
          </span>
        </label>
        {state.fieldErrors?.privacyConsent ? (
          <p id="field-privacyConsent-error" className="text-sm font-medium text-destructive">
            {state.fieldErrors.privacyConsent}
          </p>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Création de l'accès…">Créer mon accès</SubmitButton>
    </form>
  );
}

/** Signed in with the invited email: one tap links the account to the child's profile. */
export function ClaimInviteForm({ token }: { token: string }) {
  const [state, action] = useActionState(claimStudentInvite, initialFormState);

  return (
    <form action={action} className="grid gap-4">
      <FormAlert state={state} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton pendingLabel="Activation…">Activer mon accès</SubmitButton>
    </form>
  );
}
