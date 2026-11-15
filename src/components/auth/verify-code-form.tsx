"use client";

import { useActionState } from "react";

import { resendCode, verifyCode } from "@/actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { initialFormState } from "@/lib/forms";
import type { VerifyMode } from "@/validations/auth";

type VerifyCodeFormProps = {
  email: string;
  mode: VerifyMode;
  next: string | null;
};

export function VerifyCodeForm({ email, mode, next }: VerifyCodeFormProps) {
  const [verifyState, verifyAction] = useActionState(verifyCode, initialFormState);
  const [resendState, resendAction] = useActionState(resendCode, initialFormState);

  return (
    <div className="grid gap-8">
      <form action={verifyAction} className="grid gap-5" noValidate>
        <FormAlert state={verifyState} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="next" value={next ?? ""} />
        <TextField
          name="code"
          label="Code à 6 chiffres"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={10}
          required
          autoFocus
          placeholder="123456"
          className="h-14 text-center font-mono text-2xl tracking-[0.4em]"
          error={verifyState.fieldErrors?.code}
        />
        <SubmitButton pendingLabel="Vérification…">Valider le code</SubmitButton>
      </form>

      <form action={resendAction} className="grid gap-3">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="mode" value={mode} />
        <FormAlert state={resendState} />
        <p className="text-center text-sm text-muted-foreground">
          Rien reçu après 2 minutes ? Vérifiez vos courriels indésirables, puis :
        </p>
        <SubmitButton variant="outline" pendingLabel="Envoi…">
          Renvoyer un code
        </SubmitButton>
      </form>
    </div>
  );
}
