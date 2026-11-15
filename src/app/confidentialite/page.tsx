import type { Metadata } from "next";
import Link from "next/link";

import { getEmailEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Politique de confidentialité" };

const UPDATED_ON = "16 novembre 2026";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="grid gap-2 text-base leading-relaxed">{children}</div>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  const contact = getEmailEnv()?.adminNotificationEmail ?? null;

  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 gap-8 px-5 py-10">
      <div className="grid gap-2">
        <Link href="/" className="text-base font-semibold text-primary">
          Laurent Tutorat
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Politique de confidentialité</h1>
        <p className="text-sm text-muted-foreground">Dernière mise à jour : {UPDATED_ON}</p>
      </div>

      <Section title="Qui sommes-nous">
        <p>
          Laurent Tutorat offre du tutorat privé en mathématiques et en sciences à Québec. Laurent, le tuteur, est le
          responsable de la protection des renseignements personnels au sens de la Loi sur la protection des
          renseignements personnels dans le secteur privé (Loi 25).
        </p>
        {contact ? (
          <p>
            Pour toute question ou demande : <a className="text-primary underline underline-offset-4" href={`mailto:${contact}`}>{contact}</a>.
          </p>
        ) : null}
      </Section>

      <Section title="Renseignements recueillis">
        <ul className="list-disc space-y-1 pl-5">
          <li>Parent : nom, courriel, téléphone (facultatif), façon dont vous avez connu le service.</li>
          <li>
            Enfant : prénom, nom, niveau scolaire, séquence et matières, école (facultatif), difficultés et objectifs
            que vous choisissez d&apos;indiquer.
          </li>
          <li>Séances : dates, format, messages, statut de paiement (aucune donnée bancaire n&apos;est conservée).</li>
          <li>Examens notés au calendrier, documents que vous déposez et comptes-rendus des séances.</li>
        </ul>
      </Section>

      <Section title="Pourquoi">
        <p>
          Uniquement pour offrir le tutorat : préparer les séances, gérer les réservations, les rappels et les paiements,
          et vous informer du progrès de votre enfant. Vos renseignements ne sont jamais vendus ni utilisés pour de la
          publicité.
        </p>
      </Section>

      <Section title="Qui y a accès">
        <p>
          Seulement vous et Laurent. Chaque famille ne voit que ses propres renseignements. Les données sont hébergées
          par des fournisseurs de services : Supabase (base de données et fichiers), Vercel (site Web) et Google
          (envoi des courriels). Ces fournisseurs peuvent stocker les données à l&apos;extérieur du Québec ; ils sont
          tenus de les protéger et ne peuvent pas les utiliser à leurs propres fins.
        </p>
      </Section>

      <Section title="Sécurité">
        <p>
          Accès protégé par mot de passe, connexions chiffrées, documents stockés dans un espace privé accessible
          uniquement par des liens temporaires. Le site n&apos;utilise que les témoins (cookies) nécessaires à la
          connexion, aucun témoin publicitaire.
        </p>
      </Section>

      <Section title="Conservation">
        <p>
          Les renseignements sont conservés tant que votre compte est actif. Sur demande de suppression, ils sont
          supprimés dans un délai de 30 jours, sauf les renseignements de facturation que la loi oblige à conserver (en
          général 6 ans).
        </p>
      </Section>

      <Section title="Vos droits">
        <p>
          Vous pouvez en tout temps consulter et corriger vos renseignements (dans votre portail), retirer votre
          consentement ou demander la suppression de votre compte depuis la page « Mon profil ». Vous pouvez aussi porter
          plainte à la Commission d&apos;accès à l&apos;information du Québec.
        </p>
      </Section>

      <Section title="Incident de confidentialité">
        <p>
          En cas d&apos;incident présentant un risque de préjudice sérieux, les personnes concernées et la Commission
          d&apos;accès à l&apos;information seront avisées, comme le prévoit la loi.
        </p>
      </Section>
    </main>
  );
}
