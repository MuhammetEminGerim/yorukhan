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
          <div className="flex flex-col items-center gap-3.5" role="status" aria-live="polite">
            <div className="w-7 h-7 rounded-full border-2 border-[#d4ddd8] border-t-emerald-700 animate-spin" />
            <span className="text-[12px] font-medium tracking-wide text-[#6b7b73]">
              Yükleniyor
            </span>
          </div>
        </div>
      }
    >
      <WorkspaceLoader />
    </Suspense>
  );
}
