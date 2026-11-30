import type { Metadata } from "next";

import { GoogleCalendarCard } from "@/components/admin/google-calendar-card";
import { SettingsForm } from "@/components/admin/settings-form";
import { requireAdmin } from "@/lib/auth/guards";
import { getGoogleEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/queries/admin";

export const metadata: Metadata = { title: "Paramètres" };

export default async function AdminSettingsPage({ searchParams }: PageProps<"/admin/parametres">) {
  await requireAdmin();
  const { google } = await searchParams;
  const supabase = await createClient();
  const [s, googleStatus] = await Promise.all([getAppSettings(), supabase.rpc("google_integration_status")]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="text-base text-muted-foreground">Ces réglages s&apos;appliquent immédiatement aux nouvelles réservations.</p>
      </div>
      <GoogleCalendarCard
        configured={getGoogleEnv() !== null}
        status={googleStatus.data?.[0] ?? null}
        result={typeof google === "string" ? google : undefined}
      />
      <SettingsForm
        initial={{
          interacEmail: s?.interac_email ?? "",
          hourlyRate: s ? (s.session_price_cents / 100).toFixed(2).replace(".", ",") : "45,00",
          inPersonAddress: s?.in_person_address ?? "",
          onlineMeetingUrl: s?.online_meeting_url ?? "",
          bookingMinNoticeHours: String(s?.booking_min_notice_hours ?? 24),
          cancellationWindowHours: String(s?.cancellation_window_hours ?? 24),
          bookingHorizonDays: String(s?.booking_horizon_days ?? 60),
          dailyLimitMinutes: String(s?.daily_limit_minutes ?? 120),
          lateCancellationFeePercent: String(s?.late_cancellation_fee_percent ?? 50),
          travelBufferMinutes: String(s?.travel_buffer_minutes ?? 15),
          travelFee: s ? (s.travel_fee_cents / 100).toFixed(2).replace(".", ",") : "10,00",
          inPersonPostalPrefixes: (s?.in_person_postal_prefixes ?? ["G1J", "G1L"]).join(", "),
        }}
      />
    </div>
  );
}
