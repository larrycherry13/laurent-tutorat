"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireParent } from "@/lib/auth/guards";
import { monthKeyOf } from "@/lib/datetime";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { examIdSchema, examSchema, type ExamInput } from "@/validations/exams";

const FIELDS = ["studentId", "kind", "subject", "title", "examDate", "startTime", "notes"] as const;
const GENERIC_ERROR = "L'enregistrement n'a pas fonctionné. Réessayez dans quelques instants.";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

/**
 * The child must be an active child of this parent (RLS hides others) and the subject, if any,
 * one of the child's subjects. Returns a field error, or null when valid.
 */
async function checkStudent(supabase: ServerSupabase, data: ExamInput): Promise<Record<string, string> | null> {
  const { data: student } = await supabase
    .from("students")
    .select("subjects")
    .eq("id", data.studentId)
    .is("archived_at", null)
    .maybeSingle();
  if (!student) return { studentId: "Choisissez l'enfant concerné." };
  if (data.subject && !student.subjects.includes(data.subject)) {
    return { subject: "Cette matière ne fait pas partie du profil de l'enfant." };
  }
  return null;
}

function toRow(data: ExamInput) {
  return {
    student_id: data.studentId,
    kind: data.kind,
    subject: data.subject,
    title: data.title,
    exam_date: data.examDate,
    start_time: data.startTime,
    notes: data.notes,
  };
}

function backToCalendar(dateKey: string): never {
  revalidatePath("/portail", "layout");
  revalidatePath("/admin", "layout");
  redirect(`/portail/calendrier?mois=${monthKeyOf(dateKey)}&jour=${dateKey}`);
}

export async function createExam(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
  const values = readFields(formData, FIELDS);

  const parsed = examSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const studentError = await checkStudent(supabase, parsed.data);
  if (studentError) return { status: "error", fieldErrors: studentError, values };

  // parent_id defaults to auth.uid(); the composite FK ties the exam to this parent's child.
  const { error } = await supabase.from("exams").insert(toRow(parsed.data));
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  backToCalendar(parsed.data.examDate);
}

export async function updateExam(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
  const values = readFields(formData, FIELDS);

  const id = examIdSchema.safeParse(formData.get("examId"));
  if (!id.success) return { status: "error", message: "Cet examen est introuvable.", values };

  const parsed = examSchema.safeParse(values);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const studentError = await checkStudent(supabase, parsed.data);
  if (studentError) return { status: "error", fieldErrors: studentError, values };

  const { data, error } = await supabase.from("exams").update(toRow(parsed.data)).eq("id", id.data).select("id");
  if (error) return { status: "error", message: GENERIC_ERROR, values };
  if (data.length === 0) return { status: "error", message: "Cet examen est introuvable.", values };

  backToCalendar(parsed.data.examDate);
}

export async function deleteExam(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();

  const id = examIdSchema.safeParse(formData.get("examId"));
  if (!id.success) return { status: "error", message: "Cet examen est introuvable." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("exams").delete().eq("id", id.data).select("exam_date");
  if (error) return { status: "error", message: GENERIC_ERROR };
  if (data.length === 0) return { status: "error", message: "Cet examen est introuvable." };

  backToCalendar(data[0].exam_date);
}
