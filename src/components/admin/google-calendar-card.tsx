import { CalendarCheck } from "lucide-react";

import { disconnectGoogle, resyncGoogle } from "@/actions/google";
import { ActionButton } from "@/components/forms/action-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/datetime";

const RESULT_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "Google Agenda est connecté. Vos séances à venir y sont ajoutées." },
  refuse: { ok: false, text: "Connexion annulée : l'accès n'a pas été autorisé dans Google." },
  erreur: { ok: false, text: "La connexion à Google n'a pas fonctionné. Réessayez." },
  configuration: { ok: false, text: "Ajoutez d'abord GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans Vercel." },
};

type GoogleCalendarCardProps = {
  configured: boolean;
  status: { google_email: string | null; connected_at: string } | null;
  result?: string;
};

export function GoogleCalendarCard({ configured, status, result }: GoogleCalendarCardProps) {
  const message = result ? RESULT_MESSAGES[result] : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <CalendarCheck className="size-5 text-primary" aria-hidden />
          Google Agenda
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-base">
        {message ? (
          <p className={message.ok ? "font-medium text-success" : "font-medium text-destructive"} role="status">
            {message.text}
          </p>
        ) : null}

        {status ? (
          <>
            <p>
              Connecté{status.google_email ? ` à ${status.google_email}` : ""} depuis le {formatDate(status.connected_at)}.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Chaque séance réservée, déplacée ou annulée est mise à jour dans votre agenda.</li>
              <li>Vos rendez-vous personnels bloquent automatiquement ces heures pour les parents.</li>
            </ul>
            <div className="grid gap-3 sm:grid-cols-2">
              <ActionButton action={resyncGoogle} fields={{}} pendingLabel="Synchronisation…">
                Resynchroniser les séances à venir
              </ActionButton>
              <ActionButton
                action={disconnectGoogle}
                fields={{}}
                confirm="Déconnecter Google Agenda ? Les événements déjà créés restent dans votre agenda."
                className="text-destructive hover:text-destructive"
              >
                Déconnecter
              </ActionButton>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              Reliez votre agenda Google : les séances y apparaissent automatiquement, et vos rendez-vous personnels
              empêchent les réservations à ces heures.
            </p>
            {configured ? (
              <Button asChild className="h-12 text-base">
                {/* A plain <a>: this route redirects to Google, it is not a page. */}
                <a href="/api/google/connect">Connecter Google Agenda</a>
              </Button>
            ) : (
              <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                Configuration requise : ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans les variables
                d&apos;environnement (Vercel et .env.local), puis redéployez.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
