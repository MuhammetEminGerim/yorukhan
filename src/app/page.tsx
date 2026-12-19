import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PanelWorkspace } from "@/components/PanelWorkspace";

export default async function HomePage() {
  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;
  if (configured) {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      userEmail = data.user?.email ?? null;
    }
  }
  return <PanelWorkspace supabaseConfigured={configured} userEmail={userEmail} />;
}
