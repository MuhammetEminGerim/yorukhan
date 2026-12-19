import type {
  AmountEntry,
  Animal,
  CostKind,
  Customer,
  CustomerStatus,
  PaymentMethod,
  ProcessingStatus,
  Purchase,
  QueueSettings,
} from "./types";

export const METHODS: PaymentMethod[] = ["cash", "transfer", "visa", "offset"];
export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Nakit",
  transfer: "Havale",
  visa: "Kredi Kartı",
  offset: "Mahsup",
};

export const COST_KEYS: CostKind[] = ["vetCost", "foodCost", "strawCost", "otherCost"];
export const COST_LABELS: Record<CostKind, string> = {
  vetCost: "Veteriner",
  foodCost: "Yem / Beslenme",
  strawCost: "Saman",
  otherCost: "Diğer",
};

export const PROC_LABELS: Record<ProcessingStatus, string> = {
  bekliyor: "Bekliyor",
  hazirlaniyor: "Hazırlanıyor",
  kesimde: "Kesimde",
  kesildi: "Kesildi",
};

export const BREEDS = {
  buyukbas: ["Simental", "Holstein", "Montofon", "Şarole", "Angus", "Yerli", "Karışık"],
  kucukbas: ["Akkaraman", "Merinos", "Kıvırcık", "Morkaraman", "Keçi", "Karışık"],
};

export const SMS_VARS: [string, string][] = [
  ["{ad}", "+ Ad"],
  ["{soyad}", "+ Soyad"],
  ["{tam_ad}", "+ Tam ad"],
  ["{hisse_sayisi}", "+ Hisse"],
  ["{hisse_nolari}", "+ Hisse No"],
  ["{hayvan_no}", "+ Hayvan No"],
  ["{kalan_borc}", "+ Kalan borç"],
  ["{ekip_basi}", "+ Ekip başı"],
  ["{kesim_sirasi}", "+ Kesim sırası"],
  ["{kesim_saati}", "+ Kesim saati"],
  ["{isletme_adi}", "+ İşletme adı"],
];

export const TR_CITIES: Record<string, string[]> = {
  İstanbul: ["Kadıköy", "Beşiktaş", "Pendik", "Ümraniye", "Silivri", "Çatalca"],
  Ankara: ["Çankaya", "Yenimahalle", "Keçiören", "Polatlı", "Sincan", "Gölbaşı"],
  İzmir: ["Bornova", "Karşıyaka", "Konak", "Torbalı", "Ödemiş", "Menemen"],
  Konya: ["Selçuklu", "Meram", "Karatay", "Bozkır", "Ereğli", "Akşehir"],
  Bursa: ["Nilüfer", "Osmangazi", "Yıldırım", "İnegöl", "Karacabey"],
  Antalya: ["Muratpaşa", "Kepez", "Konyaaltı", "Alanya", "Manavgat"],
  Kayseri: ["Melikgazi", "Kocasinan", "Talas", "Develi"],
};

