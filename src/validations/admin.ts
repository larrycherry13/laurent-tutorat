import { z } from "zod";

import { SESSION_MODES } from "@/lib/catalog";

/** Optional http(s) link: "" becomes null. */
export const optionalUrl = z
  .string()
  .trim()
  .max(500, { error: "Le lien est trop long (500 caractères maximum)." })
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), { error: "Entrez un lien complet (https://…)." })
  .transform((v) => (v === "" ? null : v));

export const sessionStatusUpdateSchema = z.enum(["booked", "completed", "no_show"], {
  error: "Statut invalide.",
});

export const paymentStatusUpdateSchema = z.enum(["pending", "paid"], { error: "Statut de paiement invalide." });

export const adminCancelSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, { error: "Le motif est trop long (500 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
});

const optionalLongText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Ce texte est trop long (${max} caractères maximum).` })
    .transform((v) => (v === "" ? null : v));

/** Mirrors the CHECK constraints of public.session_reports. */
export const sessionReportSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1, { error: "Écrivez au moins un court résumé de la rencontre." })
    .max(5000, { error: "Le résumé est trop long (5000 caractères maximum)." }),
  topicsCovered: optionalLongText(2000),
  homework: optionalLongText(2000),
  nextSteps: optionalLongText(2000),
  publish: z.enum(["on", ""]).transform((v) => v === "on"),
});

const intInRange = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, { error: message })
    .transform(Number)
    .pipe(z.number().int().min(min, { error: message }).max(max, { error: message }));

/** Mirrors the CHECK constraints of public.app_settings. */
export const settingsSchema = z.object({
  interacEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Entrez une adresse courriel valide." })),
  hourlyRate: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,2})?$/, { error: "Entrez un montant (ex. : 45 ou 45,00)." })
    .transform((v) => Math.round(Number(v.replace(",", ".")) * 100)),
  inPersonAddress: z
    .string()
    .trim()
    .max(300, { error: "L'adresse est trop longue (300 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
  onlineMeetingUrl: optionalUrl,
  bookingMinNoticeHours: intInRange(0, 336, "Entre 0 et 336 heures."),
  cancellationWindowHours: intInRange(0, 336, "Entre 0 et 336 heures."),
  bookingHorizonDays: intInRange(1, 180, "Entre 1 et 180 jours."),
  dailyLimitMinutes: z
    .string()
    .pipe(z.enum(["60", "90", "120", "150", "180", "240", "300"], { error: "Choisissez une limite." }))
    .transform(Number),
  lateCancellationFeePercent: intInRange(0, 100, "Entre 0 et 100 %."),
  travelBufferMinutes: intInRange(0, 60, "Entre 0 et 60 minutes."),
  travelFee: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,2})?$/, { error: "Entrez un montant (ex. : 10 ou 10,00)." })
    .transform((v) => Math.round(Number(v.replace(",", ".")) * 100))
    .pipe(z.number().max(10000, { error: "100 $ au maximum." })),
  inPersonPostalPrefixes: z
    .string()
    .transform((v) => v.toUpperCase().split(/[\s,;]+/).filter(Boolean))
    .pipe(
      z.array(z.string().regex(/^[A-Z]\d[A-Z]$/, { error: "Entrez les 3 premiers caractères des codes postaux, séparés par des virgules (ex. : G1J, G1L)." })),
    )
    .transform((list) => [...new Set(list)]),
});

// -----------------------------------------------------------------------------
// Availability
// -----------------------------------------------------------------------------
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const timeField = (message: string) => z.string().trim().regex(TIME, { error: message });
const dateField = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => DATE_KEY.test(v) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v, {
      error: message,
    });

/** Mirrors the CHECK constraints of public.availability_rules. */
export const availabilityRuleSchema = z
  .object({
    weekdays: z
      .array(z.string().regex(/^[1-7]$/))
      .min(1, { error: "Cochez au moins un jour." })
      .transform((days) => [...new Set(days.map(Number))]),
    startTime: timeField("Heure de début invalide."),
    endTime: timeField("Heure de fin invalide."),
    modes: z.array(z.enum(SESSION_MODES)).min(1, { error: "Cochez au moins un format." }),
  })
  .refine(
    (data) => {
      const [sh, sm] = data.startTime.split(":").map(Number);
      const [eh, em] = data.endTime.split(":").map(Number);
      return eh * 60 + em - (sh * 60 + sm) >= 60;
    },
    { error: "La plage doit durer au moins 1 h.", path: ["endTime"] },
  );

/** One-off unavailability, in local dates (whole days) or with hours. */
export const availabilityBlockSchema = z
  .object({
    startDate: dateField("Date de début invalide."),
    endDate: dateField("Date de fin invalide."),
    startTime: z.union([z.literal(""), timeField("Heure invalide.")]),
    endTime: z.union([z.literal(""), timeField("Heure invalide.")]),
    reason: z
      .string()
      .trim()
      .max(300, { error: "Le motif est trop long (300 caractères maximum)." })
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((d) => (d.startTime === "") === (d.endTime === ""), {
    error: "Indiquez les deux heures, ou aucune pour bloquer des journées complètes.",
    path: ["endTime"],
  })
  .refine((d) => `${d.endDate} ${d.endTime || "24:00"}` > `${d.startDate} ${d.startTime || "00:00"}`, {
    error: "La fin doit être après le début.",
    path: ["endDate"],
  });
