"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { sendSessionMovedNotice } from "@/emails/admin-notices";
import { sendCancellationNotice } from "@/emails/session-cancelled-notification";
import { requirePortalUser } from "@/lib/auth/guards";
import { getGoogleBusyIntervals, overlapsBusy, syncSessionToGoogle } from "@/lib/google/calendar";
import { rpcErrorMessage } from "@/lib/errors";
import { readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { sessionIdSchema } from "@/validations/booking";

/**
 * Parent cancels one of their sessions. cancel_session enforces ownership, refuses started
 * sessions and, inside the cancellation window, requires acceptLateFee=true and records the fee.
 */
export async function cancelSession(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePortalUser();

  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!id.success) {
    return { status: "error", message: "Cette séance est introuvable." };
  }

  const supabase = await createClient();
  const { data: session, error } = await supabase.rpc("cancel_session", {
    p_session_id: id.data,
    p_accept_late_fee: formData.get("acceptLateFee") === "true",
  });

  if (error || !session) {
    // The session crossed into the window while the page was open: refresh so the fee shows.
    if (error?.message?.trim() === "LATE_CANCELLATION_FEE") revalidatePath("/portail");
    return { status: "error", message: rpcErrorMessage(error) };
  }

  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name")
    .eq("id", session.student_id)
    .maybeSingle();

  // Sent after the response: email trouble never blocks or undoes the cancellation.
  after(() =>
    sendCancellationNotice({
      startsAt: session.starts_at,
      endsAt: session.ends_at,
      mode: session.mode,
      priceCents: session.price_cents,
      lateFeeCents: session.cancellation_fee_cents,
      alreadyPaid: session.payment_status === "paid",
      studentFullName: student ? `${student.first_name} ${student.last_name}` : "Élève",
      parentName: user.profile.full_name,
      parentEmail: user.email,
    }),
  );

  after(() => syncSessionToGoogle(session.id));

  revalidatePath("/portail", "layout");
  revalidatePath("/admin", "layout");
  redirect(session.cancellation_fee_cents ? "/portail?annulation=tardive" : "/portail?annulation=ok");
}

const newStartSchema = z.iso.datetime({ offset: true, error: "Choisissez une nouvelle heure." });

/** Parent moves a session; reschedule_session keeps the duration and applies the window and daily limit. */
export async function rescheduleSession(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePortalUser();
  const raw = readFields(formData, ["sessionId", "newStart"] as const);
  const id = sessionIdSchema.safeParse(raw.sessionId);
  if (!id.success) return { status: "error", message: "Cette séance est introuvable." };
  const newStart = newStartSchema.safeParse(raw.newStart);
  if (!newStart.success) return { status: "error", message: "Choisissez une nouvelle heure." };

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("sessions")
    .select("starts_at, ends_at")
    .eq("id", id.data)
    .maybeSingle();

  if (before) {
    const startMs = Date.parse(newStart.data);
    const endMs = startMs + (Date.parse(before.ends_at) - Date.parse(before.starts_at));
    const busy = await getGoogleBusyIntervals(new Date(startMs).toISOString(), new Date(endMs).toISOString());
    if (busy && overlapsBusy(startMs, endMs, busy)) {
      revalidatePath(`/portail/seances/${id.data}/deplacer`);
      return { status: "error", message: rpcErrorMessage({ message: "SLOT_UNAVAILABLE" }) };
    }
  }

  const { data: session, error } = await supabase.rpc("reschedule_session", {
    p_session_id: id.data,
    p_new_starts_at: newStart.data,
  });
  if (error || !session) {
    revalidatePath(`/portail/seances/${id.data}/deplacer`);
    return { status: "error", message: rpcErrorMessage(error) };
  }

  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name")
    .eq("id", session.student_id)
    .maybeSingle();

  if (before) {
    after(() =>
      sendSessionMovedNotice({
        sessionId: session.id,
        studentFullName: student ? `${student.first_name} ${student.last_name}` : "Élève",
        parentName: user.profile.full_name,
        parentEmail: user.email,
        oldStartsAt: before.starts_at,
        newStartsAt: session.starts_at,
      }),
    );
  }

  after(() => syncSessionToGoogle(session.id));

  revalidatePath("/portail", "layout");
  revalidatePath("/admin", "layout");
  redirect(`/portail/seances/${session.id}?deplacee=1`);
}
