"use client";

import { useActionState, useTransition } from "react";

import { acceptPrivacyPolicy, changePassword, updateProfile } from "@/actions/profile";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/forms";

type ProfileFormProps = {
  fullName: string;
  phone: string | null;
  address: string | null;
  postalCode: string | null;
  /** Parents only: in-person sessions take place at the parent's address. */
  showAddress: boolean;
};

export function ProfileForm({ fullName, phone, address, postalCode, showAddress }: ProfileFormProps) {
  const [state, action] = useActionState(updateProfile, initialFormState);
  const v = state.values;

  return (
    <form key={JSON.stringify(v ?? {})} action={action} className="grid gap-4" noValidate>
      <FormAlert state={state} />
      <TextField
        name="fullName"
        label="Nom complet"
        autoComplete="name"
        defaultValue={v?.fullName ?? fullName}
        error={state.fieldErrors?.fullName}
      />
      <TextField
        name="phone"
        label="Téléphone (facultatif)"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        defaultValue={v?.phone ?? phone ?? ""}
        error={state.fieldErrors?.phone}
      />
      {showAddress ? (
      <>
      <TextField
        name="address"
        label="Adresse (facultatif)"
        hint="Pour les séances en personne à votre domicile."
        autoComplete="street-address"
        maxLength={200}
        defaultValue={v?.address ?? address ?? ""}
        error={state.fieldErrors?.address}
      />
      <TextField
        name="postalCode"
        label="Code postal (facultatif)"
        autoComplete="postal-code"
        autoCapitalize="characters"
        maxLength={7}
        defaultValue={v?.postalCode ?? postalCode ?? ""}
        error={state.fieldErrors?.postalCode}
      />
      </>
      ) : null}
      <SubmitButton pendingLabel="Enregistrement…">Enregistrer</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, initialFormState);

  return (
    <form key={state.status === "success" ? "done" : "edit"} action={action} className="grid gap-4" noValidate>
      <FormAlert state={state} />
      <TextField
        name="password"
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        hint="Au moins 8 caractères."
        error={state.fieldErrors?.password}
      />
      <TextField
        name="confirmPassword"
        label="Confirmer le mot de passe"
        type="password"
        autoComplete="new-password"
        error={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton variant="outline" pendingLabel="Modification…">
        Changer le mot de passe
      </SubmitButton>
    </form>
  );
}

/** Banner for accounts created before the consent checkbox (Loi 25). */
export function PrivacyConsentBanner() {
  const [pending, startTransition] = useTransition();

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3 px-4 pt-4">
      <div className="grid gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <p className="text-base">
          Pour continuer à utiliser votre portail, veuillez prendre connaissance de notre{" "}
          <a href="/confidentialite" target="_blank" className="text-primary underline underline-offset-4">
            politique de confidentialité
          </a>{" "}
          et l&apos;accepter.
        </p>
        <Button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => void (await acceptPrivacyPolicy()))}
          className="h-12 text-base"
        >
          {pending ? "Un instant…" : "J'accepte"}
        </Button>
      </div>
    </div>
  );
}