export function sumArr(arr: AmountEntry[] | undefined): number {
  return (arr ?? []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
}

export function animalExpenses(a: Pick<Animal, "vetCost" | "foodCost" | "strawCost" | "otherCost">): number {
  return sumArr(a.vetCost) + sumArr(a.foodCost) + sumArr(a.strawCost) + sumArr(a.otherCost);
}

export function animalCost(a: Pick<Animal, "purchasePrice" | "vetCost" | "foodCost" | "strawCost" | "otherCost">): number {
  return (Number(a.purchasePrice) || 0) + animalExpenses(a);
}

export function animalProfit(a: Pick<Animal, "salePrice" | "purchasePrice" | "vetCost" | "foodCost" | "strawCost" | "otherCost">): number {
  return (Number(a.salePrice) || 0) - animalCost(a);
}

export function sharePrice(a: Pick<Animal, "salePrice" | "shareCount">): number {
  const sc = Number(a.shareCount) || 0;
  return sc > 0 ? (Number(a.salePrice) || 0) / sc : 0;
}

export function fullName(c: Pick<Customer, "firstName" | "lastName">): string {
  return `${c.firstName || ""} ${c.lastName || ""}`.trim() || "İsimsiz Müşteri";
}

export function paidByMethod(c: Pick<Customer, "paymentsAndMethods">, m: PaymentMethod): number {
  return sumArr(c.paymentsAndMethods?.[m]);
}

export function totalPaid(c: Pick<Customer, "paymentsAndMethods">): number {
  return METHODS.reduce((s, m) => s + paidByMethod(c, m), 0);
}

export function totalDue(c: Pick<Customer, "purchasedShareCount">, a: Animal | null | undefined): number {
  return a && a.isSold ? sharePrice(a) * (Number(c.purchasedShareCount) || 0) : 0;
}

export function remaining(c: Pick<Customer, "purchasedShareCount" | "paymentsAndMethods">, a: Animal | null | undefined): number {
  return Math.max(0, totalDue(c, a) - totalPaid(c));
}

export function lastPaymentAt(c: Pick<Customer, "paymentsAndMethods">): number | null {
  let max = 0;
  for (const m of METHODS) {
    for (const p of c.paymentsAndMethods?.[m] ?? []) {
      if ((p.createdAt || 0) > max) max = p.createdAt;
    }
  }
  return max || null;
}

export function payStatus(c: Customer, a: Animal | null | undefined): CustomerStatus {
  if (!c.purchasedAnimalNumber || !a) return "lead";
  const due = totalDue(c, a);
  const paid = totalPaid(c);
  if (due <= 0) return "lead";
  if (paid >= due) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

export function animalShareholders(customers: Customer[], animalNumber: string): Customer[] {
  return customers.filter((c) => c.purchasedAnimalNumber === animalNumber);
}

export function usedShares(customers: Customer[], animalNumber: string): number {
  return animalShareholders(customers, animalNumber).reduce(
    (s, c) => s + (Number(c.purchasedShareCount) || 0),
    0
  );
}

export function ekipBasi(a: Animal, customers: Customer[]): Customer | null {
  const hs = animalShareholders(customers, a.animalNumber);
  if (!a.isJointOwned) return hs[0] ?? null;
  return a.ekipBasiCustomerId ? hs.find((c) => c.id === a.ekipBasiCustomerId) ?? null : null;
}

export function getCustomerShareNumbers(c: Customer, a: Animal | null | undefined, allCustomers: Customer[]): number[] {
  if (Array.isArray(c.shareNumbers) && c.shareNumbers.length > 0) {
    return [...c.shareNumbers].sort((x, y) => x - y);
  }
  if (!a) return [];
  const taken = new Set<number>();
  for (const other of allCustomers) {
    if (other.id === c.id) break;
    if (other.purchasedAnimalNumber === a.animalNumber) {
      (other.shareNumbers ?? []).forEach((n) => taken.add(n));
    }
  }
  const out: number[] = [];
  for (let i = 1; i <= a.shareCount && out.length < (Number(c.purchasedShareCount) || 1); i++) {
    if (!taken.has(i)) out.push(i);
  }
  return out;
}

export function takenShareNumbersMap(
  animal: Animal | null | undefined,
  customers: Customer[],
  excludeCustomerId?: string | null
): Record<number, Customer> {
  const map: Record<number, Customer> = {};
  if (!animal) return map;
  for (const c of customers) {
    if (c.id === excludeCustomerId || c.purchasedAnimalNumber !== animal.animalNumber) continue;
    const nums =
      Array.isArray(c.shareNumbers) && c.shareNumbers.length > 0
        ? c.shareNumbers
        : (() => {
            const res: number[] = [];
            for (let i = 1; i <= animal.shareCount && res.length < (Number(c.purchasedShareCount) || 1); i++) {
              if (!map[i]) res.push(i);
            }
            return res;
          })();
    nums.forEach((n) => {
      map[n] = c;
    });
  }
  return map;
}

export function incrementTag(tag: string, offset: number): string | null {
  const m = String(tag).match(/^(.*?)(\d+)$/);
  if (!m) return null;
  const numStr = m[2];
  return m[1] + String(Number(numStr) + offset).padStart(numStr.length, "0");
}

export function timeForQueueIdx(idx1: number, settings: QueueSettings): string {
  const [hh, mm] = (settings.startTime || "07:00").split(":").map(Number);
  const totalMin = (hh || 7) * 60 + (mm || 0) + (idx1 - 1) * (Number(settings.minutesPerAnimal) || 10);
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function endTimeForQueue(len: number, settings: QueueSettings): string {
  if (!len) return settings.startTime || "07:00";
  const [hh, mm] = (settings.startTime || "07:00").split(":").map(Number);
  const totalMin = (hh || 7) * 60 + (mm || 0) + len * (Number(settings.minutesPerAnimal) || 10);
  return `${String(Math.floor(totalMin / 60) % 24).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;
}

export function purchaseStatus(p: Purchase): "paid" | "soon" | "debt" {
  if (p.paidAmount >= p.totalAmount) return "paid";
  if (p.dueDate && new Date(p.dueDate).getTime() - Date.now() < 7 * 86400000) return "soon";
  return "debt";
}

/**
 * Exact Turkish GSM-7 shift-table calculation verified against original site:
 * - 2-char shift table + 155 limit: ş ç ı İ ğ Ş Ğ
 * - 1-char + 155 limit: ö ü Ç Ö Ü
 * - Plain ASCII: 1 char, 160 limit (multipart 153*n -> 306, 459)
 */
export function calcSMSSegments(text: string): {
  weightedLen: number;
  max: number;
  seg: number;
  hasTR: boolean;
} {
  const s = String(text ?? "");
  const hasTR = /[şçığŞĞİöüÇÖÜ]/.test(s);
  const doubleCount = (s.match(/[şçığŞĞİ]/g) ?? []).length;
  const weightedLen = s.length + doubleCount;
  let seg = 1;
  let max = hasTR ? 155 : 160;
  if (hasTR) {
    if (weightedLen > 155) {
      seg = 1 + Math.ceil((weightedLen - 155) / 142);
      max = 155 + (seg - 1) * 142;
    }
  } else if (weightedLen > 160) {
    seg = Math.ceil(weightedLen / 153);
    max = seg * 153;
  }
  return { weightedLen, max, seg, hasTR };
}

export function parseCustomPhones(raw: string): {
  raw: string;
  ok: boolean;
  reason?: string;
  normalized: string | null;
}[] {
  const lines = String(raw ?? "")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const digits = line.replace(/\D/g, "");
    if (!digits) return { raw: line, ok: false, reason: "boş", normalized: null };
    let norm = digits;
    if (norm.startsWith("0090")) norm = norm.slice(2);
    else if (norm.startsWith("0") && norm.length === 11) norm = "90" + norm.slice(1);
    else if (norm.length === 10 && norm.startsWith("5")) norm = "90" + norm;
    if (norm.length === 12 && norm.startsWith("905")) {
      return { raw: line, ok: true, normalized: norm };
    }
    return {
      raw: line,
      ok: false,
      reason: norm.length < 10 ? "çok kısa" : "geçersiz",
      normalized: null,
    };
  });
}

export function money(n: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

export function money0(n: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0,
  }).format(Math.round(Number(n) || 0));
}

export function fmtTL(n: number): string {
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.round(n))} TL`;
}

export function fmtDate(ts: number | string | null | undefined): string {
  if (!ts) return "-";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
}

export function isThisMonth(ts: number | string | null | undefined): boolean {
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function isThisYear(ts: number | string | null | undefined): boolean {
  if (!ts) return false;
  return new Date(ts).getFullYear() === new Date().getFullYear();
}

export function daysUntil(dateStr: string): number {
  const diff = Math.ceil((new Date(`${dateStr}T00:00:00`).getTime() - Date.now()) / 86400000);
  return Number.isFinite(diff) ? Math.max(0, diff) : 0;
}

export function resolveSMSText(
  tpl: string,
  c: Customer | null,
  animals: Animal[],
  customers: Customer[],
  businessName: string,
  settings: QueueSettings,
  fallbackDemo = false
): { text: string; missing: string[] } {
  const a = c?.purchasedAnimalNumber
    ? animals.find((x) => x.animalNumber === c.purchasedAnimalNumber) ?? null
    : null;
  const boss = a ? ekipBasi(a, customers) : null;
  const qIdx = a?.queueIndex ?? null;
  const missing: string[] = [];

  const val = (key: string, realVal: string | number | null | undefined, demoVal: string): string => {
    if (!tpl.includes(key)) return "";
    if (realVal !== null && realVal !== undefined && realVal !== "") return String(realVal);
    if (fallbackDemo) return demoVal;
    missing.push(key.replace(/[{}]/g, ""));
    return key;
  };

  const map: Record<string, string> = {
    "{ad}": val("{ad}", c?.firstName, "Ali"),
    "{soyad}": val("{soyad}", c?.lastName, "Yılmaz"),
    "{tam_ad}": val("{tam_ad}", c ? fullName(c) : null, "Ali Yılmaz"),
    "{hisse_sayisi}": val("{hisse_sayisi}", c && a ? c.purchasedShareCount : null, "2"),
    "{hisse_nolari}": val(
      "{hisse_nolari}",
      c && a ? getCustomerShareNumbers(c, a, customers).join(", ") || null : null,
      "1, 2"
    ),
    "{hisse}": val("{hisse}", c && a ? c.purchasedShareCount : null, "2"),
    "{hayvan_no}": val("{hayvan_no}", a?.animalNumber, "TR-101"),
    "{kalan_borc}": val("{kalan_borc}", c && a ? fmtTL(remaining(c, a)) : null, "15.000 TL"),
    "{ekip_basi}": val("{ekip_basi}", boss ? fullName(boss) : null, "Ali Yılmaz"),
    "{kesim_sirasi}": val("{kesim_sirasi}", qIdx, "1"),
    "{kesim_saati}": val("{kesim_saati}", qIdx != null ? timeForQueueIdx(qIdx, settings) : null, "07:00"),
    "{isletme_adi}": val("{isletme_adi}", businessName, "Anadolu Kurban Çiftliği"),
  };

  const text = Object.entries(map).reduce(
    (t, [k, v]) => (t.includes(k) ? t.split(k).join(v) : t),
    tpl || ""
  );
  return { text, missing };
}
