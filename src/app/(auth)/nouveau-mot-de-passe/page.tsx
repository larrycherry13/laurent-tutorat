import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { requireUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function NewPasswordPage() {
  const user = await requireUser("/nouveau-mot-de-passe");

  return (
    <AuthShell
      title="Choisissez un nouveau mot de passe"
      description={
        <p>
          Compte : <strong className="break-all text-foreground">{user.email}</strong>
        </p>
      }
    >
      <NewPasswordForm />
    </AuthShell>
  );
}
