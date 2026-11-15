import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyCodeForm } from "@/components/auth/verify-code-form";
import { safeNextPath } from "@/lib/auth/paths";
import { emailOnlySchema, VERIFY_MODES, type VerifyMode } from "@/validations/auth";

export const metadata: Metadata = { title: "Entrer le code" };

const COPY: Record<VerifyMode, { title: string; lead: string }> = {
  signup: {
    title: "Confirmez votre courriel",
    lead: "Pour activer votre compte, entrez le code à 6 chiffres envoyé à",
  },
  login: {
    title: "Entrez votre code",
    lead: "Nous avons envoyé un code de connexion à",
  },
  recovery: {
    title: "Réinitialiser le mot de passe",
    lead: "Entrez le code à 6 chiffres envoyé à",
  },
};

function isVerifyMode(value: unknown): value is VerifyMode {
  return typeof value === "string" && (VERIFY_MODES as readonly string[]).includes(value);
}

export default async function VerifyPage({ searchParams }: PageProps<"/verifier">) {
  const params = await searchParams;
  const mode = params.mode;
  const emailParse = emailOnlySchema.safeParse({ email: params.email });

  if (!isVerifyMode(mode) || !emailParse.success) {
    redirect("/connexion");
  }

  const email = emailParse.data.email;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const copy = COPY[mode];

  return (
    <AuthShell
      title={copy.title}
      description={
        <p>
          {copy.lead} <strong className="break-all text-foreground">{email}</strong>.
        </p>
      }
      footer={
        <Link
          href={mode === "signup" ? "/inscription" : "/connexion"}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Mauvaise adresse ? Recommencer
        </Link>
      }
    >
      <VerifyCodeForm email={email} mode={mode} next={next} />
    </AuthShell>
  );
}
