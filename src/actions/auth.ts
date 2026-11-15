"use server";

import { redirect } from "next/navigation";

import { postAuthDestination, safeNextPath } from "@/lib/auth/paths";
import { publicEnv } from "@/lib/env";
import { authErrorMessage } from "@/lib/errors";
import { fieldErrorsFrom, readFields, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import {
  emailOnlySchema,
  newPasswordSchema,
  resendCodeSchema,
  signInSchema,
  signUpSchema,
  verifyCodeSchema,
  type VerifyMode,
} from "@/validations/auth";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

function verifyUrl(mode: VerifyMode, email: string, next?: string | null) {
  const params = new URLSearchParams({ mode, email });
  const safe = safeNextPath(next);
  if (safe) params.set("next", safe);
  return `/verifier?${params.toString()}`;
}

async function resolveHome(supabase: ServerSupabase, next?: string | null): Promise<string> {
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return "/connexion";

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();
  return postAuthDestination(profile?.role ?? "parent", next);
}

// -----------------------------------------------------------------------------
// Sign up
// -----------------------------------------------------------------------------
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["fullName", "email", "phone", "password", "referralSource", "privacyConsent"] as const);
  const values = {
    fullName: raw.fullName,
    email: raw.email,
    phone: raw.phone,
    referralSource: raw.referralSource,
    privacyConsent: raw.privacyConsent,
  };

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const { fullName, email, phone, password, referralSource } = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/portail`,
      data: { full_name: fullName, phone, referral_source: referralSource, privacy_consent: "true" },
    },
  });

  if (error) {
    return { status: "error", message: authErrorMessage(error), values };
  }

  // With email confirmation on, Supabase hides existing accounts by returning a user with no identities.
  if (data.user && data.user.identities?.length === 0) {
    return {
      status: "error",
      message: "Un compte existe déjà avec ce courriel. Connectez-vous ou réinitialisez votre mot de passe.",
      values,
    };
  }

  redirect(verifyUrl("signup", email));
}

// -----------------------------------------------------------------------------
// Sign in with password
// -----------------------------------------------------------------------------
export async function signInWithPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["email", "password", "next"] as const);
  const values = { email: raw.email };

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (error.code === "email_not_confirmed") {
      await supabase.auth.resend({ type: "signup", email: parsed.data.email });
      redirect(verifyUrl("signup", parsed.data.email, raw.next));
    }
    return { status: "error", message: authErrorMessage(error), values };
  }

  redirect(await resolveHome(supabase, raw.next));
}

// -----------------------------------------------------------------------------
// Sign in with a one-time code sent by email (no password needed)
// -----------------------------------------------------------------------------
export async function requestLoginCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["email", "next"] as const);
  const values = { email: raw.email };

  const parsed = emailOnlySchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false },
  });

  if (error) {
    return { status: "error", message: authErrorMessage(error), values };
  }

  redirect(verifyUrl("login", parsed.data.email, raw.next));
}

// -----------------------------------------------------------------------------
// Verify a 6-digit code (sign-up confirmation, code login, password recovery)
// -----------------------------------------------------------------------------
export async function verifyCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["email", "mode", "code", "next"] as const);

  const parsed = verifyCodeSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { email, mode, code } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: mode === "recovery" ? "recovery" : "email",
  });

  if (error) {
    return { status: "error", message: authErrorMessage(error) };
  }

  if (mode === "recovery") redirect("/nouveau-mot-de-passe");
  redirect(await resolveHome(supabase, raw.next));
}

export async function resendCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["email", "mode"] as const);

  const parsed = resendCodeSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Recommencez depuis la page de connexion." };
  }

  const { email, mode } = parsed.data;
  const supabase = await createClient();

  const { error } =
    mode === "signup"
      ? await supabase.auth.resend({ type: "signup", email })
      : mode === "login"
        ? await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
        : await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/nouveau-mot-de-passe`,
          });

  if (error) {
    return { status: "error", message: authErrorMessage(error) };
  }

  return { status: "success", message: "Un nouveau code vient d'être envoyé." };
}

// -----------------------------------------------------------------------------
// Password reset
// -----------------------------------------------------------------------------
export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["email"] as const);
  const values = { email: raw.email };

  const parsed = emailOnlySchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/nouveau-mot-de-passe`,
  });

  if (error) {
    return { status: "error", message: authErrorMessage(error), values };
  }

  redirect(verifyUrl("recovery", parsed.data.email));
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = readFields(formData, ["password", "confirmPassword"] as const);

  const parsed = newPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    redirect("/connexion");
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "error", message: authErrorMessage(error) };
  }

  redirect(await resolveHome(supabase));
}

// -----------------------------------------------------------------------------
// Sign out
// -----------------------------------------------------------------------------
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
