import { z } from "zod";

import { isValidSessionLength, MAX_SESSIONS_PER_BOOKING } from "@/lib/booking";
import { SESSION_MODES } from "@/lib/catalog";
import { addressField, postalCodeField } from "@/validations/address";

export const sessionIdSchema = z.uuid({ error: "Séance introuvable." });

/** « ?seances=id1,id2 » on the confirmation page. */
export const sessionIdListSchema = z
  .string()
  .transform((value) => value.split(",").filter(Boolean))
  .pipe(z.array(sessionIdSchema).min(1).max(MAX_SESSIONS_PER_BOOKING));

const plannedSessionSchema = z.object({
  start: z.iso.datetime({ offset: true }),
  minutes: z.number().refine(isValidSessionLength, {
    error: "Une séance dure de 1 h à 3 h, par tranches de 30 minutes.",
  }),
});

export const bookingSchema = z
  .object({
  studentId: z.string().pipe(z.uuid({ error: "Choisissez l'enfant concerné par la séance." })),
  mode: z.enum(SESSION_MODES, { error: "Choisissez en ligne ou en personne." }),
  sessions: z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Choisissez au moins une plage horaire." });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(plannedSessionSchema, { error: "Choisissez au moins une plage horaire." })
        .min(1, { error: "Choisissez au moins une plage horaire." })
        .max(MAX_SESSIONS_PER_BOOKING, {
          error: `Vous pouvez réserver au plus ${MAX_SESSIONS_PER_BOOKING} séances à la fois.`,
        }),
    ),
  message: z
    .string()
    .trim()
    .max(1000, { error: "Le message est trop long (1000 caractères maximum)." })
    .transform((v) => (v === "" ? null : v)),
  address: addressField,
  postalCode: postalCodeField,
  })
  // In-person sessions take place at the family's address.
  .superRefine((data, ctx) => {
    if (data.mode !== "in_person") return;
    if (!data.address) ctx.addIssue({ code: "custom", path: ["address"], message: "Indiquez l'adresse où aura lieu la séance." });
    if (!data.postalCode) ctx.addIssue({ code: "custom", path: ["postalCode"], message: "Indiquez votre code postal." });
  });

export type BookingInput = z.infer<typeof bookingSchema>;
