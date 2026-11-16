import { z } from "zod";

import { normalizePostalCode } from "@/lib/booking";

/** Street address of the family (where in-person sessions take place). Empty → null. */
export const addressField = z
  .string()
  .trim()
  .max(200, { error: "L'adresse est trop longue (200 caractères maximum)." })
  .transform((v) => (v === "" ? null : v));

/** Canadian postal code, normalized « G1L 2A3 ». Empty → null. */
export const postalCodeField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const normalized = normalizePostalCode(v);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Entrez un code postal valide (ex. : G1L 2A3)." });
      return z.NEVER;
    }
    return normalized;
  });
