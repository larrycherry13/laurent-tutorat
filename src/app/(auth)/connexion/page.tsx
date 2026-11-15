import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { safeNextPath } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Connexion" };

const LINK_ERRORS: Record<string, string> = {
  "lien-invalide": "Ce lien n'est pas valide. Connectez-vous ou demandez un nouveau code.",
  "lien-expire": "Ce lien est expiré ou a déjà été utilisé. Connectez-vous ou demandez un nouveau code.",
  "lien-autre-navigateur":
    "Si vous venez de confirmer votre courriel, c'est fait : connectez-vous ici avec votre mot de passe.",
};

export default async function SignInPage({ searchParams }: PageProps<"/connexion">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const errorKey = typeof params.erreur === "string" ? params.erreur : null;

  return (
    <AuthShell
      title="Connexion"
      description="Accédez à vos réservations et aux suivis de votre enfant."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="font-medium text-primary underline-offset-4 hover:underline">
            Créer un compte
          </Link>
        </>
      }
    >
      <SignInForm next={next} initialMessage={errorKey ? LINK_ERRORS[errorKey] : undefined} />
    </AuthShell>
  );
}
