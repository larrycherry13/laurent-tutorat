import "server-only";

import { createClient } from "@/lib/supabase/server";

// RLS: a parent only sees their children's exams; the admin sees every exam.

const EXAM_COLUMNS = "id, kind, subject, title, exam_date, start_time, notes, students(id, first_name, last_name)" as const;

/** Exams whose date is in [fromKey, toKey] (inclusive date keys), in date/time order. */
export async function listExamsBetween(fromKey: string, toKey: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exams")
    .select(EXAM_COLUMNS)
    .gte("exam_date", fromKey)
    .lte("exam_date", toKey)
    .order("exam_date")
    .order("start_time", { nullsFirst: true });
  if (error) throw error;
  return data;
}

/** One exam of the signed-in parent (or any exam for the admin). */
export async function getExam(examId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("exams").select("*").eq("id", examId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Upcoming exams of one student, from fromKey on. */
export async function listUpcomingExamsForStudent(studentId: string, fromKey: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exams")
    .select("id, kind, subject, title, exam_date, start_time, notes")
    .eq("student_id", studentId)
    .gte("exam_date", fromKey)
    .order("exam_date")
    .limit(20);
  if (error) throw error;
  return data;
}
