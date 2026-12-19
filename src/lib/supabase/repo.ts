import { createClient } from "./client";
import { loadSupabaseStateWithClient } from "./loader";
import type { AppState } from "../types";

/**
 * Browser wrapper to load active business data from Supabase Postgres under strict RLS.
 * Returns null if Supabase is not configured or the user has no active session/business.
 */
export async function loadSupabaseState(preferredBusinessId?: string): Promise<AppState | null> {
  const supabase = createClient();
  if (!supabase) return null;
  return loadSupabaseStateWithClient(supabase, preferredBusinessId);
}
