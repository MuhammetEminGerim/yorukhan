import { createClient } from "@supabase/supabase-js";

/**
 * Server-only admin client used exclusively by sanitized public routes
 * such as /api/tv/[code] so private PII/payments/costs never touch anon access.
 * NEVER import this file in a Client Component.
 */
export function createAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey || url.includes("YOUR_PROJECT_REF") || secretKey.includes("YOUR_SUPABASE")) {
    return null;
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
