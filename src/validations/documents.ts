import { z } from "zod";

import { isBlockedFile, MAX_DOCUMENT_BYTES } from "@/lib/documents";

export const documentIdSchema = z.uuid({ error: "Document introuvable." });

/** Metadata recorded after the browser uploaded the file to Storage. Mirrors public.documents CHECKs. */
export const documentRecordSchema = z.object({
  studentId: z.uuid({ error: "Choisissez l'enfant concerné." }),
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
  note: z
    .string()
    .trim()
    .max(500, { error: "La note est trop longue (500 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
});

export type DocumentRecordInput = z.input<typeof documentRecordSchema>;
