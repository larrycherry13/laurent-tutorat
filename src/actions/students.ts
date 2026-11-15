"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireParent } from "@/lib/auth/guards";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { studentIdSchema, studentSchema, type StudentInput } from "@/validations/students";

const TEXT_FIELDS = ["firstName", "lastName", "gradeLevel", "mathTrack", "school", "difficulties", "goals"] as const;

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
    difficulties: data.difficulties,
    goals: data.goals,
  };
}

function refreshStudentPages() {
  revalidatePath("/portail", "layout");
  revalidatePath("/admin/eleves", "layout");
}

// -----------------------------------------------------------------------------
// Create
// -----------------------------------------------------------------------------
export async function createStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
  const { raw, values } = readStudentForm(formData);

  const parsed = studentSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  // parent_id defaults to auth.uid(); RLS rejects any other value.
  const { error } = await supabase.from("students").insert(toRow(parsed.data));

  if (error) {
    return {
      status: "error",
      message: error.code === CHECK_VIOLATION ? "Vérifiez le niveau, les matières et la séquence." : GENERIC_ERROR,
      values,
    };
  }

  refreshStudentPages();
  redirect("/portail/eleves");
}

// -----------------------------------------------------------------------------
// Update
// -----------------------------------------------------------------------------
export async function updateStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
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
