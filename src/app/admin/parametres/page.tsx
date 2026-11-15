import type { Metadata } from "next";

import { SettingsForm } from "@/components/admin/settings-form";
import { requireAdmin } from "@/lib/auth/guards";
import { getAppSettings } from "@/queries/admin";

export const metadata: Metadata = { title: "Paramètres" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const s = await getAppSettings();

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="text-base text-muted-foreground">Ces réglages s&apos;appliquent immédiatement aux nouvelles réservations.</p>
      </div>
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
        }}
      />
    </div>
  );
}
