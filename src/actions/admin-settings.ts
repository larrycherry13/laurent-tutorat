"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { addDaysToDateKey } from "@/lib/datetime";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { availabilityBlockSchema, availabilityRuleSchema, settingsSchema } from "@/validations/admin";

const GENERIC_ERROR = "L'enregistrement n'a pas fonctionné. Réessayez dans quelques instants.";
const idSchema = z.uuid();

function refreshAvailability() {
  revalidatePath("/admin/disponibilites");
  revalidatePath("/portail/reserver");
}

// -----------------------------------------------------------------------------
// Settings
// -----------------------------------------------------------------------------
const SETTINGS_FIELDS = [
  "interacEmail",
  "hourlyRate",
  "inPersonAddress",
  "onlineMeetingUrl",
  "bookingMinNoticeHours",
  "cancellationWindowHours",
  "bookingHorizonDays",
  "dailyLimitMinutes",
  "lateCancellationFeePercent",
  "travelBufferMinutes",
  "travelFee",
  "inPersonPostalPrefixes",
] as const;

export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = readFields(formData, SETTINGS_FIELDS);
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };

  const d = parsed.data;
  const supabase = await createClient();
  // Singleton row (id = true): upsert also covers a database where seed.sql was never run.
  const { error } = await supabase.from("app_settings").upsert({
    id: true,
    interac_email: d.interacEmail,
    session_price_cents: d.hourlyRate,
    in_person_address: d.inPersonAddress,
    online_meeting_url: d.onlineMeetingUrl,
    booking_min_notice_hours: d.bookingMinNoticeHours,
    cancellation_window_hours: d.cancellationWindowHours,
    booking_horizon_days: d.bookingHorizonDays,
    daily_limit_minutes: d.dailyLimitMinutes,
    late_cancellation_fee_percent: d.lateCancellationFeePercent,
    travel_buffer_minutes: d.travelBufferMinutes,
    travel_fee_cents: d.travelFee,
    in_person_postal_prefixes: d.inPersonPostalPrefixes,
  });
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  revalidatePath("/", "layout");
  return { status: "success", message: "Paramètres enregistrés.", values };
}

// -----------------------------------------------------------------------------
// Weekly availability rules
// -----------------------------------------------------------------------------
export async function addAvailabilityRule(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const raw = {
    ...readFields(formData, ["startTime", "endTime"] as const),
    weekdays: formData.getAll("weekdays").map(String),
    modes: formData.getAll("modes").map(String),
  };
  const parsed = availabilityRuleSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const { weekdays, startTime, endTime, modes } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("availability_rules").insert(
    weekdays.map((weekday) => ({ weekday, start_time: startTime, end_time: endTime, allowed_modes: modes })),
  );
  if (error) return { status: "error", message: GENERIC_ERROR };

  refreshAvailability();
  return { status: "success", message: "Disponibilité ajoutée." };
}

export async function deleteAvailabilityRule(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = idSchema.safeParse(formData.get("ruleId"));
  if (!id.success) return { status: "error", message: "Plage introuvable." };

  const supabase = await createClient();
  const { error } = await supabase.from("availability_rules").delete().eq("id", id.data);
  if (error) return { status: "error", message: GENERIC_ERROR };

  refreshAvailability();
  return { status: "success", message: "Plage retirée. Les séances déjà réservées restent en place." };
}

// -----------------------------------------------------------------------------
// One-off blocks (vacation, appointments…)
// -----------------------------------------------------------------------------
export async function addAvailabilityBlock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = readFields(formData, ["startDate", "endDate", "startTime", "endTime", "reason"] as const);
  const parsed = availabilityBlockSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };

  const { startDate, endDate, startTime, endTime, reason } = parsed.data;
  // Local wall-clock times: PostgreSQL resolves the zone name (DST included).
  const startsAt = `${startDate} ${startTime || "00:00"}:00 America/Toronto`;
  const endsAt = endTime
    ? `${endDate} ${endTime}:00 America/Toronto`
    : `${addDaysToDateKey(endDate, 1)} 00:00:00 America/Toronto`;

  const supabase = await createClient();
  const { error } = await supabase.from("availability_blocks").insert({ starts_at: startsAt, ends_at: endsAt, reason });
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  refreshAvailability();
  return { status: "success", message: "Période bloquée. Elle n'est plus réservable." };
}

export async function deleteAvailabilityBlock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = idSchema.safeParse(formData.get("blockId"));
  if (!id.success) return { status: "error", message: "Blocage introuvable." };

  const supabase = await createClient();
  const { error } = await supabase.from("availability_blocks").delete().eq("id", id.data);
  if (error) return { status: "error", message: GENERIC_ERROR };

  refreshAvailability();
  return { status: "success", message: "Blocage retiré." };
}
