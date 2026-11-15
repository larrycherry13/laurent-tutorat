"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { sendDocumentUploadedNotice } from "@/emails/admin-notices";
import { requireParent } from "@/lib/auth/guards";
import { DOCUMENTS_BUCKET } from "@/lib/documents";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { documentIdSchema, documentRecordSchema, type DocumentRecordInput } from "@/validations/documents";

const GENERIC_ERROR = "L'envoi n'a pas fonctionné. Réessayez dans quelques instants.";

/**
 * Records a file the browser just uploaded to Storage (its own folder, enforced by Storage RLS).
 * On any failure the uploaded object is removed so no orphan file stays in the bucket.
 */
export async function recordDocument(input: DocumentRecordInput): Promise<FormState> {
  const user = await requireParent();
  const supabase = await createClient();

  const removeUpload = async () => {
    if (typeof input.storagePath === "string" && input.storagePath.startsWith(`${user.id}/`)) {
      await supabase.storage.from(DOCUMENTS_BUCKET).remove([input.storagePath]);
    }
  };

  const parsed = documentRecordSchema.safeParse(input);
  if (!parsed.success) {
    await removeUpload();
    return { status: "error", message: parsed.error.issues[0]?.message ?? GENERIC_ERROR };
  }
  const d = parsed.data;

  if (!d.storagePath.startsWith(`${user.id}/${d.studentId}/`)) {
    await removeUpload();
    return { status: "error", message: GENERIC_ERROR };
  }

  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name")
    .eq("id", d.studentId)
    .is("archived_at", null)
    .maybeSingle();
  if (!student) {
    await removeUpload();
    return { status: "error", message: "Choisissez l'enfant concerné." };
  }

  const { error } = await supabase.from("documents").insert({
    student_id: d.studentId,
    storage_path: d.storagePath,
    file_name: d.fileName,
    mime_type: d.mimeType,
    size_bytes: d.sizeBytes,
    note: d.note,
  });
  if (error) {
    await removeUpload();
    return { status: "error", message: GENERIC_ERROR };
  }

  after(() =>
    sendDocumentUploadedNotice({
      studentId: d.studentId,
      studentFullName: `${student.first_name} ${student.last_name}`,
      parentName: user.profile.full_name,
      parentEmail: user.email,
      fileName: d.fileName,
      note: d.note,
    }),
  );

  revalidatePath("/portail/documents");
  revalidatePath("/admin/eleves", "layout");
  return { status: "success", message: `« ${d.fileName} » a été envoyé. Laurent y a maintenant accès.` };
}

export async function deleteDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireParent();
  const id = documentIdSchema.safeParse(formData.get("documentId"));
  if (!id.success) return { status: "error", message: "Document introuvable." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").delete().eq("id", id.data).select("storage_path");
  if (error) return { status: "error", message: "La suppression n'a pas fonctionné. Réessayez." };
  if (data.length === 0) return { status: "error", message: "Document introuvable." };

  await supabase.storage.from(DOCUMENTS_BUCKET).remove([data[0].storage_path]);

  revalidatePath("/portail/documents");
  revalidatePath("/admin/eleves", "layout");
  return { status: "success", message: "Document supprimé." };
}
