import type { Enums } from "@/types/database.types";

export const PROTECTED_PREFIXES = ["/portail", "/admin", "/fichiers", "/nouveau-mot-de-passe"] as const;
export const GUEST_ONLY_PATHS = ["/connexion", "/inscription"] as const;

export function homePathForRole(role: Enums<"user_role">): "/admin" | "/portail" {
  return role === "admin" ? "/admin" : "/portail";
}

/** Accept only same-origin relative paths to prevent open redirects. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

/** Where to send a user after authentication. A parent can never be routed into /admin via ?next=. */
export function postAuthDestination(role: Enums<"user_role">, next: string | null | undefined): string {
  const home = homePathForRole(role);
  const safe = safeNextPath(next);
  if (!safe) return home;
  if (safe.startsWith("/admin") && role !== "admin") return home;
  return safe;
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((path) => pathname === path);
}
