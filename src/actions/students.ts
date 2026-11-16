"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { sendStudentInvite } from "@/emails/student-invite";
import { requireParent, type PortalUser } from "@/lib/auth/guards";
import { rpcErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { studentIdSchema, studentSchema, type StudentInput } from "@/validations/students";

const TEXT_FIELDS = ["firstName", "lastName", "gradeLevel", "mathTrack", "school", "email", "difficulties", "goals"] as const;

const GENERIC_ERROR = "L'enregistrement n'a pas fonctionné. Réessayez dans quelques instants.";
const CHECK_VIOLATION = "23514";

function readStudentForm(formData: FormData) {
  const fields = readFields(formData, TEXT_FIELDS);
  const subjects = formData.getAll("subjects").filter((v): v is string => typeof v === "string");
  // Subjects are echoed comma-separated so the form can restore its checkboxes after an error.
  const values: Record<string, string> = { ...fields, subjects: subjects.join(",") };
  return { raw: { ...fields, subjects }, values };
}

function toRow(data: StudentInput) {
  return {
    first_name: data.firstName,
    last_name: data.lastName,
    grade_level: data.gradeLevel,
    math_track: data.mathTrack,
    subjects: data.subjects,
    school: data.school,
    email: data.email,
    difficulties: data.difficulties,
    goals: data.goals,
  };
}

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Creates an invitation for the child's own account and emails it to students.email.
 * create_student_invite checks ownership, the email and that no account is linked yet.
 * Returns an error message, or null when the invitation is on its way.
 */
async function inviteStudent(supabase: ServerSupabase, user: PortalUser, studentId: string): Promise<string | null> {
  const { data: token, error } = await supabase.rpc("create_student_invite", { p_student_id: studentId });
  if (error || !token) return rpcErrorMessage(error);

  const { data: student } = await supabase.from("students").select("first_name, email").eq("id", studentId).single();
  if (!student?.email) return rpcErrorMessage({ message: "STUDENT_EMAIL_MISSING" });

  const email = student.email;
  after(() =>
    sendStudentInvite({
      studentEmail: email,
      studentFirstName: student.first_name,
      parentName: user.profile.full_name,
      token,
    }),
  );
  return null;
}

function refreshStudentPages() {
  revalidatePath("/portail", "layout");
  revalidatePath("/admin/eleves", "layout");
}

// -----------------------------------------------------------------------------
// Create
// -----------------------------------------------------------------------------
export async function createStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireParent();
  const { raw, values } = readStudentForm(formData);

  const parsed = studentSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  // parent_id defaults to auth.uid(); RLS rejects any other value.
  const { data: created, error } = await supabase.from("students").insert(toRow(parsed.data)).select("id").single();

  if (error) {
    return {
      status: "error",
      message: error.code === CHECK_VIOLATION ? "Vérifiez le niveau, les matières et la séquence." : GENERIC_ERROR,
      values,
    };
  }

  // With the child's email, the child is invited to create their own access right away.
  if (parsed.data.email) await inviteStudent(supabase, user, created.id);

  refreshStudentPages();
  redirect("/portail/eleves");
}

// -----------------------------------------------------------------------------
// Update
// -----------------------------------------------------------------------------
export async function updateStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireParent();
  const { raw, values } = readStudentForm(formData);

  const id = studentIdSchema.safeParse(formData.get("studentId"));
  if (!id.success) {
    return { status: "error", message: "Ce profil est introuvable.", values };
  }

  const parsed = studentSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("students").select("email, user_id").eq("id", id.data).maybeSingle();
  const { data, error } = await supabase
    .from("students")
    .update(toRow(parsed.data))
    .eq("id", id.data)
    .is("archived_at", null)
    .select("id");

  if (error) {
    return {
      status: "error",
      message: error.code === CHECK_VIOLATION ? "Vérifiez le niveau, les matières et la séquence." : GENERIC_ERROR,
      values,
    };
  }
  if (data.length === 0) {
    return { status: "error", message: "Ce profil est introuvable ou a été retiré.", values };
  }

  // New (or changed) child email and no access yet: send the invitation.
  if (parsed.data.email && !before?.user_id && parsed.data.email !== before?.email) {
    await inviteStudent(supabase, user, id.data);
  }

  refreshStudentPages();
  redirect("/portail/eleves");
}

// -----------------------------------------------------------------------------
// Archive (no hard delete from the UI)
// -----------------------------------------------------------------------------
export async function archiveStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();

  const id = studentIdSchema.safeParse(formData.get("studentId"));
  if (!id.success) {
    return { status: "error", message: "Ce profil est introuvable." };
  }

  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", id.data)
    .eq("status", "booked")
    .gte("starts_at", new Date().toISOString());

  if (countError) {
    return { status: "error", message: GENERIC_ERROR };
  }
  if ((count ?? 0) > 0) {
    return {
      status: "error",
      message: "Cet enfant a encore des séances à venir. Annulez-les d'abord, puis retirez le profil.",
    };
  }

  const { data, error } = await supabase
    .from("students")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("archived_at", null)
    .select("id");

  if (error) {
    return { status: "error", message: GENERIC_ERROR };
  }
  if (data.length === 0) {
    return { status: "error", message: "Ce profil est introuvable ou a déjà été retiré." };
  }

  refreshStudentPages();
  redirect("/portail/eleves");
}

// -----------------------------------------------------------------------------
// Student access (the child's own account)
// -----------------------------------------------------------------------------
export async function resendStudentInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireParent();
  const id = studentIdSchema.safeParse(formData.get("studentId"));
  if (!id.success) return { status: "error", message: "Ce profil est introuvable." };

  const supabase = await createClient();
  const problem = await inviteStudent(supabase, user, id.data);
  if (problem) return { status: "error", message: problem };

  revalidatePath(`/portail/eleves/${id.data}`);
  return { status: "success", message: "Invitation envoyée. Le lien est valide pendant 14 jours." };
}

export async function revokeStudentAccess(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
  const id = studentIdSchema.safeParse(formData.get("studentId"));
  if (!id.success) return { status: "error", message: "Ce profil est introuvable." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_student_access", { p_student_id: id.data });
  if (error) return { status: "error", message: rpcErrorMessage(error) };

  refreshStudentPages();
  return { status: "success", message: "Accès retiré. Votre enfant ne peut plus se connecter à votre portail." };
}
