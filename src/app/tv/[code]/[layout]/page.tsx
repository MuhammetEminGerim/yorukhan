"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PROC_LABELS } from "@/lib/calculations";
import type { ProcessingStatus } from "@/lib/types";

interface TVItem {
  animalNumber: string;
  queueIndex: number;
  processingStatus: ProcessingStatus;
  shareholders: string[];
  ekipBasiName: string | null;
}

interface TVPayload {
  businessName: string;
  total: number;
  completed: number;
  queue: TVItem[];
}

function PublicTVContent() {
  const params = useParams<{ code: string; layout: string }>();
  const code = params?.code ?? "";
  const layout = params?.layout ?? "hero";
  const [data, setData] = useState<TVPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/tv/${encodeURIComponent(code)}`, { cache: "no-store" });
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "TV verisi yüklenemedi.");
          return;
        }
        setError(null);
        setData(json);
        setNow(new Date());
      } catch {
        if (active) setError("Bağlantı hatası.");
      }
    };
    load();
    const poll = setInterval(load, 5000);
    const clock = setInterval(() => setNow(new Date()), 1000);
    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [code]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#0b1712] text-emerald-50 flex items-center justify-center p-8">
        <div className="text-center space-y-2">
          <div className="text-xl font-bold">{error}</div>
          <div className="text-sm text-emerald-200/70">TV bağlantı kodunu Ayarlar ekranından kontrol edin.</div>
        </div>
      </div>
    );
  }

  const queue = data?.queue ?? [];
  const activeItem = queue.find((x) => x.processingStatus === "kesimde");
  const prep = queue.filter((x) => x.processingStatus === "hazirlaniyor");
  const wait = queue.filter((x) => x.processingStatus === "bekliyor");
  const done = queue.filter((x) => x.processingStatus === "kesildi");

  return (
    <div className="min-h-screen bg-[#0b1712] text-emerald-50 p-6 md:p-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold">{data?.businessName ?? "Sıramatik"}</h1>
          <div className="text-sm text-emerald-200/70">
            {data ? `${data.total} hayvan · ${data.completed} tamamlandı` : "Yükleniyor..."}
          </div>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-2xl font-extrabold">
            {now ? now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "--:--"}
          </div>
          <div className="text-xs text-emerald-200/70">
            {now ? now.toLocaleDateString("tr-TR", { day: "2-digit", month: "long", weekday: "long" }) : ""}
          </div>
        </div>
      </div>

      {layout === "hero" && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gradient-to-br from-emerald-900 to-emerald-700 p-8 text-center">
            <div className="text-xs tracking-[0.2em] uppercase text-emerald-100/80 mb-2">KESİMDE</div>
            <div className="text-5xl md:text-6xl font-black">{activeItem ? activeItem.animalNumber : "—"}</div>
            <div className="mt-2 text-emerald-50/90">
              {activeItem
                ? activeItem.shareholders.join(", ") || "Müşteri bekleniyor"
                : "Şu anda kesimde hayvan yok"}
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white/5 border border-white/10 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-200/80 mb-3">
                HAZIRLANIYOR ({prep.length})
              </div>
              {prep.length ? (
                prep.map((item) => (
                  <div key={item.animalNumber} className="mb-3">
                    <div className="text-lg font-bold">#{item.queueIndex} · {item.animalNumber}</div>
                    <div className="text-xs text-emerald-200/70">{item.shareholders.join(", ")}</div>
                  </div>
                ))
              ) : (
                <div className="text-emerald-200/40">—</div>
              )}
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-200/80 mb-3">
                BEKLİYOR ({wait.length})
              </div>
              {wait.length ? (
                wait.map((item) => (
                  <div key={item.animalNumber} className="text-lg font-bold mb-2">
                    {item.animalNumber}
                  </div>
                ))
              ) : (
                <div className="text-emerald-200/40">—</div>
              )}
            </div>
          </div>
        </div>
      )}

      {layout === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {(
            [
              ["Bekliyor", wait],
              ["Hazırlanıyor", prep],
              ["Kesimde", activeItem ? [activeItem] : []],
              ["Kesildi", done],
            ] as [string, TVItem[]][]
          ).map(([title, list]) => (
            <div key={title} className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="font-bold text-sm mb-3 flex justify-between">
                <span>{title}</span>
                <span>{list.length}</span>
              </div>
              {list.length ? (
                list.map((item) => (
                  <div key={item.animalNumber} className="rounded-lg bg-white/5 border border-white/10 p-3 mb-2">
                    <div className="font-bold">#{item.queueIndex} · {item.animalNumber}</div>
                    <div className="text-xs text-emerald-200/75 mt-1">{item.shareholders.join(", ")}</div>
                  </div>
                ))
              ) : (
                <div className="text-emerald-200/40 text-sm">—</div>
              )}
            </div>
          ))}
        </div>
      )}

      {layout === "liste" && (
        <div className="space-y-2">
          {queue.map((item) => (
            <div
              key={item.animalNumber}
              className="rounded-xl bg-white/5 border border-white/10 px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <span className="text-xl font-black tabular-nums w-10">#{item.queueIndex}</span>
                <div>
                  <div className="text-lg font-bold">{item.animalNumber}</div>
                  <div className="text-xs text-emerald-200/75">{item.shareholders.join(", ")}</div>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-600/30 text-emerald-100">
                {PROC_LABELS[item.processingStatus]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PublicTVPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0b1712] text-emerald-50 flex items-center justify-center p-8">
          <div className="text-sm text-emerald-200/80">Sıramatik yükleniyor...</div>
        </div>
      }
    >
      <PublicTVContent />
    </Suspense>
  );
}
