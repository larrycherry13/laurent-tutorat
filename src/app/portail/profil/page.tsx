import type { Metadata } from "next";
import Link from "next/link";

import { requestAccountDeletion } from "@/actions/profile";
import { ActionButton } from "@/components/forms/action-button";
import { PasswordForm, ProfileForm } from "@/components/profile/profile-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/datetime";

export const metadata: Metadata = { title: "Mon profil" };

export default async function ProfilePage() {
  const user = await requirePortalUser();
  const { profile } = user;

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mon profil</h1>
        <p className="text-base text-muted-foreground break-all">{user.email}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Coordonnées</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm
            fullName={profile.full_name}
            phone={profile.phone}
            address={profile.address}
            postalCode={profile.postal_code}
            showAddress={!user.student}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Mot de passe</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Confidentialité</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-base">
          <p>
            {profile.privacy_consent_at
              ? `Politique de confidentialité acceptée le ${formatDate(profile.privacy_consent_at)}.`
              : "Politique de confidentialité non acceptée."}{" "}
            <Link href="/confidentialite" className="text-primary underline underline-offset-4">
              Lire la politique
            </Link>
          </p>
          {profile.deletion_requested_at ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              Suppression demandée le {formatDate(profile.deletion_requested_at)}. Votre compte sera supprimé d&apos;ici
              30 jours.
            </p>
          ) : (
            <>
              <p className="text-muted-foreground">
                Vous pouvez demander la suppression de votre compte et des renseignements de vos enfants (profils,
                examens, documents). Les renseignements de facturation exigés par la loi sont conservés.
              </p>
              <ActionButton
                action={requestAccountDeletion}
                fields={{}}
                confirm="Demander la suppression de votre compte et de toutes vos données ? Cette action est définitive une fois traitée."
                className="text-destructive hover:text-destructive"
              >
                Demander la suppression de mon compte
              </ActionButton>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
