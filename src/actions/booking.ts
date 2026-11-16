"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { sendBookingEmails } from "@/emails/send-booking-emails";
import { requirePortalUser } from "@/lib/auth/guards";
import { getGoogleBusyIntervals, overlapsBusy, syncSessionsToGoogle } from "@/lib/google/calendar";
import { rpcErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { bookingSchema } from "@/validations/booking";

/** Codes meaning the slots on screen are stale: refresh them so the parent picks again. */
const STALE_SLOT_CODES = new Set(["SLOT_UNAVAILABLE", "MODE_NOT_ALLOWED"]);

/** "sessions.0.minutes" → "sessions": the form shows one message for the whole selection. */
function collapseSessionErrors(errors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(errors)) {
    const field = key.startsWith("sessions") ? "sessions" : key;
    if (!(field in out)) out[field] = message;
  }
  return out;
}

export async function bookSessions(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePortalUser();
  const raw = readFields(formData, ["studentId", "mode", "sessions", "message", "address", "postalCode"] as const);
  const values = { ...raw };
  const supabase = await createClient();

  // The family's parent: emails go to them, and in-person sessions take place at their address.
  const { data: familyRows } = await supabase.rpc("my_family");
  const family = familyRows?.[0];
  if (!family) return { status: "error", message: rpcErrorMessage(null), values };

  // A student account books with the address the parent saved (it cannot change it).
  if (user.student) {
    raw.address = family.address ?? "";
    raw.postalCode = family.postal_code ?? "";
  }

  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = collapseSessionErrors(fieldErrorsFrom(parsed.error));
    if (user.student && (fieldErrors.address || fieldErrors.postalCode)) {
      return {
        status: "error",
        message: "Pour une séance en personne, votre parent doit d'abord inscrire votre adresse dans son profil.",
        values,
      };
    }
    return { status: "error", fieldErrors, values };
  }

  const { studentId, mode, sessions, message, address, postalCode } = parsed.data;

  // The tutor's personal Google events may have appeared since the page was loaded.
  const ranges = sessions.map((s) => ({ start: Date.parse(s.start), end: Date.parse(s.start) + s.minutes * 60000 }));
  const busy = await getGoogleBusyIntervals(
    new Date(Math.min(...ranges.map((r) => r.start))).toISOString(),
    new Date(Math.max(...ranges.map((r) => r.end))).toISOString(),
  );
  if (busy && ranges.some((r) => overlapsBusy(r.start, r.end, busy))) {
    revalidatePath("/portail/reserver");
    return {
      status: "error",
      message: rpcErrorMessage({ message: "SLOT_UNAVAILABLE" }),
      values: { ...values, sessions: "" },
    };
  }

  // book_sessions reads the address from the parent's profile (column grant: address, postal_code).
  if (mode === "in_person" && !user.student) {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ address, postal_code: postalCode })
      .eq("id", user.id);
    if (profileError) return { status: "error", message: rpcErrorMessage(profileError), values };
  }

  // Parents never write to sessions directly: book_sessions checks ownership, availability,
  // duration and mode, and books everything or nothing.
  const { data: booked, error } = await supabase.rpc("book_sessions", {
    p_student_id: studentId,
    p_sessions: sessions.map((s) => ({ starts_at: s.start, duration_minutes: s.minutes, mode })),
    p_parent_message: message,
  });

  if (error || !booked || booked.length === 0) {
    if (STALE_SLOT_CODES.has(error?.message?.trim() ?? "")) {
      revalidatePath("/portail/reserver");
      return { status: "error", message: rpcErrorMessage(error), values: { ...values, sessions: "" } };
    }
    return { status: "error", message: rpcErrorMessage(error), values };
  }

  const [studentResult, settingsResult] = await Promise.all([
    supabase.from("students").select("first_name, last_name, email").eq("id", studentId).single(),
    supabase.from("app_settings").select("interac_email, in_person_address, cancellation_window_hours, late_cancellation_fee_percent").maybeSingle(),
  ]);
  const student = studentResult.data;
  const settings = settingsResult.data;
  const bookedIds = booked.map((s) => s.id);
  after(() => syncSessionsToGoogle(bookedIds));

  if (student && settings) {
    // Sent after the response: a slow or failing SMTP server never delays or undoes the booking.
    after(() =>
      sendBookingEmails({
        studentId,
        sessions: booked.map((s) => ({
          startsAt: s.starts_at,
          endsAt: s.ends_at,
          mode: s.mode,
          priceCents: s.price_cents,
          travelFeeCents: s.travel_fee_cents,
          location: s.location,
        })),
        parentMessage: message,
        student: { firstName: student.first_name, lastName: student.last_name, email: student.email },
        parent: { fullName: family.full_name, email: family.email, phone: family.phone },
        bookedByStudent: user.student !== null,
        settings: {
          interacEmail: settings.interac_email,
          inPersonAddress: settings.in_person_address,
          cancellationWindowHours: settings.cancellation_window_hours,
          lateCancellationFeePercent: settings.late_cancellation_fee_percent,
        },
      }),
    );
  }

  revalidatePath("/portail", "layout");
  revalidatePath("/admin", "layout");
  redirect(`/portail/reserver/confirmation?seances=${booked.map((s) => s.id).join(",")}`);
}
