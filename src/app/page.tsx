import { BookOpenCheck, GraduationCap, MapPin, Monitor, TrendingUp } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

const LEVELS = [
  "Secondaire 1 à 3 : mathématiques et sciences",
  "Secondaire 4 et 5 : CST, TS et SN, physique, chimie",
  "Cégep : calcul différentiel et intégral, algèbre linéaire, mécanique, électricité et magnétisme, chimie",
];

const REASONS = [
  {
    icon: TrendingUp,
    title: "Des résultats concrets",
    body: "Une vingtaine d'élèves accompagnés à Québec, dont plusieurs sont passés de 40 % à plus de 80 % à leurs examens.",
  },
  {
    icon: GraduationCap,
    title: "Une approche structurée",
    body: "Diplômé en génie logiciel de l'Université McGill. Patience, méthode et compréhension plutôt que par cœur.",
  },
  {
    icon: BookOpenCheck,
    title: "L'autonomie comme objectif",
    body: "Votre jeune développe une vraie méthode de travail pour ne plus avoir besoin de tuteur à long terme.",
  },
];

export default function HomePage() {
  return (
    <main className="flex-1">
      <section className="mx-auto w-full max-w-3xl px-5 pt-10 pb-12 sm:pt-20">
        <p className="text-base font-semibold text-primary">Laurent Tutorat · Québec</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Tutorat privé 1:1 en maths et en sciences, du secondaire au cégep
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Pour que votre jeune arrive confiant à ses examens et développe une méthode de travail qui lui servira
          longtemps.
        </p>
        <div className="mt-8 grid gap-3 sm:flex">
          <Button asChild className="h-12 w-full text-base sm:w-auto sm:px-8">
            <Link href="/inscription">Créer mon compte et réserver</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 w-full text-base sm:w-auto sm:px-8">
            <Link href="/connexion">J&apos;ai déjà un compte</Link>
          </Button>
        </div>
      </section>

      <section className="border-y bg-muted/50">
        <div className="mx-auto grid w-full max-w-3xl gap-4 px-5 py-10">
          {REASONS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4 rounded-xl border bg-card p-5">
              <Icon className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
              <div>
                <h2 className="text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-base text-muted-foreground">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-3xl gap-8 px-5 py-10">
        <div>
          <h2 className="text-xl font-semibold">Niveaux et matières</h2>
          <ul className="mt-3 grid gap-2 text-base">
            {LEVELS.map((level) => (
              <li key={level} className="flex gap-2">
                <span aria-hidden className="text-primary">
                  •
                </span>
                {level}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border p-5">
            <h2 className="text-lg font-semibold">Format</h2>
            <p className="mt-2 flex items-center gap-2 text-base">
              <MapPin className="size-5 text-primary" aria-hidden /> En personne à Limoilou
            </p>
            <p className="mt-1 flex items-center gap-2 text-base">
              <Monitor className="size-5 text-primary" aria-hidden /> Ou en ligne, partout au Québec
            </p>
            <p className="mt-2 text-sm text-muted-foreground">Séances de 1 h à 3 h, les soirs de semaine.</p>
          </div>
          <div className="rounded-xl border p-5">
            <h2 className="text-lg font-semibold">Tarif</h2>
            <p className="mt-2 text-3xl font-semibold">
              45 $<span className="text-base font-normal text-muted-foreground"> / heure</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Paiement par virement Interac. Annulation ou déplacement gratuit jusqu&apos;à 24 heures avant la
              séance.
            </p>
          </div>
        </div>

        <Button asChild className="h-12 w-full text-base">
          <Link href="/inscription">Réserver une première séance</Link>
        </Button>
        <p className="text-center text-sm text-muted-foreground">Références disponibles sur demande.</p>
      </section>
    </main>
  );
}
