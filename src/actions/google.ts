"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/guards";
import type { FormState } from "@/lib/forms";
import { syncSessionsToGoogle } from "@/lib/google/calendar";
import { revokeGoogleToken } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Admin: revokes the Google token and forgets it. Existing events stay in the agenda. */
export async function disconnectGoogle(): Promise<FormState> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("google_integration").select("refresh_token").maybeSingle();
  if (data) await revokeGoogleToken(data.refresh_token);
  const { error } = await admin.from("google_integration").delete().eq("id", true);
  if (error) return { status: "error", message: "La déconnexion n'a pas fonctionné. Réessayez." };

  revalidatePath("/admin/parametres");
  return { status: "success", message: "Google Agenda déconnecté." };
}

/** Admin: pushes every upcoming booked session to the agenda again (after a manual change in Google). */
export async function resyncGoogle(): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("id")
    .eq("status", "booked")
    .gte("starts_at", new Date().toISOString());
  if (error) return { status: "error", message: "La synchronisation n'a pas fonctionné. Réessayez." };

  await syncSessionsToGoogle(data.map((s) => s.id));
  return { status: "success", message: `${data.length} séance${data.length > 1 ? "s" : ""} synchronisée${data.length > 1 ? "s" : ""}.` };
}
