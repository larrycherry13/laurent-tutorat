import type { Enums } from "@/types/database.types";

export type GradeLevel = Enums<"grade_level">;
export type MathTrack = Enums<"math_track">;
export type Subject = Enums<"subject">;
export type SessionMode = Enums<"session_mode">;
export type SessionStatus = Enums<"session_status">;
export type PaymentStatus = Enums<"payment_status">;
export type ReferralSource = Enums<"referral_source">;
export type ExamKind = Enums<"exam_kind">;

// -----------------------------------------------------------------------------
// Grade levels
// -----------------------------------------------------------------------------
export const GRADE_LEVELS = ["sec1", "sec2", "sec3", "sec4", "sec5", "cegep"] as const satisfies readonly GradeLevel[];

export const GRADE_LEVEL_LABELS: Record<GradeLevel, string> = {
  sec1: "Secondaire 1",
  sec2: "Secondaire 2",
  sec3: "Secondaire 3",
  sec4: "Secondaire 4",
  sec5: "Secondaire 5",
  cegep: "Cégep",
};

// -----------------------------------------------------------------------------
// Math tracks (Sec 4–5 only)
// -----------------------------------------------------------------------------
export const MATH_TRACKS = ["cst", "ts", "sn"] as const satisfies readonly MathTrack[];

export const MATH_TRACK_LABELS: Record<MathTrack, string> = {
  cst: "CST — Culture, société et technique",
  ts: "TS — Technico-sciences",
  sn: "SN — Sciences naturelles",
};

export const MATH_TRACK_SHORT_LABELS: Record<MathTrack, string> = {
  cst: "CST",
  ts: "TS",
  sn: "SN",
};

// -----------------------------------------------------------------------------
// Subjects — split exactly like the students_subjects_match_level CHECK
// -----------------------------------------------------------------------------
export const SECONDARY_SUBJECTS = ["math", "science_tech", "physics", "chemistry"] as const satisfies readonly Subject[];

export const CEGEP_SUBJECTS = [
  "cegep_calc_diff",
  "cegep_calc_int",
  "cegep_linear_algebra",
  "cegep_mechanics",
  "cegep_electricity_magnetism",
  "cegep_chemistry",
] as const satisfies readonly Subject[];

export const SUBJECTS = [...SECONDARY_SUBJECTS, ...CEGEP_SUBJECTS] as const;

export const SUBJECT_LABELS: Record<Subject, string> = {
  math: "Mathématiques",
  science_tech: "Science et technologie",
  physics: "Physique",
  chemistry: "Chimie",
  cegep_calc_diff: "Calcul différentiel",
  cegep_calc_int: "Calcul intégral",
  cegep_linear_algebra: "Algèbre linéaire",
  cegep_mechanics: "Physique mécanique",
  cegep_electricity_magnetism: "Électricité et magnétisme",
  cegep_chemistry: "Chimie (cégep)",
};

/** Subjects allowed for a level (mirrors students_subjects_match_level). */
export function subjectsForLevel(level: GradeLevel): readonly Subject[] {
  return level === "cegep" ? CEGEP_SUBJECTS : SECONDARY_SUBJECTS;
}

/** True when the level offers a math track choice (Sec 4–5). */
export function levelHasMathTrack(level: GradeLevel): boolean {
  return level === "sec4" || level === "sec5";
}

/** Mirrors students_math_track_consistency: required in Sec 4–5 when math is taken. */
export function requiresMathTrack(level: GradeLevel, subjects: readonly Subject[]): boolean {
  return levelHasMathTrack(level) && subjects.includes("math");
}

/** « Mathématiques (SN), Physique » */
export function formatSubjects(subjects: readonly Subject[], mathTrack?: MathTrack | null): string {
  return subjects
    .map((subject) =>
      subject === "math" && mathTrack
        ? `${SUBJECT_LABELS.math} (${MATH_TRACK_SHORT_LABELS[mathTrack]})`
        : SUBJECT_LABELS[subject],
    )
    .join(", ");
}

// -----------------------------------------------------------------------------
// Sessions
// -----------------------------------------------------------------------------
export const SESSION_MODES = ["online", "in_person"] as const satisfies readonly SessionMode[];

export const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  online: "En ligne",
  in_person: "En personne",
};

export const SESSION_MODE_DESCRIPTIONS: Record<SessionMode, string> = {
  online: "Par vidéoconférence. Le lien vous sera envoyé avant la séance.",
  in_person: "À votre domicile, dans Limoilou.",
};

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  booked: "Réservée",
  completed: "Terminée",
  cancelled: "Annulée",
  no_show: "Absence",
};

/** Status label that distinguishes a late cancellation (fee owed) from a free one. */
export function sessionStatusLabel(status: SessionStatus, cancellationFeeCents: number | null): string {
  return status === "cancelled" && (cancellationFeeCents ?? 0) > 0
    ? "Annulée en retard (frais)"
    : SESSION_STATUS_LABELS[status];
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Paiement en attente",
  paid: "Payée",
};

// -----------------------------------------------------------------------------
// Referral source (sign-up)
// -----------------------------------------------------------------------------
export const REFERRAL_SOURCES = ["facebook", "word_of_mouth", "google", "other"] as const satisfies readonly ReferralSource[];

export const REFERRAL_SOURCE_LABELS: Record<ReferralSource, string> = {
  facebook: "Facebook",
  word_of_mouth: "Bouche-à-oreille (ami, famille, autre parent)",
  google: "Recherche Google",
  other: "Autre",
};

// -----------------------------------------------------------------------------
// Exams (added by parents in their calendar)
// -----------------------------------------------------------------------------
export const EXAM_KINDS = ["exam", "test", "project"] as const satisfies readonly ExamKind[];

export const EXAM_KIND_LABELS: Record<ExamKind, string> = {
  exam: "Examen",
  test: "Test",
  project: "Travail / projet",
};
