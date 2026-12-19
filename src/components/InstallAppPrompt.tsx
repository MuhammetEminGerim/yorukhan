"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "yorukhan_pwa_dismissed_v1";

function subscribeNoop() {
  return () => {};
}

function getClientInfoSnapshot(): string {
  const ua = navigator.userAgent.toLowerCase();
  const ios = /iphone|ipad|ipod/.test(ua);
  const mobile = ios || /android|mobile/.test(ua) || window.innerWidth < 1024;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return `${ios ? 1 : 0}|${mobile ? 1 : 0}|${standalone ? 1 : 0}`;
}

function getServerInfoSnapshot(): string {
  return "0|0|0|ssr";
}

function getDismissedSnapshot(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  const snapshot = useSyncExternalStore(
    subscribeNoop,
    getClientInfoSnapshot,
    getServerInfoSnapshot
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedOverride, setInstalledOverride] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const parts = snapshot.split("|");
  const ready = parts[3] !== "ssr";
  const isIOS = parts[0] === "1";
  const isMobile = parts[1] === "1";
  const installed = installedOverride || parts[2] === "1";

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register minimal service worker for Android Chrome installability
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalledOverride(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledOverride(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setGuideOpen(true);
  };

  return {
    ready,
    installed,
    isIOS,
    isMobile,
    canPromptNatively: Boolean(deferredPrompt),
    guideOpen,
    setGuideOpen,
    triggerInstall,
  };
}

export function InstallGuideModal({
  open,
  onClose,
  isIOS,
}: {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white p-5 pb-7 sm:pb-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0d1d16] grid place-items-center shrink-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-500 text-[#052e16] font-black grid place-items-center text-sm">
                Y
              </span>
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#14201a]">Uygulamayı Telefona İndir</h2>
              <p className="text-xs text-[#5d6c65]">Yörükhan Besi — Ana Ekrana Ekle</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5d6c65] hover:bg-[#f3f5f4]"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <div className="space-y-3 text-sm text-[#14201a]">
            <p className="text-xs text-[#5d6c65]">
              iPhone / iPad Safari&apos;de 3 kısa adımda uygulama gibi ana ekrana ekleyebilirsin:
            </p>
            <div className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-3 flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs grid place-items-center shrink-0">
                1
              </span>
              <span className="text-xs flex items-center gap-1.5 flex-wrap">
                Safari&apos;de alttaki <Share className="w-4 h-4 text-blue-600 inline" />{" "}
                <strong>Paylaş</strong> simgesine dokun.
              </span>
            </div>
            <div className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-3 flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs grid place-items-center shrink-0">
                2
              </span>
              <span className="text-xs flex items-center gap-1.5 flex-wrap">
                Listeyi kaydırıp <PlusSquare className="w-4 h-4 text-[#14201a] inline" />{" "}
                <strong>Ana Ekrana Ekle</strong> seçeneğini seç.
              </span>
            </div>
            <div className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-3 flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs grid place-items-center shrink-0">
                3
              </span>
              <span className="text-xs">
                Sağ üstteki <strong>Ekle</strong> butonuna bas. Uygulama ikonu ana ekranına gelir.
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-[#14201a]">
            <div className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-3 flex items-start gap-3">
              <Smartphone className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">Android / Chrome</div>
                <p className="text-[#5d6c65]">
                  Sağ üstteki <strong>⋮ Menü</strong> ikonuna dokunup{" "}
                  <strong>&quot;Uygulamayı yükle&quot;</strong> veya{" "}
                  <strong>&quot;Ana ekrana ekle&quot;</strong> seçeneğine bas.
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-3 space-y-1">
              <div className="font-bold">iPhone / iPad (Safari)</div>
              <p className="text-[#5d6c65]">
                Alttaki <strong>Paylaş</strong> simgesine dokun →{" "}
                <strong>&quot;Ana Ekrana Ekle&quot;</strong> → <strong>Ekle</strong>.
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-2.5 text-sm font-semibold text-white"
        >
          Anladım
        </button>
      </div>
    </div>
  );
}

export function MobileInstallBanner({
  ready,
  installed,
  isMobile,
  onInstall,
}: {
  ready: boolean;
  installed: boolean;
  isMobile: boolean;
  onInstall: () => void;
}) {
  const storedDismissed = useSyncExternalStore(
    subscribeNoop,
    getDismissedSnapshot,
    () => true
  );
  const [localDismissed, setLocalDismissed] = useState(false);

  if (!ready || installed || !isMobile || storedDismissed || localDismissed) return null;

  return (
    <div className="lg:hidden no-print mb-3 rounded-xl bg-[#0d1d16] text-white p-3 flex items-center justify-between gap-2.5 shadow-sm">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-emerald-500 text-[#052e16] font-black grid place-items-center shrink-0">
          Y
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold truncate">Yörükhan Besi Uygulaması</div>
          <div className="text-[11px] text-[#9fc2b0] truncate">Ana ekrana ekle, tam ekran kullan</div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onInstall}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#052e16] px-2.5 py-1.5 text-xs font-bold"
        >
          <Download className="w-3.5 h-3.5" /> İndir
        </button>
        <button
          type="button"
          onClick={() => {
            setLocalDismissed(true);
            try {
              localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              // ignore
            }
          }}
          className="rounded-lg p-1.5 text-[#9fc2b0] hover:bg-white/10"
          aria-label="Kapat"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
