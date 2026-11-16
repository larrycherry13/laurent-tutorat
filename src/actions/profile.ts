"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { sendDeletionRequestNotice } from "@/emails/admin-notices";
import { requirePortalUser, requireUser } from "@/lib/auth/guards";
import { authErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { addressField, postalCodeField } from "@/validations/address";
import { newPasswordSchema } from "@/validations/auth";

const GENERIC_ERROR = "L'enregistrement n'a pas fonctionné. Réessayez dans quelques instants.";

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { error: "Entrez votre nom complet." })
    .max(120, { error: "Le nom est trop long." }),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[0-9+().\s-]{10,20}$/.test(v), {
      error: "Entrez un numéro de téléphone valide (ex. 418 555-1234).",
    })
    .transform((v) => (v === "" ? null : v)),
  address: addressField,
  postalCode: postalCodeField,
});

/** Name, phone and address: the only profile columns parents may update (column-level grant). */
export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = readFields(formData, ["fullName", "phone", "address", "postalCode"] as const);
  // A student account has no address field (in-person sessions use the parent's address).
  if (user.profile.role === "student") {
    values.address = "";
    values.postalCode = "";
  }
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      address: parsed.data.address,
      postal_code: parsed.data.postalCode,
    })
    .eq("id", user.id);
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  revalidatePath("/", "layout");
  return { status: "success", message: "Vos coordonnées sont à jour.", values };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const parsed = newPasswordSchema.safeParse(readFields(formData, ["password", "confirmPassword"] as const));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: authErrorMessage(error) };

  return { status: "success", message: "Mot de passe modifié." };
}

/** Loi 25: consent for accounts created before the consent checkbox existed. */
export async function acceptPrivacyPolicy(): Promise<FormState> {
  await requirePortalUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_privacy_policy");
  if (error) return { status: "error", message: GENERIC_ERROR };
  revalidatePath("/portail", "layout");
  return { status: "success" };
}

/** Loi 25: records the request and notifies the tutor, who deletes the account within 30 days. */
export async function requestAccountDeletion(): Promise<FormState> {
  const user = await requirePortalUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_account_deletion");
  if (error) return { status: "error", message: GENERIC_ERROR };

  if (!user.profile.deletion_requested_at) {
    after(() =>
      sendDeletionRequestNotice({ parentName: user.profile.full_name, parentEmail: user.email, userId: user.id }),
    );
  }

  revalidatePath("/portail/profil");
  return {
    status: "success",
    message: "Demande reçue. Votre compte et vos données seront supprimés d'ici 30 jours ; vous recevrez une confirmation par courriel.",
  };
}
