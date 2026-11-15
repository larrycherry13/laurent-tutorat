import type { Metadata } from "next";

import { deleteAvailabilityBlock, deleteAvailabilityRule } from "@/actions/admin-settings";
import { AvailabilityBlockForm, AvailabilityRuleForm } from "@/components/admin/availability-forms";
import { ActionButton } from "@/components/forms/action-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import { SESSION_MODE_LABELS } from "@/lib/catalog";
import { formatDateTime, formatLocalTime, toLocalDateKey } from "@/lib/datetime";
import { listAvailability } from "@/queries/admin";

export const metadata: Metadata = { title: "Disponibilités" };

const WEEKDAY_LABELS = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export default async function AdminAvailabilityPage() {
  await requireAdmin();
  const { rules, blocks } = await listAvailability();
  const todayKey = toLocalDateKey(new Date());

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Disponibilités</h1>
        <p className="text-base text-muted-foreground">
          Les parents voient des cases de 30 minutes dans ces plages, moins les séances déjà réservées et les périodes
          bloquées.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Chaque semaine</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {rules.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune plage : personne ne peut réserver.</p>
          ) : (
            <ul className="grid gap-2">
              {rules.map((rule) => (
                <li key={rule.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="text-base font-medium">
                      {WEEKDAY_LABELS[rule.weekday]} · {formatLocalTime(rule.start_time)} à {formatLocalTime(rule.end_time)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {rule.allowed_modes.map((m) => SESSION_MODE_LABELS[m]).join(" ou ")}
                    </p>
                  </div>
                  <ActionButton
                    action={deleteAvailabilityRule}
                    fields={{ ruleId: rule.id }}
                    confirm="Retirer cette plage ? Les séances déjà réservées restent en place."
                    className="sm:w-auto"
                  >
                    Retirer
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-lg border p-4">
            <summary className="cursor-pointer text-base font-medium">Ajouter une plage</summary>
            <div className="pt-4">
              <AvailabilityRuleForm />
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Périodes bloquées (vacances, rendez-vous…)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {blocks.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune période bloquée à venir.</p>
          ) : (
            <ul className="grid gap-2">
              {blocks.map((block) => (
                <li key={block.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="text-base font-medium first-letter:uppercase">
                      {formatDateTime(block.starts_at)} → {formatDateTime(block.ends_at)}
                    </p>
                    {block.reason ? <p className="text-sm text-muted-foreground">{block.reason}</p> : null}
                  </div>
                  <ActionButton
                    action={deleteAvailabilityBlock}
                    fields={{ blockId: block.id }}
                    confirm="Retirer ce blocage ? La période redeviendra réservable."
                    className="sm:w-auto"
                  >
                    Retirer
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-lg border p-4" open={blocks.length === 0}>
            <summary className="cursor-pointer text-base font-medium">Bloquer une période</summary>
            <div className="pt-4">
              <AvailabilityBlockForm todayKey={todayKey} />
            </div>
          </details>
          <p className="text-sm text-muted-foreground">
            Bloquer une période n&apos;annule pas les séances déjà réservées : annulez-les une par une depuis le calendrier.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
