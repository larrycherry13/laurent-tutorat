"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/guards";
import { publicEnv } from "@/lib/env";
import { authErrorMessage, rpcErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { inviteTokenSchema, studentSignUpSchema } from "@/validations/invitations";

/**
 * The invited child creates their account. The email always comes from the invitation (never
 * from the form); after the 6-digit code, they come back to the invitation page to activate it.
 */
export async function studentSignUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["token", "fullName", "password", "privacyConsent"] as const);
  const values = { fullName: raw.fullName, privacyConsent: raw.privacyConsent };

  const parsed = studentSignUpSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  const { token, fullName, password } = parsed.data;

  const supabase = await createClient();
  const { data: invite } = await supabase.rpc("get_student_invite", { p_token: token });
  const email = invite?.[0]?.email;
  if (!email) return { status: "error", message: rpcErrorMessage({ message: "INVITE_INVALID" }), values };

  const invitationPath = `/invitation/${token}`;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(invitationPath)}`,
      data: { full_name: fullName, privacy_consent: "true" },
    },
  });
  if (error) return { status: "error", message: authErrorMessage(error), values };

  // With email confirmation on, Supabase hides existing accounts by returning a user with no identities.
  if (data.user && data.user.identities?.length === 0) {
    return {
      status: "error",
      message: "Un compte existe déjà avec ce courriel. Connectez-vous plutôt avec le bouton ci-dessous.",
      values,
    };
  }

  const params = new URLSearchParams({ mode: "signup", email, next: invitationPath });
  redirect(`/verifier?${params.toString()}`);
}

/** The signed-in account (same email as the invitation) becomes the child's own access. */
export async function claimStudentInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser();
  const token = inviteTokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { status: "error", message: rpcErrorMessage({ message: "INVITE_INVALID" }) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_student_invite", { p_token: token.data });
  if (error) return { status: "error", message: rpcErrorMessage(error) };

  revalidatePath("/", "layout");
  redirect("/portail?bienvenue=1");
}
