"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { requestLoginCode, signInWithPassword } from "@/actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/forms";

type Method = "password" | "code";

export function SignInForm({ next, initialMessage }: { next: string | null; initialMessage?: string }) {
  const [method, setMethod] = useState<Method>("password");
  const [passwordState, passwordAction] = useActionState(signInWithPassword, initialFormState);
  const [codeState, codeAction] = useActionState(requestLoginCode, initialFormState);
  const [email, setEmail] = useState("");

  const state = method === "password" ? passwordState : codeState;
  const shownState =
    state.status === "idle" && initialMessage ? { status: "error" as const, message: initialMessage } : state;

  return (
    <div className="grid gap-6">
      <FormAlert state={shownState} />

      {method === "password" ? (
        <form action={passwordAction} className="grid gap-5" noValidate>
          <input type="hidden" name="next" value={next ?? ""} />
          <TextField
            name="email"
            label="Courriel"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={passwordState.fieldErrors?.email}
          />
          <div className="grid gap-2">
            <TextField
              name="password"
              label="Mot de passe"
              type="password"
              autoComplete="current-password"
              required
              error={passwordState.fieldErrors?.password}
            />
            <Link
              href="/mot-de-passe-oublie"
              className="justify-self-end py-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Mot de passe oublié ?
            </Link>
          </div>
          <SubmitButton pendingLabel="Connexion…">Se connecter</SubmitButton>
        </form>
      ) : (
        <form action={codeAction} className="grid gap-5" noValidate>
          <input type="hidden" name="next" value={next ?? ""} />
          <TextField
            name="email"
            label="Courriel"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            hint="Vous recevrez un code à 6 chiffres à entrer sur la page suivante."
            error={codeState.fieldErrors?.email}
          />
          <SubmitButton pendingLabel="Envoi du code…">Recevoir un code</SubmitButton>
        </form>
      )}

      <Button
        type="button"
        variant="outline"
        className="h-12 w-full text-base"
        onClick={() => setMethod(method === "password" ? "code" : "password")}
      >
        {method === "password" ? "Me connecter avec un code par courriel" : "Me connecter avec mon mot de passe"}
      </Button>
    </div>
  );
}
