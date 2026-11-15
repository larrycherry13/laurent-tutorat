import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getServerEnv, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database.types";

/**
 * Service-role client: BYPASSES RLS. Use only in trusted server contexts
 * (cron jobs, webhooks) and never with user-controlled filters.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    getServerEnv().SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
