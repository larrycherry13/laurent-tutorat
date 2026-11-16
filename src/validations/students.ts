import { z } from "zod";

import {
  GRADE_LEVELS,
  levelHasMathTrack,
  MATH_TRACKS,
  requiresMathTrack,
  SUBJECTS,
  subjectsForLevel,
  type Subject,
} from "@/lib/catalog";

const SUBJECT_SET: ReadonlySet<string> = new Set(SUBJECTS);

function isSubject(value: string): value is Subject {
  return SUBJECT_SET.has(value);
}

/** Optional free text: trimmed, "" becomes null (matches the nullable columns). */
function optionalText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, { error: tooLong })
    .transform((v) => (v === "" ? null : v));
}

export const studentIdSchema = z.uuid({ error: "Profil introuvable." });

/**
 * Mirrors every CHECK constraint on public.students:
 * - first_name / last_name: 1 to 80 characters
 * - school ≤ 120, difficulties ≤ 2000, goals ≤ 2000, email ≤ 320 and valid
 * - students_subjects_not_empty: at least one subject
 * - students_subjects_match_level: secondary subjects for Sec 1–5, cégep subjects for Cégep
 * - students_math_track_consistency: track required in Sec 4–5 when math is taken, forbidden outside Sec 4–5
 */
export const studentSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, { error: "Entrez le prénom de votre enfant." })
      .max(80, { error: "Le prénom est trop long (80 caractères maximum)." }),
    lastName: z
      .string()
      .trim()
      .min(1, { error: "Entrez le nom de famille de votre enfant." })
      .max(80, { error: "Le nom est trop long (80 caractères maximum)." }),
    gradeLevel: z.enum(GRADE_LEVELS, { error: "Choisissez le niveau scolaire." }),
    mathTrack: z
      .union([z.literal(""), z.enum(MATH_TRACKS)], { error: "Choisissez une séquence valide (CST, TS ou SN)." })
      .transform((v) => (v === "" ? null : v)),
    subjects: z.array(z.string()).transform((values, ctx) => {
      const unique = [...new Set(values)];
      const subjects = unique.filter(isSubject);
      if (subjects.length !== unique.length) {
        ctx.addIssue({ code: "custom", message: "Une des matières choisies n'existe pas." });
        return z.NEVER;
      }
      if (subjects.length === 0) {
        ctx.addIssue({ code: "custom", message: "Cochez au moins une matière." });
        return z.NEVER;
      }
      return subjects;
    }),
    school: optionalText(120, "Le nom de l'école est trop long (120 caractères maximum)."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .transform((v, ctx) => {
        if (v === "") return null;
        if (v.length > 320 || !z.email().safeParse(v).success) {
          ctx.addIssue({ code: "custom", message: "Entrez une adresse courriel valide." });
          return z.NEVER;
        }
        return v;
      }),
    difficulties: optionalText(2000, "Ce texte est trop long (2000 caractères maximum)."),
    goals: optionalText(2000, "Ce texte est trop long (2000 caractères maximum)."),
  })
  .superRefine((data, ctx) => {
    const allowed = subjectsForLevel(data.gradeLevel);
    if (!data.subjects.every((subject) => allowed.includes(subject))) {
      ctx.addIssue({
        code: "custom",
        path: ["subjects"],
        message:
          data.gradeLevel === "cegep"
            ? "Au cégep, choisissez seulement des cours de cégep."
            : "Au secondaire, choisissez seulement des matières du secondaire.",
      });
    }

    if (requiresMathTrack(data.gradeLevel, data.subjects) && data.mathTrack === null) {
      ctx.addIssue({
        code: "custom",
        path: ["mathTrack"],
        message: "Choisissez la séquence de mathématiques (CST, TS ou SN).",
      });
    }

    if (!levelHasMathTrack(data.gradeLevel) && data.mathTrack !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["mathTrack"],
        message: "La séquence s'applique seulement en Secondaire 4 et 5.",
      });
    }
  })
  // A track without math is allowed by the database but meaningless: store null.
  .transform((data) => ({
    ...data,
    mathTrack: data.subjects.includes("math") ? data.mathTrack : null,
  }));

export type StudentInput = z.infer<typeof studentSchema>;
