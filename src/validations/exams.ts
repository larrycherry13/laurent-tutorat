import { z } from "zod";

import { EXAM_KINDS, SUBJECTS } from "@/lib/catalog";

export const examIdSchema = z.uuid({ error: "Examen introuvable." });

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar date « YYYY-MM-DD » that actually exists (rejects 2026-02-31). */
export const dateKeySchema = z
  .string()
  .trim()
  .refine((v) => DATE_KEY.test(v) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v, {
    error: "Choisissez une date valide.",
  });

/** Mirrors the CHECK constraints of public.exams. */
export const examSchema = z.object({
  studentId: z.string().pipe(z.uuid({ error: "Choisissez l'enfant concerné." })),
  kind: z.enum(EXAM_KINDS, { error: "Choisissez le type." }),
  subject: z
    .union([z.literal(""), z.enum(SUBJECTS)], { error: "Choisissez une matière valide." })
    .transform((v) => (v === "" ? null : v)),
  title: z
    .string()
    .trim()
    .min(1, { error: "Décrivez l'examen en quelques mots (ex. : Examen chapitre 4)." })
    .max(120, { error: "Le titre est trop long (120 caractères maximum)." }),
  examDate: dateKeySchema,
  startTime: z
    .string()
    .trim()
    .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), { error: "Entrez une heure valide." })
    .transform((v) => (v === "" ? null : v)),
  notes: z
    .string()
    .trim()
    .max(1000, { error: "Les notes sont trop longues (1000 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
});

export type ExamInput = z.infer<typeof examSchema>;
