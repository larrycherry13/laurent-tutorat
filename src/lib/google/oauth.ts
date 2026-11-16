import "server-only";

import { getGoogleEnv, publicEnv } from "@/lib/env";

// Google OAuth 2.0 (web server flow), implemented with fetch: no SDK needed.

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
] as const;

export const OAUTH_STATE_COOKIE = "google_oauth_state";

export function googleRedirectUri(): string {
  return `${publicEnv.NEXT_PUBLIC_SITE_URL}/api/google/callback`;
}

export function buildGoogleAuthUrl(state: string): string | null {
  const env = getGoogleEnv();
  if (!env) return null;
  const params = new URLSearchParams({
    client_id: env.clientId,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", // returns a refresh token
    prompt: "consent", // always return a refresh token, even on reconnection
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
};

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse | { error: string }> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  const json = (await response.json()) as TokenResponse & { error?: string };
  if (!response.ok || json.error) return { error: json.error ?? `http_${response.status}` };
  return json;
}

export async function exchangeCodeForTokens(code: string) {
  const env = getGoogleEnv();
  if (!env) return { error: "not_configured" } as const;
  return tokenRequest({
    code,
    client_id: env.clientId,
    client_secret: env.clientSecret,
    redirect_uri: googleRedirectUri(),
    grant_type: "authorization_code",
  });
}

export async function refreshAccessToken(refreshToken: string) {
  const env = getGoogleEnv();
  if (!env) return { error: "not_configured" } as const;
  return tokenRequest({
    refresh_token: refreshToken,
    client_id: env.clientId,
    client_secret: env.clientSecret,
    grant_type: "refresh_token",
  });
}

export async function revokeGoogleToken(token: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store",
  }).catch(() => undefined);
}

/**
 * Email claim of an id_token received directly from Google's token endpoint over TLS
 * (no signature check needed for a token we just obtained ourselves).
 */
export function emailFromIdToken(idToken: string | undefined): string | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8")) as { email?: string };
    return payload.email ?? null;
  } catch {
    return null;
  }
}
