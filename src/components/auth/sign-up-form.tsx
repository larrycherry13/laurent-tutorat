"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signUp } from "@/actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Label } from "@/components/ui/label";
import { REFERRAL_SOURCE_LABELS, REFERRAL_SOURCES } from "@/lib/catalog";
import { initialFormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

export function SignUpForm() {
  const [state, action] = useActionState(signUp, initialFormState);
  const v = state.values ?? {};
  const referralError = state.fieldErrors?.referralSource;

  return (
    // key forces inputs to remount with the echoed values after each submission
    <form key={JSON.stringify(v)} action={action} className="grid gap-5" noValidate>
      <FormAlert state={state} />

      <TextField
        name="fullName"
        label="Votre nom complet"
        autoComplete="name"
        required
        defaultValue={v.fullName}
        error={state.fieldErrors?.fullName}
      />
      <TextField
        name="email"
        label="Courriel"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={v.email}
        error={state.fieldErrors?.email}
      />
      <TextField
        name="phone"
        label="Téléphone (facultatif)"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        placeholder="418 555-1234"
        defaultValue={v.phone}
        hint="Utile si je dois vous joindre rapidement avant une séance."
        error={state.fieldErrors?.phone}
      />
      <TextField
        name="password"
        label="Mot de passe"
        type="password"
        autoComplete="new-password"
        required
        hint="Au moins 8 caractères."
        error={state.fieldErrors?.password}
      />

      <div className="grid gap-2">
        <Label htmlFor="field-referralSource" className="text-base">
          Comment avez-vous entendu parler de moi ?
        </Label>
        <select
          id="field-referralSource"
          name="referralSource"
          required
          defaultValue={v.referralSource ?? ""}
          aria-invalid={referralError ? true : undefined}
          aria-describedby={referralError ? "field-referralSource-error" : undefined}
          className={cn(
            "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none",
            "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "aria-invalid:border-destructive",
          )}
        >
          <option value="" disabled>
            Choisir…
          </option>
          {REFERRAL_SOURCES.map((source) => (
            <option key={source} value={source}>
              {REFERRAL_SOURCE_LABELS[source]}
            </option>
          ))}
        </select>
        {referralError ? (
          <p id="field-referralSource-error" className="text-sm font-medium text-destructive">
            {referralError}
          </p>
        ) : null}
      </div>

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
            </Link>{" "}
            et le traitement des renseignements de mon enfant pour le tutorat.
          </span>
        </label>
        {state.fieldErrors?.privacyConsent ? (
          <p id="field-privacyConsent-error" className="text-sm font-medium text-destructive">
            {state.fieldErrors.privacyConsent}
          </p>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Création du compte…">Créer mon compte</SubmitButton>
    </form>
  );
}
