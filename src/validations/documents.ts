import { z } from "zod";

import { isBlockedFile, MAX_DOCUMENT_BYTES, MAX_FILES_PER_UPLOAD, MAX_UPLOAD_TOTAL_BYTES } from "@/lib/documents";

export const documentIdSchema = z.uuid({ error: "Document introuvable." });

/** One file the browser just uploaded to Storage. Mirrors public.documents CHECKs. */
const uploadedFileSchema = z.object({
  storagePath: z.string().min(1).max(500),
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200, { error: "Le nom du fichier est trop long." })
    .refine((name) => !isBlockedFile(name), { error: "Ce type de fichier n'est pas accepté (programme ou script)." }),
  mimeType: z
    .string()
    .max(200)
    .transform((v) => (v === "" ? null : v)),
  sizeBytes: z
    .number()
    .int()
    .min(1, { error: "Ce fichier est vide." })
    .max(MAX_DOCUMENT_BYTES, { error: "Ce fichier dépasse 20 Mo." }),
});

/** Metadata recorded after one sending (up to 100 files, 200 MB in total), same child and note. */
export const documentBatchSchema = z.object({
  studentId: z.uuid({ error: "Choisissez l'enfant concerné." }),
  note: z
    .string()
    .trim()
    .max(500, { error: "La note est trop longue (500 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
  files: z
    .array(uploadedFileSchema)
    .min(1, { error: "Choisissez au moins un fichier." })
    .max(MAX_FILES_PER_UPLOAD, { error: `${MAX_FILES_PER_UPLOAD} fichiers au maximum par envoi.` })
    .refine((files) => files.reduce((sum, f) => sum + f.sizeBytes, 0) <= MAX_UPLOAD_TOTAL_BYTES, {
      error: "200 Mo au maximum par envoi.",
    }),
});

export type DocumentBatchInput = z.input<typeof documentBatchSchema>;
