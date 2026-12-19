import * as XLSX from "xlsx";
import type { Animal, Customer } from "./types";
import { animalExpenses, ekipBasi, fullName, paidByMethod, payStatus, remaining, sharePrice, totalDue, totalPaid } from "./calculations";

export function downloadAnimalsXLSX(animals: Animal[], customers: Customer[]) {
  const rows = animals.map((a) => {
    const boss = ekipBasi(a, customers);
    return {
      "Küpe No": a.animalNumber,
      Tür: a.isSmallBreed ? "Küçükbaş" : "Büyükbaş",
      Cinsiyet: a.sex === "disi" ? "Dişi" : a.sex === "karisik" ? "Karışık" : "Erkek",
      Irk: a.breed,
      Grup: a.group,
      "Ağırlık (kg)": a.weight,
      "Alış (₺)": a.purchasePrice,
      "Masraf (₺)": animalExpenses(a),
      "Satış (₺)": a.salePrice,
      "Hisse Sayısı": a.shareCount,
      "1 Hisse (₺)": Math.round(sharePrice(a)),
      Durum: a.isSold ? "Satıldı" : "Açık",
      "Ekip Başı": boss ? fullName(boss) : "",
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Hayvanlar");
  XLSX.writeFile(wb, "hayvanlar.xlsx");
}

export function downloadCustomersXLSX(customers: Customer[], animals: Animal[]) {
  const rows = customers.map((c) => {
    const a = animals.find((x) => x.animalNumber === c.purchasedAnimalNumber) ?? null;
    return {
      "Ad Soyad": fullName(c),
      Telefon: c.phoneNumber,
      Hayvan: c.purchasedAnimalNumber ?? "",
      Hisse: c.purchasedShareCount,
      "Hisse No": (c.shareNumbers ?? []).join(", "),
      "Toplam Borç (₺)": Math.round(totalDue(c, a)),
      "Nakit (₺)": paidByMethod(c, "cash"),
      "Havale (₺)": paidByMethod(c, "transfer"),
      "Kredi Kartı (₺)": paidByMethod(c, "visa"),
      "Mahsup (₺)": paidByMethod(c, "offset"),
      "Toplam Ödenen (₺)": totalPaid(c),
      "Kalan (₺)": Math.round(remaining(c, a)),
      Durum: payStatus(c, a),
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Müşteriler");
  XLSX.writeFile(wb, "musteriler.xlsx");
}

export function downloadAnimalTemplateXLSX() {
  const rows = [
    {
      kupe_no: "TR-201",
      tur: "buyukbas",
      cinsiyet: "erkek",
      irk: "Simental",
      grup: "Kurbanlık",
      agirlik: 520,
      alis_fiyati: 120000,
      satis_fiyati: 168000,
      hisse_sayisi: 7,
    },
    {
      kupe_no: "TR-202",
      tur: "kucukbas",
      cinsiyet: "erkek",
      irk: "Merinos",
      grup: "Kurbanlık",
      agirlik: 60,
      alis_fiyati: 13000,
      satis_fiyati: 18500,
      hisse_sayisi: 1,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sablon");
  XLSX.writeFile(wb, "hayvan_sablon.xlsx");
}

export interface ImportedAnimalRow {
  animalNumber: string;
  isSmallBreed: boolean;
  sex: "erkek" | "disi" | "karisik";
  breed: string;
  group: string;
  weight: number;
  purchasePrice: number;
  salePrice: number;
  shareCount: number;
  isJointOwned: boolean;
}

export async function parseAnimalExcelFile(file: File): Promise<ImportedAnimalRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: "" });
  return raw.slice(0, 400).reduce<ImportedAnimalRow[]>((acc, r) => {
    const tag = String(r.kupe_no ?? r["Küpe No"] ?? "").trim();
    if (!tag) return acc;
    const sc = Math.min(20, Math.max(1, Number(r.hisse_sayisi ?? r["Hisse Sayısı"]) || 7));
    const sexRaw = String(r.cinsiyet ?? r["Cinsiyet"] ?? "erkek").toLowerCase();
    const sex = sexRaw.includes("diş") || sexRaw.includes("disi")
      ? "disi"
      : sexRaw.includes("kar")
        ? "karisik"
        : "erkek";
    const turRaw = String(r.tur ?? r["Tür"] ?? "buyukbas").toLowerCase();
    acc.push({
      animalNumber: tag,
      isSmallBreed: turRaw.includes("kucuk") || turRaw.includes("küçük"),
      sex,
      breed: String(r.irk ?? r["Irk"] ?? "").trim(),
      group: String(r.grup ?? r["Grup"] ?? "Kurbanlık").trim() || "Kurbanlık",
      weight: Number(r.agirlik ?? r["Ağırlık (kg)"]) || 0,
      purchasePrice: Number(r.alis_fiyati ?? r["Alış (₺)"]) || 0,
      salePrice: Number(r.satis_fiyati ?? r["Satış (₺)"]) || 0,
      shareCount: sc,
      isJointOwned: sc > 1,
    });
    return acc;
  }, []);
}
