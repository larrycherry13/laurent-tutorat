import type { Metadata } from "next";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function AdminHomePage() {
  const user = await requireAdmin();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const [parents, students, upcoming, unpaid] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "parent"),
    supabase.from("students").select("id", { count: "exact", head: true }).is("archived_at", null),
    supabase
      .from("sessions")
      .select("id", { count: "exact", head: true })
      .eq("status", "booked")
      .gte("starts_at", nowIso),
    supabase
      .from("sessions")
      .select("amount_due_cents")
      .eq("payment_status", "pending")
      .gt("amount_due_cents", 0)
      .lt("starts_at", nowIso),
  ]);

  const unpaidRows = unpaid.data ?? [];
  const unpaidTotal = unpaidRows.reduce((sum, row) => sum + row.amount_due_cents, 0);

  const stats = [
    { label: "Familles inscrites", value: String(parents.count ?? 0) },
    { label: "Élèves actifs", value: String(students.count ?? 0) },
    { label: "Séances à venir", value: String(upcoming.count ?? 0) },
    {
      label: "Virements à recevoir (séances passées et frais d'annulation)",
      value: `${formatCents(unpaidTotal)} · ${unpaidRows.length}`,
    },
  ];

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        Bonjour {user.profile.full_name.split(" ")[0] || "Laurent"}
      </h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tabular-nums">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
