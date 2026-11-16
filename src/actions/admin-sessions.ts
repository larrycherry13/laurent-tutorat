"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { sendReportPublished, sendTutorCancellation } from "@/emails/parent-notices";
import { requireAdmin } from "@/lib/auth/guards";
import { syncSessionToGoogle } from "@/lib/google/calendar";
import { rpcErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import {
  adminCancelSchema,
  optionalUrl,
  paymentStatusUpdateSchema,
  sessionReportSchema,
  sessionStatusUpdateSchema,
} from "@/validations/admin";
import { sessionIdSchema } from "@/validations/booking";

const GENERIC_ERROR = "L'enregistrement n'a pas fonctionné. Réessayez dans quelques instants.";
const NOT_FOUND: FormState = { status: "error", message: "Cette séance est introuvable." };

function refresh(sessionId: string) {
  revalidatePath(`/admin/seances/${sessionId}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/portail", "layout");
}

/** Payment received (or undo). paid_at follows payment_status (CHECK sessions_paid_at_consistency). */
export async function setPaymentStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  const status = paymentStatusUpdateSchema.safeParse(formData.get("paymentStatus"));
  if (!id.success || !status.success) return NOT_FOUND;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .update({ payment_status: status.data, paid_at: status.data === "paid" ? new Date().toISOString() : null })
    .eq("id", id.data)
    .select("id");
  if (error) return { status: "error", message: GENERIC_ERROR };
  if (data.length === 0) return NOT_FOUND;

  refresh(id.data);
  return { status: "success", message: status.data === "paid" ? "Paiement enregistré." : "Paiement remis en attente." };
}

/** Completed / no-show / back to booked. Cancelled sessions are left alone. */
export async function setSessionStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  const status = sessionStatusUpdateSchema.safeParse(formData.get("status"));
  if (!id.success || !status.success) return NOT_FOUND;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .update({ status: status.data })
    .eq("id", id.data)
    .neq("status", "cancelled")
    .select("id");
  if (error) return { status: "error", message: GENERIC_ERROR };
  if (data.length === 0) return { status: "error", message: "Une séance annulée ne peut pas changer de statut." };

  refresh(id.data);
  return { status: "success", message: "Statut mis à jour." };
}

/** The tutor cancels (no fee) and the parent is told by email. */
export async function adminCancelSession(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!id.success) return NOT_FOUND;
  const parsed = adminCancelSchema.safeParse(readFields(formData, ["reason"] as const));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { data: session, error } = await supabase.rpc("cancel_session", {
    p_session_id: id.data,
    p_reason: parsed.data.reason,
  });
  if (error || !session) return { status: "error", message: rpcErrorMessage(error) };

  const { data: student } = await supabase
    .from("students")
    .select("first_name, email, parent:profiles(full_name, email)")
    .eq("id", session.student_id)
    .maybeSingle();

  if (student?.parent?.email) {
    const parent = student.parent;
    after(() =>
      sendTutorCancellation({
        parentEmail: parent.email,
        studentEmail: student.email,
        parentFirstName: parent.full_name.split(" ")[0] || "bonjour",
        studentFirstName: student.first_name,
        startsAt: session.starts_at,
        endsAt: session.ends_at,
        reason: parsed.data.reason,
        paidCents: session.payment_status === "paid" ? session.price_cents : null,
      }),
    );
  }

  after(() => syncSessionToGoogle(id.data));
  refresh(id.data);
  return { status: "success", message: "Séance annulée. Le parent a été avisé par courriel." };
}

/** Per-session video link (overrides the default link from the settings). */
export async function updateMeetingUrl(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!id.success) return NOT_FOUND;
  const raw = readFields(formData, ["meetingUrl"] as const);
  const url = optionalUrl.safeParse(raw.meetingUrl);
  if (!url.success) return { status: "error", fieldErrors: { meetingUrl: url.error.issues[0]?.message }, values: raw };

  const supabase = await createClient();
  const { data, error } = await supabase.from("sessions").update({ meeting_url: url.data }).eq("id", id.data).select("id");
  if (error) return { status: "error", message: GENERIC_ERROR, values: raw };
  if (data.length === 0) return NOT_FOUND;

  after(() => syncSessionToGoogle(id.data));
  refresh(id.data);
  return { status: "success", message: "Lien enregistré.", values: raw };
}

/** Creates or updates the session report; publishing notifies the parent once. */
export async function saveSessionReport(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = sessionIdSchema.safeParse(formData.get("sessionId"));
  if (!id.success) return NOT_FOUND;

  const raw = readFields(formData, ["summary", "topicsCovered", "homework", "nextSteps", "publish"] as const);
  const parsed = sessionReportSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values: raw };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("session_reports")
    .select("published_at")
    .eq("session_id", id.data)
    .maybeSingle();

  const { summary, topicsCovered, homework, nextSteps, publish } = parsed.data;
  const publishedAt = publish ? (existing?.published_at ?? new Date().toISOString()) : null;
  const { error } = await supabase.from("session_reports").upsert(
    {
      session_id: id.data,
      summary,
      topics_covered: topicsCovered,
      homework,
      next_steps: nextSteps,
      published_at: publishedAt,
    },
    { onConflict: "session_id" },
  );
  if (error) return { status: "error", message: GENERIC_ERROR, values: raw };

  const newlyPublished = publish && !existing?.published_at;
  if (newlyPublished) {
    const { data: session } = await supabase
      .from("sessions")
      .select("starts_at, students(first_name, email, parent:profiles(full_name, email))")
      .eq("id", id.data)
      .maybeSingle();
    const parent = session?.students?.parent;
    if (session && parent?.email) {
      after(() =>
        sendReportPublished({
          sessionId: id.data,
          parentEmail: parent.email,
          studentEmail: session.students?.email ?? null,
          parentFirstName: parent.full_name.split(" ")[0] || "bonjour",
          studentFirstName: session.students?.first_name ?? "",
          startsAt: session.starts_at,
        }),
      );
    }
  }

  refresh(id.data);
  return {
    status: "success",
    message: publish
      ? newlyPublished
        ? "Compte-rendu publié. Le parent a été avisé par courriel."
        : "Compte-rendu enregistré (visible par le parent)."
      : "Notes enregistrées (privées, non visibles par le parent).",
    values: raw,
  };
}
