"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function GirisPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const supabase = createClient();
    if (!supabase) {
      router.push("/");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        router.push("/");
        router.refresh();
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              business_name: businessName.trim(),
            },
          },
        });
        if (err) throw err;
        if (data.user && data.session) {
          const { error: profErr } = await supabase.from("profiles").upsert({
            id: data.user.id,
            email,
            first_name: firstName.trim(),
            last_name: lastName.trim(),
          });
          if (profErr) throw profErr;
          const tvCode = `TV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
          const bizCode = `KC-${Math.floor(1000 + Math.random() * 8999)}`;
          const { data: biz, error: bizErr } = await supabase
            .from("businesses")
            .insert({
              name: businessName.trim() || "Yeni Kurban İşletmesi",
              code: bizCode,
              tv_code: tvCode,
            })
            .select("id")
            .single();
          if (bizErr) throw bizErr;
          const { error: memErr } = await supabase.from("business_members").insert({
            business_id: biz.id,
            user_id: data.user.id,
            contact: email,
            role: "admin",
            status: "active",
          });
          if (memErr) throw memErr;
          router.push("/");
          router.refresh();
        } else {
          setInfo("Kayıt oluşturuldu. E-posta kutunuzdaki doğrulama bağlantısına tıklayıp giriş yapın.");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem başarısız oldu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f3f5f4] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#dfe5e2] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white font-black grid place-items-center text-lg">
            K
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#14201a]">Kurban Yönetim Paneli</h1>
            <p className="text-xs text-[#5d6c65]">Next.js + Supabase Hesap Girişi</p>
          </div>
        </div>

        {!configured && (
          <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <strong>.env.local henüz ayarlanmadı.</strong> Yerel önizleme modunda devam edebilirsin; Supabase bilgilerini eklediğinde gerçek kimlik doğrulama aktif olur.
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#eef2f0] rounded-lg mb-4">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`py-1.5 rounded-md text-sm font-semibold ${mode === "login" ? "bg-white shadow-sm text-[#14201a]" : "text-[#5d6c65]"}`}
          >
            Giriş Yap
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`py-1.5 rounded-md text-sm font-semibold ${mode === "signup" ? "bg-white shadow-sm text-[#14201a]" : "text-[#5d6c65]"}`}
          >
            Hesap Oluştur
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ad</label>
                  <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5d6c65] mb-1">Soyad</label>
                  <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5d6c65] mb-1">İşletme Adı</label>
                <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Örn: Yılmaz Besi Çiftliği" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#5d6c65] mb-1">E-posta</label>
            <input type="email" required={configured} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@ciftlik.com" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5d6c65] mb-1">Şifre</label>
            <input type="password" required={configured} minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
          </div>

          {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</div>}
          {info && <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">{info}</div>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 text-sm disabled:opacity-60"
          >
            {busy ? "İşleniyor..." : configured ? (mode === "login" ? "Giriş Yap" : "Hesap Oluştur") : "Yerel Önizlemeye Gir"}
          </button>
        </form>
      </div>
    </div>
  );
}
