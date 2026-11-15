import { z } from "zod";

import { REFERRAL_SOURCES } from "@/lib/catalog";

export const VERIFY_MODES = ["signup", "login", "recovery"] as const;
export type VerifyMode = (typeof VERIFY_MODES)[number];

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Entrez une adresse courriel valide." }));

const password = z
  .string()
  .min(8, { error: "Le mot de passe doit contenir au moins 8 caractères." })
  .max(72, { error: "Le mot de passe est trop long (72 caractères maximum)." });

const phone = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[0-9+().\s-]{10,20}$/.test(v), {
    error: "Entrez un numéro de téléphone valide (ex. 418 555-1234).",
  })
  .transform((v) => (v === "" ? null : v));

export const signUpSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { error: "Entrez votre nom complet." })
    .max(120, { error: "Le nom est trop long." }),
  email,
  phone,
  password,
  referralSource: z.enum(REFERRAL_SOURCES, { error: "Choisissez une option." }),
  // Loi 25: explicit consent to the privacy policy is required to create an account.
  privacyConsent: z.literal("on", { error: "Vous devez accepter la politique de confidentialité pour créer un compte." }),
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: "Entrez votre mot de passe." }),
});

export const emailOnlySchema = z.object({ email });

export const verifyCodeSchema = z.object({
  email,
  mode: z.enum(VERIFY_MODES),
  code: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, { error: "Le code contient seulement des chiffres (6 chiffres)." }),
});

export const resendCodeSchema = z.object({
  email,
  mode: z.enum(VERIFY_MODES),
});

export const newPasswordSchema = z
  .object({
    password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Les deux mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });
