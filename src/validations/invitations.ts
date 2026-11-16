import { z } from "zod";

/** Invitation token from the emailed link (64 hex characters, see create_student_invite). */
export const inviteTokenSchema = z.string().regex(/^[0-9a-f]{64}$/, { error: "Invitation invalide." });

export const studentSignUpSchema = z.object({
  token: inviteTokenSchema,
  fullName: z
    .string()
    .trim()
    .min(2, { error: "Entrez votre prénom et votre nom." })
    .max(120, { error: "Le nom est trop long." }),
  password: z
    .string()
    .min(8, { error: "Le mot de passe doit contenir au moins 8 caractères." })
    .max(72, { error: "Le mot de passe est trop long (72 caractères maximum)." }),
  // Loi 25: explicit consent to the privacy policy is required to create an account.
  privacyConsent: z.literal("on", { error: "Vous devez accepter la politique de confidentialité pour créer votre accès." }),
});
