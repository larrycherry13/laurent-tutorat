import "server-only";

import { createClient } from "@/lib/supabase/server";

// RLS: a parent sees only their own documents; the admin sees all.

export async function listMyDocuments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, file_name, size_bytes, note, created_at, students(id, first_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

export async function listDocumentsForStudent(studentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, file_name, size_bytes, note, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
}
