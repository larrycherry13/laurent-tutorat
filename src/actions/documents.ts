"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { sendDocumentUploadedNotice } from "@/emails/admin-notices";
import { requirePortalUser } from "@/lib/auth/guards";
import { DOCUMENTS_BUCKET } from "@/lib/documents";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { documentBatchSchema, documentIdSchema, type DocumentBatchInput } from "@/validations/documents";

const GENERIC_ERROR = "L'envoi n'a pas fonctionné. Réessayez dans quelques instants.";

/**
 * Records the files the browser just uploaded to Storage (the family folder of one child,
 * enforced by Storage RLS). All or nothing: on any failure the uploaded objects are removed
 * so no orphan file stays in the bucket. One notification for the whole sending.
 */
export async function recordDocuments(input: DocumentBatchInput): Promise<FormState> {
  const user = await requirePortalUser();
  const supabase = await createClient();
  const folder = `${user.familyParentId}/`;

  const removeUploads = async () => {
    const paths = Array.isArray(input?.files)
      ? input.files
          .map((file) => file?.storagePath)
          .filter((path): path is string => typeof path === "string" && path.startsWith(folder))
      : [];
    if (paths.length > 0) await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths);
  };

  const parsed = documentBatchSchema.safeParse(input);
  if (!parsed.success) {
    await removeUploads();
    return { status: "error", message: parsed.error.issues[0]?.message ?? GENERIC_ERROR };
  }
  const d = parsed.data;

  if (!d.files.every((file) => file.storagePath.startsWith(`${folder}${d.studentId}/`))) {
    await removeUploads();
    return { status: "error", message: GENERIC_ERROR };
  }

  const { data: student } = await supabase
    .from("students")
    .select("first_name, last_name")
    .eq("id", d.studentId)
    .is("archived_at", null)
    .maybeSingle();
  if (!student) {
    await removeUploads();
    return { status: "error", message: "Choisissez l'enfant concerné." };
  }

  const { error } = await supabase.from("documents").insert(
    d.files.map((file) => ({
      student_id: d.studentId,
      parent_id: user.familyParentId,
      storage_path: file.storagePath,
      file_name: file.fileName,
      mime_type: file.mimeType,
      size_bytes: file.sizeBytes,
      note: d.note,
    })),
  );
  if (error) {
    await removeUploads();
    return { status: "error", message: GENERIC_ERROR };
  }

  after(() =>
    sendDocumentUploadedNotice({
      studentId: d.studentId,
      studentFullName: `${student.first_name} ${student.last_name}`,
      parentName: user.profile.full_name,
      parentEmail: user.email,
      fileNames: d.files.map((file) => file.fileName),
      note: d.note,
    }),
  );

  revalidatePath("/portail/documents");
  revalidatePath("/admin/eleves", "layout");
  return {
    status: "success",
    message:
      d.files.length > 1
        ? `${d.files.length} documents envoyés. Laurent y a maintenant accès.`
        : `« ${d.files[0].fileName} » a été envoyé. Laurent y a maintenant accès.`,
  };
}

export async function deleteDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePortalUser();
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
