import { Suspense } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PanelWorkspace } from "@/components/PanelWorkspace";

async function WorkspaceLoader() {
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

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f3f5f4] flex items-center justify-center text-sm text-[#5d6c65]">
          Panel yükleniyor...
        </div>
      }
    >
      <WorkspaceLoader />
    </Suspense>
  );
}
