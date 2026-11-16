import { z } from "zod";

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them in client bundles.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

/** Server-only secrets. Call only from server code (route handlers, server actions, cron). */
export function getServerEnv() {
  return z
    .object({
      SUPABASE_SECRET_KEY: z.string().min(1),
    })
    .parse({
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    });
}

/**
 * Gmail SMTP credentials for transactional emails. Returns null when not configured,
 * so a missing setup never breaks the action that triggered the email.
 */
export function getEmailEnv() {
  const parsed = z
    .object({
      GMAIL_USER: z.email(),
      GMAIL_APP_PASSWORD: z.string().min(1),
      ADMIN_NOTIFICATION_EMAIL: z.email().optional(),
    })
    .safeParse({
      GMAIL_USER: process.env.GMAIL_USER,
      GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD,
      ADMIN_NOTIFICATION_EMAIL: process.env.ADMIN_NOTIFICATION_EMAIL || undefined,
    });
  if (!parsed.success) return null;
  return {
    gmailUser: parsed.data.GMAIL_USER,
    gmailAppPassword: parsed.data.GMAIL_APP_PASSWORD,
    adminNotificationEmail: parsed.data.ADMIN_NOTIFICATION_EMAIL ?? parsed.data.GMAIL_USER,
  };
}

/** Shared secret Vercel Cron sends as « Authorization: Bearer <CRON_SECRET> ». Null when not configured. */
export function getCronSecret(): string | null {
  const secret = process.env.CRON_SECRET;
  return secret && secret.length >= 16 ? secret : null;
}

/** Google OAuth client (Calendar connection). Null when not configured: the site works without it. */
export function getGoogleEnv() {
  const parsed = z
    .object({ GOOGLE_CLIENT_ID: z.string().min(10), GOOGLE_CLIENT_SECRET: z.string().min(10) })
    .safeParse({ GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET });
  if (!parsed.success) return null;
  return { clientId: parsed.data.GOOGLE_CLIENT_ID, clientSecret: parsed.data.GOOGLE_CLIENT_SECRET };
}
