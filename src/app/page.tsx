import { Suspense } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { loadSupabaseStateWithClient, getServerTimestampMs } from "@/lib/supabase/loader";
import type { AppState } from "@/lib/types";
import { PanelWorkspace } from "@/components/PanelWorkspace";

async function WorkspaceLoader() {
  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;
  let initialState: AppState | null = null;
  let initialBusinessName = "";
  let serverNowMs: number | null = null;

  if (configured) {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        userEmail = data.user.email ?? null;
        initialBusinessName = String(data.user.user_metadata?.business_name ?? "").trim();
        initialState = await loadSupabaseStateWithClient(supabase);
        serverNowMs = getServerTimestampMs();
      }
    }
  }

  return (
    <PanelWorkspace
      supabaseConfigured={configured}
      userEmail={userEmail}
      initialState={initialState}
      initialBusinessName={initialBusinessName}
      serverNowMs={serverNowMs}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f3f5f4] flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0d1d16] grid place-items-center shadow-sm">
              <span className="w-7 h-7 rounded-lg bg-emerald-500 text-[#052e16] font-black grid place-items-center text-sm">
                Y
              </span>
            </div>
            <div className="text-sm font-semibold text-[#5d6c65]">Panel yükleniyor...</div>
          </div>
        </div>
      }
    >
      <WorkspaceLoader />
    </Suspense>
  );
}
