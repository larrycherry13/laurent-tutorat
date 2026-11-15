"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { sendBookingEmails } from "@/emails/send-booking-emails";
import { requireParent } from "@/lib/auth/guards";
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
  const user = await requireParent();
  const raw = readFields(formData, ["studentId", "mode", "sessions", "message"] as const);
  const values = { ...raw };

  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: collapseSessionErrors(fieldErrorsFrom(parsed.error)), values };
  }

  const { studentId, mode, sessions, message } = parsed.data;
  const supabase = await createClient();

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
    supabase.from("students").select("first_name, last_name").eq("id", studentId).single(),
    supabase.from("app_settings").select("interac_email, in_person_address, cancellation_window_hours, late_cancellation_fee_percent").maybeSingle(),
  ]);
  const student = studentResult.data;
  const settings = settingsResult.data;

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
        })),
        parentMessage: message,
        student: { firstName: student.first_name, lastName: student.last_name },
        parent: { fullName: user.profile.full_name, email: user.email, phone: user.profile.phone },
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
