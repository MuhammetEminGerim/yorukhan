"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  ClipboardList,
  Database,
  Download,
  FileSpreadsheet,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Printer,
  Scissors,
  Search,
  Settings,
  Tv,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type {
  Animal,
  AnimalSex,
  AppState,
  CostKind,
  Customer,
  MemberRole,
  PaymentMethod,
  ProcessingStatus,
  PurchasePaymentMethod,
  TVLayout,
} from "@/lib/types";
import { createEmptyState, createSeedState } from "@/lib/seed";
import {
  animalCost,
  animalExpenses,
  animalProfit,
  animalShareholders,
  BREEDS,
  calcSMSSegments,
  COST_KEYS,
  COST_LABELS,
  daysUntil,
  ekipBasi,
  endTimeForQueue,
  fmtDate,
  fmtTL,
  fullName,
  getCustomerShareNumbers,
  incrementTag,
  isThisMonth,
  isThisYear,
  lastPaymentAt,
  METHOD_LABELS,
  METHODS,
  money0,
  paidByMethod,
  parseCustomPhones,
  payStatus,
  PROC_LABELS,
  purchaseStatus,
  remaining,
  resolveSMSText,
  sharePrice,
  SMS_VARS,
  sumArr,
  takenShareNumbersMap,
  timeForQueueIdx,
  totalDue,
  totalPaid,
  TR_CITIES,
  usedShares,
} from "@/lib/calculations";
import {
  downloadAnimalsXLSX,
  downloadAnimalTemplateXLSX,
  downloadCustomersXLSX,
  parseAnimalExcelFile,
  type ImportedAnimalRow,
} from "@/lib/excel";
import { createClient } from "@/lib/supabase/client";
import { loadSupabaseState } from "@/lib/supabase/repo";
import {
  dbAddAnimalCost,
  dbAddCustomerPayment,
  dbAddGroup,
  dbAddPurchasePayment,
  dbBulkCreateAnimals,
  dbClearQueue,
  dbCreateAnimalWithOptionalPurchase,
  dbCreateBusiness,
  dbCreateSMSTemplate,
  dbCreateSupplier,
  dbDeleteAnimal,
  dbDeleteBusiness,
  dbDeleteCustomer,
  dbDeletePurchase,
  dbDeleteSupplier,
  dbInviteTeamMember,
  dbLogSMS,
  dbPatchAnimal,
  dbRemoveTeamMember,
  dbSaveCustomer,
  dbUpdateAnimal,
  dbUpdateBusiness,
  dbUpdateProfile,
  dbUpdatePurchase,
  dbUpdateQueueSettings,
  dbUpdateTeamRole,
} from "@/lib/supabase/mutations";
import { MultiFilter } from "./MultiFilter";
import { ShareBoxes } from "./ShareBoxes";
import { InstallGuideModal, MobileInstallBanner, usePWAInstall } from "./InstallAppPrompt";

const STORE_KEY = "kurban_next_local_v1";

type Route =
  | "panel"
  | "hayvanlar"
  | "hayvan_yeni"
  | "hayvan_detay"
  | "musteriler"
  | "musteri_yeni"
  | "musteri_detay"
  | "odemeler"
  | "odeme_detay"
  | "gider"
  | "alis_detay"
  | "tedarikci_detay"
  | "raporlar"
  | "sms"
  | "sms_gecmis"
  | "kesim"
  | "siramatik"
  | "ekip"
  | "ayarlar"
  | "baslangic";

const TITLES: Record<Route, string> = {
  panel: "Ana Sayfa",
  hayvanlar: "Hayvanlar",
  hayvan_yeni: "Hayvan Ekle",
  hayvan_detay: "Hayvan Detayı",
  musteriler: "Müşteriler",
  musteri_yeni: "Yeni Müşteri",
  musteri_detay: "Müşteri Detayı",
  odemeler: "Ödeme Takibi",
  odeme_detay: "Ödeme Detayı",
  gider: "Gider",
  alis_detay: "Alış Detayı",
  tedarikci_detay: "Tedarikçi Detayı",
  raporlar: "Raporlar",
  sms: "SMS Merkezi",
  sms_gecmis: "SMS Geçmişi",
  kesim: "Kesim Sırası",
  siramatik: "Sıramatik (TV)",
  ekip: "Ekip",
  ayarlar: "Ayarlar",
  baslangic: "Yeni İşletme",
};

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function PayBadge({ status }: { status: "paid" | "partial" | "unpaid" | "lead" }) {
  const map = {
    paid: ["Ödendi", "bg-emerald-100 text-emerald-800"],
    partial: ["Kısmi", "bg-amber-100 text-amber-800"],
    unpaid: ["Ödenmedi", "bg-red-100 text-red-800"],
    lead: ["Lead", "bg-slate-100 text-slate-600"],
  };
  const [label, cls] = map[status];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
}

function PurchaseBadge({ status }: { status: "paid" | "soon" | "debt" }) {
  const map = {
    paid: ["Ödendi", "bg-emerald-100 text-emerald-800"],
    soon: ["Vadesi yakın", "bg-amber-100 text-amber-800"],
    debt: ["Borçlu", "bg-red-100 text-red-800"],
  };
  const [label, cls] = map[status];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
}

export function PanelWorkspace({
  supabaseConfigured,
  userEmail,
  initialState = null,
  initialBusinessName = "",
  serverNowMs = null,
}: {
  supabaseConfigured: boolean;
  userEmail: string | null;
  initialState?: AppState | null;
  initialBusinessName?: string;
  serverNowMs?: number | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<AppState>(() => initialState ?? createEmptyState());
  const [hydrated, setHydrated] = useState(() => Boolean(supabaseConfigured));
  const [dataSource, setDataSource] = useState<"local" | "supabase">(
    supabaseConfigured ? "supabase" : "local"
  );
  const [route, setRoute] = useState<Route>(
    supabaseConfigured && !initialState ? "baslangic" : "panel"
  );
  const [param, setParam] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pwa = usePWAInstall();

  // Filters
  const [aSearch, setASearch] = useState("");
  const [aGroups, setAGroups] = useState<string[]>([]);
  const [aSolds, setASolds] = useState<string[]>([]);
  const [aTypes, setATypes] = useState<string[]>([]);
  const [aSort, setASort] = useState("num_asc");

  const [cSearch, setCSearch] = useState("");
  const [cStatuses, setCStatuses] = useState<string[]>([]);
  const [cMethods, setCMethods] = useState<string[]>([]);
  const [cTypes, setCTypes] = useState<string[]>([]);
  const [cSort, setCSort] = useState("name_asc");

  const [oSearch, setOSearch] = useState("");
  const [oStatuses, setOStatuses] = useState<string[]>([]);
  const [oMethods, setOMethods] = useState<string[]>([]);
  const [oTypes, setOTypes] = useState<string[]>([]);
  const [oSort, setOSort] = useState("last_desc");

  const [gTab, setGTab] = useState<"alislar" | "tedarikciler">("alislar");
  const [gStatus, setGStatus] = useState("all");
  const [gSearch, setGSearch] = useState("");

  // Forms / modals
  const [addMode, setAddMode] = useState<"tek" | "toplu" | "excel">("tek");
  const [excelRows, setExcelRows] = useState<ImportedAnimalRow[]>([]);
  const [excelSupplier, setExcelSupplier] = useState("");
  const [excelPayStatus, setExcelPayStatus] = useState<"paid" | "credit">("paid");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [payModalCustId, setPayModalCustId] = useState<string | null>(null);
  const [pickPayFilter, setPickPayFilter] = useState<string | null>(null);
  const [costModalAnimalId, setCostModalAnimalId] = useState<string | null>(null);
  const [pickCostOpen, setPickCostOpen] = useState(false);
  const [ekipModalAnimalId, setEkipModalAnimalId] = useState<string | null>(null);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [purchasePayId, setPurchasePayId] = useState<string | null>(null);
  const [editPurchaseId, setEditPurchaseId] = useState<string | null>(null);
  const [queueSettingsOpen, setQueueSettingsOpen] = useState(false);
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tvFullscreen, setTvFullscreen] = useState(false);
  const [deleteBizOpen, setDeleteBizOpen] = useState(false);
  const [deleteBizText, setDeleteBizText] = useState("");

  // Drafts
  const [draftAnimal, setDraftAnimal] = useState<{
    id: string | null;
    animalNumber: string;
    isSmallBreed: boolean;
    sex: AnimalSex;
    breed: string;
    group: string;
    weight: number;
    purchasePrice: number;
    purchaseNote: string;
    purchaseDate: string;
    supplierId: string;
    payStatus: "paid" | "partial" | "credit";
    partialPaid: number;
    dueDate: string;
    salePrice: number;
    isJointOwned: boolean;
    shareCount: number;
    partnerCount: number;
    isSold: boolean;
    isClosed: boolean;
    isOffsetFlag: boolean;
    vetCost: { amount: number; description: string; createdAt: number }[];
    foodCost: { amount: number; description: string; createdAt: number }[];
    strawCost: { amount: number; description: string; createdAt: number }[];
    otherCost: { amount: number; description: string; createdAt: number }[];
  } | null>(null);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");

  const [bulk, setBulk] = useState({
    count: 5,
    isSmallBreed: false,
    sex: "erkek" as AnimalSex,
    saleMode: "joint" as "joint" | "single",
    breed: "Simental",
    group: "Kurbanlık",
    priceMode: "per_head" as "per_head" | "total" | "per_kg",
    priceVal: 120000,
    avgWeight: 500,
    salePrice: 168000,
    tagMode: "seq" as "seq" | "none",
    firstTag: "TR-301",
    date: "",
    supplierId: "",
    payStatus: "paid" as "paid" | "partial" | "credit",
    partialPaid: 0,
    dueDate: "",
  });
  const [bulkShowAll, setBulkShowAll] = useState(false);

  const [draftCust, setDraftCust] = useState<{
    id: string | null;
    firstName: string;
    lastName: string;
    phoneNumber: string;
    purchasedAnimalNumber: string;
    purchasedShareCount: number;
    shareNumbers: number[];
    paymentsAndMethods: Record<PaymentMethod, { amount: number; description: string; createdAt: number }[]>;
  } | null>(null);

  const [smsDraft, setSmsDraft] = useState({
    includeCustomers: true,
    ownership: "all",
    payment: "all",
    customNumbers: "",
    text: "Sayın {tam_ad}, {hayvan_no} numaralı kurbanınız için sıranız #{kesim_sirasi}, tahmini saatiniz {kesim_saati}. Kalan bakiye: {kalan_borc}. {isletme_adi}",
  });

  const [newBiz, setNewBiz] = useState({
    name: initialBusinessName,
    city: "",
    district: "",
    phone: "",
  });
  const [creatingBiz, setCreatingBiz] = useState(false);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (supabaseConfigured) {
        if (initialState) {
          // Server Component already fetched and hydrated the active business!
          setBulk((prev) => (prev.date ? prev : { ...prev, date: new Date().toISOString().slice(0, 10) }));
          return;
        }
        // Only run client check if server didn't provide initialState (e.g. session refreshed client-side)
        const remote = await loadSupabaseState();
        if (!active) return;
        if (remote) {
          setState(remote);
          setRoute("panel");
        } else {
          setRoute("baslangic");
        }
        setBulk((prev) => (prev.date ? prev : { ...prev, date: new Date().toISOString().slice(0, 10) }));
        return;
      }
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw && active) {
          setState(JSON.parse(raw) as AppState);
        } else if (active) {
          setState(createSeedState());
        }
      } catch {
        if (active) setState(createSeedState());
      }
      if (active) {
        setBulk((prev) => (prev.date ? prev : { ...prev, date: new Date().toISOString().slice(0, 10) }));
        setHydrated(true);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [supabaseConfigured, initialState]);

  useEffect(() => {
    if (hydrated && dataSource === "local") {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    }
  }, [state, hydrated, dataSource]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setPayModalCustId(null);
        setPickPayFilter(null);
        setCostModalAnimalId(null);
        setPickCostOpen(false);
        setEkipModalAnimalId(null);
        setSupplierModalOpen(false);
        setPurchasePayId(null);
        setEditPurchaseId(null);
        setQueueSettingsOpen(false);
        setTplModalOpen(false);
        setMobileMenuOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const updateState = (updater: (prev: AppState) => AppState) => {
    setState((prev) => updater(prev));
  };

  const refreshFromSupabase = async (bizId?: string): Promise<boolean> => {
    const remote = await loadSupabaseState(bizId ?? state.activeBusinessId);
    if (remote) {
      setState(remote);
      setDataSource("supabase");
      return true;
    } else if (supabaseConfigured) {
      setState(createEmptyState());
      setDataSource("supabase");
      setRoute("baslangic");
    }
    return false;
  };

  const getAnimal = (id: string | null) => (id ? state.animals.find((a) => a.id === id) ?? null : null);
  const getAnimalByNum = (num: string | null) =>
    num ? state.animals.find((a) => a.animalNumber === num) ?? null : null;
  const getCustomer = (id: string | null) => (id ? state.customers.find((c) => c.id === id) ?? null : null);
  const getSupplier = (id: string | null) => (id ? state.suppliers.find((s) => s.id === id) ?? null : null);

  const queueList = useMemo(
    () => state.animals.filter((a) => a.queueIndex != null).sort((a, b) => (a.queueIndex ?? 0) - (b.queueIndex ?? 0)),
    [state.animals]
  );
  const notInQueue = useMemo(() => state.animals.filter((a) => a.queueIndex == null), [state.animals]);

  const go = (next: Route, nextParam: string | null = null, force = false) => {
    if (!force && supabaseConfigured && state.activeBusinessId === "init" && next !== "baslangic") {
      setRoute("baslangic");
      setMobileMenuOpen(false);
      notify("Başlamak için önce işletmenizi oluşturun.");
      return;
    }
    setRoute(next);
    setParam(nextParam);
    setMobileMenuOpen(false);
    if (next === "hayvan_yeni" && !nextParam) {
      setDraftAnimal({
        id: null,
        animalNumber: "",
        isSmallBreed: false,
        sex: "erkek",
        breed: "Simental",
        group: state.groups[0] ?? "Kurbanlık",
        weight: 500,
        purchasePrice: 0,
        purchaseNote: "",
        purchaseDate: new Date().toISOString().slice(0, 10),
        supplierId: "",
        payStatus: "paid",
        partialPaid: 0,
        dueDate: "",
        salePrice: 0,
        isJointOwned: true,
        shareCount: 7,
        partnerCount: 0,
        isSold: false,
        isClosed: false,
        isOffsetFlag: false,
        vetCost: [],
        foodCost: [],
        strawCost: [],
        otherCost: [],
      });
    }
    if (next === "musteri_yeni" && !nextParam) {
      setDraftCust({
        id: null,
        firstName: "",
        lastName: "",
        phoneNumber: "",
        purchasedAnimalNumber: "",
        purchasedShareCount: 1,
        shareNumbers: [],
        paymentsAndMethods: { cash: [], transfer: [], visa: [], offset: [] },
      });
    }
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const openEditAnimal = (a: Animal) => {
    setDraftAnimal({
      id: a.id,
      animalNumber: a.animalNumber,
      isSmallBreed: a.isSmallBreed,
      sex: a.sex,
      breed: a.breed,
      group: a.group,
      weight: a.weight,
      purchasePrice: a.purchasePrice,
      purchaseNote: a.purchaseNote,
      purchaseDate: new Date().toISOString().slice(0, 10),
      supplierId: "",
      payStatus: "paid",
      partialPaid: 0,
      dueDate: "",
      salePrice: a.salePrice,
      isJointOwned: a.isJointOwned,
      shareCount: a.shareCount,
      partnerCount: a.partnerCount,
      isSold: a.isSold,
      isClosed: a.isClosed,
      isOffsetFlag: a.isOffsetFlag,
      vetCost: [...a.vetCost],
      foodCost: [...a.foodCost],
      strawCost: [...a.strawCost],
      otherCost: [...a.otherCost],
    });
    setAddMode("tek");
    go("hayvan_yeni", a.id);
  };

  const openEditCustomer = (c: Customer) => {
    const a = getAnimalByNum(c.purchasedAnimalNumber);
    setDraftCust({
      id: c.id,
      firstName: c.firstName,
      lastName: c.lastName,
      phoneNumber: c.phoneNumber,
      purchasedAnimalNumber: c.purchasedAnimalNumber ?? "",
      purchasedShareCount: c.purchasedShareCount,
      shareNumbers: getCustomerShareNumbers(c, a, state.customers),
      paymentsAndMethods: {
        cash: [...c.paymentsAndMethods.cash],
        transfer: [...c.paymentsAndMethods.transfer],
        visa: [...c.paymentsAndMethods.visa],
        offset: [...c.paymentsAndMethods.offset],
      },
    });
    go("musteri_yeni", c.id);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    router.push("/giris");
    router.refresh();
  };

  const switchBusiness = async (val: string) => {
    if (val === "__new__") {
      setNewBiz({ name: "", city: "", district: "", phone: "" });
      go("baslangic");
      return;
    }
    if (val === state.activeBusinessId) return;
    if (dataSource === "supabase") {
      await refreshFromSupabase(val);
      go("panel");
      return;
    }
    updateState((prev) => {
      const snap = {
        business: prev.business,
        groups: prev.groups,
        suppliers: prev.suppliers,
        purchases: prev.purchases,
        animals: prev.animals,
        customers: prev.customers,
        smsTemplates: prev.smsTemplates,
        smsHistory: prev.smsHistory,
        team: prev.team,
        queueSettings: prev.queueSettings,
      };
      const workspaces = { ...prev.workspaces, [prev.activeBusinessId]: snap };
      const target = workspaces[val];
      if (!target) return prev;
      return { ...prev, ...target, activeBusinessId: val, workspaces };
    });
    go("panel");
  };

  const activeNav = (() => {
    if (route === "hayvan_yeni" || route === "hayvan_detay") return "hayvanlar";
    if (route === "musteri_yeni" || route === "musteri_detay") return "musteriler";
    if (route === "odeme_detay") return "odemeler";
    if (route === "alis_detay" || route === "tedarikci_detay") return "gider";
    if (route === "sms_gecmis") return "sms";
    return route;
  })();

  const saveAnimal = async () => {
    if (!draftAnimal) return;
    const num = draftAnimal.animalNumber.trim();
    if (!num) return notify("Küpe numarası gerekli");
    if (state.animals.some((a) => a.animalNumber === num && a.id !== draftAnimal.id)) {
      return notify("Bu küpe numarası zaten kayıtlı");
    }
    if (!draftAnimal.id && draftAnimal.purchasePrice > 0 && draftAnimal.payStatus === "credit" && !draftAnimal.dueDate) {
      return notify("Vade tarihini girin.");
    }
    if (draftAnimal.id) {
      const targetId = draftAnimal.id;
      const old = state.animals.find((x) => x.id === targetId);
      if (!old) return;
      const updated: Animal = { ...old, ...draftAnimal, id: targetId, animalNumber: num };
      if (dataSource === "supabase") {
        const res = await dbUpdateAnimal(state.activeBusinessId, updated);
        if (!res.ok) return notify(res.error ?? "Güncelleme başarısız");
        await refreshFromSupabase();
        notify(`${num} güncellendi`);
        go("hayvan_detay", targetId);
        return;
      }
      updateState((prev) => {
        const oldNum = old.animalNumber;
        const animals = prev.animals.map((x) => (x.id === targetId ? updated : x));
        const customers =
          oldNum !== num
            ? prev.customers.map((c) =>
                c.purchasedAnimalNumber === oldNum ? { ...c, purchasedAnimalNumber: num } : c
              )
            : prev.customers;
        const purchases = prev.purchases.map((p) => {
          const updatedNums = p.animalNumbers.map((an) => (an === oldNum ? num : an));
          if (!updatedNums.includes(num)) return { ...p, animalNumbers: updatedNums };
          const totalAmount = updatedNums.reduce((sum, an) => {
            const found = animals.find((x) => x.animalNumber === an);
            return sum + (found ? Number(found.purchasePrice) || 0 : 0);
          }, 0);
          return {
            ...p,
            animalNumbers: updatedNums,
            totalAmount,
            paymentStatus: p.paidAmount >= totalAmount ? "paid" : p.paidAmount > 0 ? "partial" : p.paymentStatus,
          };
        });
        return { ...prev, animals, customers, purchases };
      });
      notify(`${num} güncellendi`);
      go("hayvan_detay", targetId);
      return;
    }

    const newId = uid("a");
    const newPurchaseId = draftAnimal.purchasePrice > 0 ? uid("p") : null;
    const item: Animal = {
      id: newId,
      purchaseId: newPurchaseId,
      animalNumber: num,
      isSmallBreed: draftAnimal.isSmallBreed,
      sex: draftAnimal.sex,
      breed: draftAnimal.breed,
      group: draftAnimal.group,
      weight: draftAnimal.weight,
      purchasePrice: draftAnimal.purchasePrice,
      purchaseNote: draftAnimal.purchaseNote,
      salePrice: draftAnimal.salePrice,
      isJointOwned: draftAnimal.isJointOwned,
      shareCount: draftAnimal.shareCount,
      partnerCount: draftAnimal.partnerCount,
      isSold: draftAnimal.isSold,
      isClosed: draftAnimal.isClosed,
      isOffsetFlag: draftAnimal.isOffsetFlag,
      ekipBasiCustomerId: null,
      processingStatus: "bekliyor",
      queueIndex: null,
      vetCost: draftAnimal.vetCost,
      foodCost: draftAnimal.foodCost,
      strawCost: draftAnimal.strawCost,
      otherCost: draftAnimal.otherCost,
      createdAt: Date.now(),
    };
    if (dataSource === "supabase") {
      const res = await dbCreateAnimalWithOptionalPurchase(
        state.activeBusinessId,
        item,
        item.purchasePrice > 0
          ? {
              date: draftAnimal.purchaseDate || new Date().toISOString().slice(0, 10),
              supplierId: draftAnimal.supplierId,
              payStatus: draftAnimal.payStatus,
              partialPaid: draftAnimal.partialPaid,
              dueDate: draftAnimal.dueDate,
              note: draftAnimal.purchaseNote || `Tekil alış (${num})`,
            }
          : undefined
      );
      if (!res.ok || !res.data) return notify(res.error ?? "Kayıt başarısız");
      await refreshFromSupabase();
      notify(`${num} kaydedildi`);
      go("hayvan_detay", res.data.animalId);
      return;
    }
    const initPaid =
      draftAnimal.payStatus === "paid"
        ? draftAnimal.purchasePrice
        : draftAnimal.payStatus === "partial"
          ? Math.min(draftAnimal.purchasePrice, Math.max(0, draftAnimal.partialPaid))
          : 0;
    const pDate = draftAnimal.purchaseDate || new Date().toISOString().slice(0, 10);
    updateState((prev) => {
      const purchases = newPurchaseId
        ? [
            {
              id: newPurchaseId,
              date: pDate,
              supplierId: draftAnimal.supplierId,
              animalNumbers: [num],
              totalAmount: draftAnimal.purchasePrice,
              paidAmount: initPaid,
              paymentStatus: draftAnimal.payStatus,
              dueDate: draftAnimal.dueDate,
              note: draftAnimal.purchaseNote || `Tekil alış (${num})`,
              payments:
                initPaid > 0
                  ? [
                      {
                        amount: initPaid,
                        method: "cash" as PurchasePaymentMethod,
                        date: pDate,
                        note: draftAnimal.payStatus === "paid" ? "Peşin ödeme" : "İlk kısmi ödeme",
                      },
                    ]
                  : [],
            },
            ...prev.purchases,
          ]
        : prev.purchases;
      return { ...prev, animals: [...prev.animals, item], purchases };
    });
    notify(`${num} kaydedildi`);
    go("hayvan_detay", newId);
  };

  const commitBulk = async () => {
    const count = Math.min(200, Math.max(1, bulk.count));
    const missingKg = bulk.priceMode === "per_kg" && !(bulk.avgWeight > 0);
    const tagOk = bulk.tagMode === "none" || /\d+$/.test(bulk.firstTag.trim());
    if (missingKg) return notify("Kilo başı fiyat için ortalama kiloyu girin.");
    if (bulk.tagMode === "seq" && !tagOk) return notify("İlk küpe numarası rakamla bitmeli.");
    if (bulk.payStatus === "credit" && !bulk.dueDate) return notify("Vade tarihini girin.");

    const perHead =
      bulk.priceMode === "total"
        ? bulk.priceVal / count
        : bulk.priceMode === "per_kg"
          ? bulk.priceVal * bulk.avgWeight
          : bulk.priceVal;
    const baseTag = bulk.tagMode === "none" ? "HC-0001" : bulk.firstTag.trim();
    const pId = uid("p");
    const created: Animal[] = [];
    const createdNums: string[] = [];
    for (let i = 0; i < count; i++) {
      let num = incrementTag(baseTag, i) ?? `HC-${i + 1}`;
      if (state.animals.some((a) => a.animalNumber === num)) num = `${num}-${i + 1}`;
      createdNums.push(num);
      created.push({
        id: uid("a"),
        purchaseId: pId,
        animalNumber: num,
        isSmallBreed: bulk.isSmallBreed,
        sex: bulk.sex,
        breed: bulk.breed,
        group: bulk.group,
        weight: bulk.avgWeight,
        purchasePrice: Math.round(perHead * 100) / 100,
        purchaseNote: "Toplu alış",
        salePrice: bulk.salePrice,
        isJointOwned: bulk.saleMode === "joint",
        shareCount: bulk.saleMode === "joint" ? 7 : 1,
        partnerCount: 0,
        isSold: false,
        isClosed: false,
        isOffsetFlag: false,
        ekipBasiCustomerId: null,
        processingStatus: "bekliyor",
        queueIndex: null,
        vetCost: [],
        foodCost: [],
        strawCost: [],
        otherCost: [],
        createdAt: Date.now(),
      });
    }
    const totalAmount = Math.round(perHead * count * 100) / 100;
    const paidAmount =
      bulk.payStatus === "paid"
        ? totalAmount
        : bulk.payStatus === "partial"
          ? Math.min(totalAmount, Math.max(0, bulk.partialPaid))
          : 0;
    const pDate = bulk.date || new Date().toISOString().slice(0, 10);
    if (dataSource === "supabase") {
      const res = await dbBulkCreateAnimals(state.activeBusinessId, created, {
        date: pDate,
        supplierId: bulk.supplierId,
        totalAmount,
        paidAmount,
        payStatus: bulk.payStatus,
        dueDate: bulk.dueDate,
        note: `Toplu kayıt (${count} hayvan)`,
      });
      if (!res.ok) return notify(res.error ?? "Toplu kayıt başarısız");
      await refreshFromSupabase();
      notify(`${count} hayvan eklendi ve Gider'e tek alış olarak işlendi`);
      go("hayvanlar");
      return;
    }
    updateState((prev) => ({
      ...prev,
      animals: [...prev.animals, ...created],
      purchases: [
        {
          id: pId,
          date: pDate,
          supplierId: bulk.supplierId,
          animalNumbers: createdNums,
          totalAmount,
          paidAmount,
          paymentStatus: bulk.payStatus,
          dueDate: bulk.dueDate,
          note: `Toplu kayıt (${count} hayvan)`,
          payments:
            paidAmount > 0
              ? [
                  {
                    amount: paidAmount,
                    method: "cash" as PurchasePaymentMethod,
                    date: pDate,
                    note: bulk.payStatus === "paid" ? "Peşin ödeme" : "İlk kısmi ödeme",
                  },
                ]
              : [],
        },
        ...prev.purchases,
      ],
    }));
    notify(`${count} hayvan eklendi ve Gider'e tek alış olarak işlendi`);
    go("hayvanlar");
  };

  const saveCustomer = async () => {
    if (!draftCust || !draftCust.firstName.trim()) return notify("Ad gerekli");
    const a = getAnimalByNum(draftCust.purchasedAnimalNumber || null);
    if (a) {
      const taken = takenShareNumbersMap(a, state.customers, draftCust.id);
      const free = a.shareCount - Object.keys(taken).length;
      if (free <= 0) return notify("Bu hayvanda boş hisse kalmadı");
      if (draftCust.shareNumbers.length > free) return notify(`En fazla ${free} boş hisse seçilebilir`);
    }
    const shareNums = a ? [...draftCust.shareNumbers].sort((x, y) => x - y) : [];
    const targetId = draftCust.id ?? uid("c");
    const record: Customer = {
      id: targetId,
      firstName: draftCust.firstName.trim(),
      lastName: draftCust.lastName.trim(),
      phoneNumber: draftCust.phoneNumber.trim(),
      purchasedAnimalNumber: draftCust.purchasedAnimalNumber || null,
      purchasedShareCount: shareNums.length || draftCust.purchasedShareCount,
      shareNumbers: shareNums,
      paymentsAndMethods: draftCust.paymentsAndMethods,
      createdAt: draftCust.id
        ? getCustomer(draftCust.id)?.createdAt ?? Date.now()
        : Date.now(),
    };
    if (dataSource === "supabase") {
      const res = await dbSaveCustomer(state.activeBusinessId, record, a?.id ?? null, Boolean(draftCust.id));
      if (!res.ok || !res.data) return notify(res.error ?? "Müşteri kaydedilemedi");
      await refreshFromSupabase();
      notify(`${fullName(record)} ${draftCust.id ? "güncellendi" : "kaydedildi"}`);
      go("musteri_detay", res.data.customerId);
      return;
    }
    updateState((prev) => ({
      ...prev,
      customers: draftCust.id
        ? prev.customers.map((c) => (c.id === draftCust.id ? record : c))
        : [...prev.customers, record],
    }));
    notify(`${fullName(record)} ${draftCust.id ? "güncellendi" : "kaydedildi"}`);
    go("musteri_detay", targetId);
  };

  // --- Shared Panel Computed Metrics ---
  const panelMetrics = useMemo(() => {
    const small = state.animals.filter((a) => a.isSmallBreed).length;
    const sold = state.animals.filter((a) => a.isSold).length;
    let paidCnt = 0;
    let waitCnt = 0;
    let newThisMonth = 0;
    let owedTotal = 0;
    let owedCust = 0;
    let collectedMonth = 0;
    let expenseMonth = 0;
    let yemMonth = 0;
    let vetMonth = 0;
    let samanMonth = 0;
    const debtors: { c: Customer; a: Animal; rem: number }[] = [];
    const feed: { at: number; title: string; sub: string; cls: string }[] = [];

    const animalByNum = new Map(state.animals.map((an) => [an.animalNumber, an]));
    for (const c of state.customers) {
      const a = c.purchasedAnimalNumber ? animalByNum.get(c.purchasedAnimalNumber) ?? null : null;
      const st = payStatus(c, a);
      if (st === "paid") paidCnt++;
      else if (st === "partial" || st === "unpaid") waitCnt++;
      if (isThisMonth(c.createdAt)) newThisMonth++;
      feed.push({
        at: c.createdAt,
        title: `${fullName(c)} eklendi`,
        sub: a ? `Hayvan #${a.animalNumber} · ${a.isSmallBreed ? "küçükbaş" : `${c.purchasedShareCount} hisse`}` : c.phoneNumber || "Lead",
        cls: "bg-blue-100 text-blue-800",
      });
      const rem = remaining(c, a);
      if (rem > 0 && a) {
        owedTotal += rem;
        owedCust++;
        debtors.push({ c, a, rem });
      }
      for (const m of METHODS) {
        for (const p of c.paymentsAndMethods[m]) {
          if (m !== "offset" && isThisMonth(p.createdAt)) collectedMonth += p.amount;
          feed.push({
            at: p.createdAt,
            title: `${money0(p.amount)} ödeme alındı`,
            sub: `${fullName(c)} · ${METHOD_LABELS[m]}`,
            cls: "bg-emerald-100 text-emerald-800",
          });
        }
      }
    }
    for (const a of state.animals) {
      for (const k of COST_KEYS) {
        for (const x of a[k]) {
          if (isThisMonth(x.createdAt)) {
            expenseMonth += x.amount;
            if (k === "foodCost") yemMonth += x.amount;
            if (k === "vetCost") vetMonth += x.amount;
            if (k === "strawCost") samanMonth += x.amount;
          }
          feed.push({
            at: x.createdAt,
            title: `${COST_LABELS[k]} masrafı — ${money0(x.amount)}`,
            sub: `${a.animalNumber}${x.description ? ` · ${x.description}` : ""}`,
            cls: "bg-amber-100 text-amber-800",
          });
        }
      }
    }
    debtors.sort((x, y) => y.rem - x.rem || fullName(x.c).localeCompare(fullName(y.c), "tr"));
    feed.sort((x, y) => y.at - x.at);
    return { small, sold, paidCnt, waitCnt, newThisMonth, owedTotal, owedCust, collectedMonth, expenseMonth, yemMonth, vetMonth, samanMonth, debtors, feed };
  }, [state.animals, state.customers]);

  const navItem = (r: Route, label: string, icon: React.ReactNode, badge?: string | number) => (
    <button
      key={r}
      onClick={() => go(r)}
      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13.5px] transition ${
        activeNav === r
          ? "bg-emerald-700 text-white font-semibold"
          : "text-[#bdd0c6] hover:bg-white/10 hover:text-white"
      }`}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        <span>{label}</span>
      </span>
      {badge !== undefined && (
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">{badge}</span>
      )}
    </button>
  );

  // --- VIEWS ---
  const renderView = () => {
    if (route === "panel") {
      const m = panelMetrics;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button onClick={() => { setAddMode("tek"); go("hayvan_yeni"); }} className="text-left rounded-xl bg-white border border-[#dfe5e2] p-3.5 hover:border-emerald-700 transition shadow-sm">
              <strong className="block text-sm">+ Hayvan ekle</strong>
              <span className="text-xs text-[#5d6c65]">Tek, toplu veya .xlsx</span>
            </button>
            <button onClick={() => go("musteri_yeni")} className="text-left rounded-xl bg-white border border-[#dfe5e2] p-3.5 hover:border-emerald-700 transition shadow-sm">
              <strong className="block text-sm">+ Müşteri ekle</strong>
              <span className="text-xs text-[#5d6c65]">Lead veya hissedar</span>
            </button>
            <button onClick={() => setPickPayFilter("")} className="text-left rounded-xl bg-white border border-[#dfe5e2] p-3.5 hover:border-emerald-700 transition shadow-sm">
              <strong className="block text-sm">₺ Ödeme al</strong>
              <span className="text-xs text-[#5d6c65]">Müşteri seç ve tahsil et</span>
            </button>
            <button onClick={() => setPickCostOpen(true)} className="text-left rounded-xl bg-white border border-[#dfe5e2] p-3.5 hover:border-emerald-700 transition shadow-sm">
              <strong className="block text-sm">− Masraf gir</strong>
              <span className="text-xs text-[#5d6c65]">Hayvan seç ve gider ekle</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div onClick={() => go("hayvanlar")} className="cursor-pointer rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm hover:border-emerald-600">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5d6c65]">Hayvanlar</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">{state.animals.length}</div>
              <div className="text-xs text-[#5d6c65]">{state.animals.length - m.small} büyükbaş · {m.small} küçükbaş</div>
              <div className="text-xs text-[#5d6c65]">{m.sold} satıldı · {state.animals.length - m.sold} satışta</div>
            </div>
            <div onClick={() => go("musteriler")} className="cursor-pointer rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm hover:border-emerald-600">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5d6c65]">Müşteriler</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">{state.customers.length}</div>
              <div className="text-xs text-[#5d6c65]">Bu ay {m.newThisMonth} yeni</div>
              <div className="text-xs text-[#5d6c65]">{m.paidCnt} ödedi · {m.waitCnt} bekliyor</div>
            </div>
            <div onClick={() => go("odemeler")} className="cursor-pointer rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm hover:border-emerald-600">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5d6c65]">Bekleyen alacak</div>
              <div className="text-2xl font-extrabold tabular-nums text-red-700 mt-1">{money0(m.owedTotal)}</div>
              <div className="text-xs text-[#5d6c65]">{m.owedCust} müşteriden</div>
              <div className="text-xs text-[#5d6c65]">Bu ay {money0(m.collectedMonth)} tahsil edildi (Mahsup hariç)</div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#5d6c65]">Bu ayki masraf</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">{money0(m.expenseMonth)}</div>
              <div className="text-xs text-[#5d6c65]">Yem {money0(m.yemMonth)} · Veteriner {money0(m.vetMonth)} · Saman {money0(m.samanMonth)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-bold text-sm">Ödemesi bekleyenler</h3>
                  <p className="text-xs text-[#5d6c65]">Kalan borca göre yüksekten düşüğe</p>
                </div>
                <button onClick={() => go("odemeler")} className="text-xs font-semibold text-emerald-700 hover:underline">Tümünü gör</button>
              </div>
              {m.debtors.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#5d6c65]">Bekleyen ödeme yok.</div>
              ) : (
                m.debtors.slice(0, 6).map(({ c, a, rem }) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 border-b last:border-b-0 border-[#edf1ef]">
                    <div>
                      <button onClick={() => go("musteri_detay", c.id)} className="font-semibold text-sm hover:text-emerald-700">{fullName(c)}</button>
                      <div className="text-xs text-[#5d6c65]">{a.animalNumber} · {a.isSmallBreed ? "küçükbaş" : `${c.purchasedShareCount} hisse`}</div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-red-700 tabular-nums">{money0(rem)}</span>
                      <button onClick={() => setPayModalCustId(c.id)} className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-xs font-semibold text-white">Ödeme Al</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-sm">Kurban {state.business.kurbanDate.slice(0, 4)}</h3>
                    <p className="text-xs text-[#5d6c65]">
                      {m.sold} hayvan satıldı · {queueList.length ? `kesim sırası ${queueList.length} hayvan` : "kesim sırası henüz oluşturulmadı"}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black tabular-nums leading-none">{kurbanDays ?? "—"}</div>
                    <div className="text-[10px] font-bold text-[#5d6c65] tracking-wider">GÜN</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => go("kesim")} className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white">Kesim Sırası</button>
                  <button onClick={() => go("siramatik")} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold hover:bg-[#f8faf9]">Sıramatik TV</button>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
                <h3 className="font-bold text-sm mb-2">Son hareketler</h3>
                {m.feed.slice(0, 6).map((f, i) => (
                  <div key={i} className="flex items-center justify-between py-2 border-b last:border-b-0 border-[#edf1ef]">
                    <div>
                      <div className="text-[13px] font-semibold">{f.title}</div>
                      <div className="text-[11.5px] text-[#5d6c65]">{f.sub}</div>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${f.cls}`}>{fmtDate(f.at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (route === "hayvanlar") {
      const list = state.animals
        .filter((a) => {
          if (aSearch && !a.animalNumber.toLowerCase().includes(aSearch.toLowerCase())) return false;
          if (aGroups.length && !aGroups.includes(a.group)) return false;
          if (aSolds.length && !aSolds.includes(a.isSold ? "sold" : "unsold")) return false;
          if (aTypes.length && !aTypes.includes(a.isJointOwned ? "joint" : "single")) return false;
          return true;
        })
        .sort((a, b) => {
          if (aSort === "num_desc") return b.animalNumber.localeCompare(a.animalNumber, "tr");
          if (aSort === "new_desc") return b.createdAt - a.createdAt;
          if (aSort === "new_asc") return a.createdAt - b.createdAt;
          if (aSort === "q_asc") return (a.queueIndex ?? 99999) - (b.queueIndex ?? 99999);
          if (aSort === "q_desc") return (b.queueIndex ?? -1) - (a.queueIndex ?? -1);
          return a.animalNumber.localeCompare(b.animalNumber, "tr");
        });

      return (
        <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold">Hayvanlar ({list.length})</h3>
              <p className="text-xs text-[#5d6c65]">Toplam {state.animals.length} kayıtlı hayvan</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => downloadAnimalsXLSX(state.animals, state.customers)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold hover:bg-[#f8faf9]">
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
              </button>
              <button onClick={() => { setAddMode("toplu"); go("hayvan_yeni"); }} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold hover:bg-[#f8faf9]">Toplu Kayıt</button>
              <button onClick={() => { setAddMode("tek"); go("hayvan_yeni"); }} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white">
                <Plus className="w-3.5 h-3.5" /> Hayvan Ekle
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <input value={aSearch} onChange={(e) => setASearch(e.target.value)} placeholder="Küpe no..." className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-[13px] min-w-[180px]" />
            <MultiFilter label="Grup" options={state.groups.map((g) => [g, g])} selected={aGroups} onChange={setAGroups} />
            <MultiFilter label="Durum" options={[["sold", "Satıldı"], ["unsold", "Satılmadı"]]} selected={aSolds} onChange={setASolds} />
            <MultiFilter label="Tip" options={[["joint", "Hisseli"], ["single", "Müstakil"]]} selected={aTypes} onChange={setATypes} />
            <select value={aSort} onChange={(e) => setASort(e.target.value)} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-[13px]">
              <option value="num_asc">Küpe No (A→Z)</option>
              <option value="num_desc">Küpe No (Z→A)</option>
              <option value="new_desc">Eklenme (Yeni → Eski)</option>
              <option value="new_asc">Eklenme (Eski → Yeni)</option>
              <option value="q_asc">Kesim sırası (1 → N)</option>
              <option value="q_desc">Kesim sırası (N → 1)</option>
            </select>
            {(aSearch || aGroups.length || aSolds.length || aTypes.length) ? (
              <button onClick={() => { setASearch(""); setAGroups([]); setASolds([]); setATypes([]); }} className="text-xs font-semibold text-emerald-700 hover:underline">Tümünü Temizle</button>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]">
                  <th className="text-left px-3 py-2">Küpe No</th>
                  <th className="text-left px-3 py-2">Tür</th>
                  <th className="text-right px-3 py-2">Ağırlık</th>
                  <th className="text-right px-3 py-2">Satış Fiyatı</th>
                  <th className="text-right px-3 py-2">Hisse Fiyatı</th>
                  <th className="text-left px-3 py-2">Satış Tipi</th>
                  <th className="text-left px-3 py-2">Hisse Durumu</th>
                  <th className="text-left px-3 py-2">Durum</th>
                  <th className="text-left px-3 py-2">Ekip Başı</th>
                  <th className="text-right px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr><td colSpan={10} className="text-center py-8 text-[#5d6c65]">{state.animals.length ? "Bu filtreye uyan hayvan bulunamadı." : "Henüz hayvan yok. Yeni hayvan ekleyin."}</td></tr>
                ) : (
                  list.map((a) => {
                    const hs = animalShareholders(state.customers, a.animalNumber);
                    const used = usedShares(state.customers, a.animalNumber);
                    const boss = ekipBasi(a, state.customers);
                    return (
                      <tr key={a.id} onClick={() => go("hayvan_detay", a.id)} className="border-b last:border-b-0 border-[#edf1ef] hover:bg-[#f6faf8] cursor-pointer">
                        <td className="px-3 py-2.5"><strong>{a.animalNumber}</strong><div className="text-[11px] text-[#5d6c65]">{a.group} · {a.breed || "-"}</div></td>
                        <td className="px-3 py-2.5">{a.isSmallBreed ? "Küçükbaş" : "Büyükbaş"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{a.weight} kg</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{money0(a.salePrice)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{a.isJointOwned ? money0(sharePrice(a)) : "—"}</td>
                        <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${a.isJointOwned ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600"}`}>{a.isJointOwned ? "Hisseli" : "Müstakil"}</span></td>
                        <td className="px-3 py-2.5 tabular-nums">{used ? `${used} / ${a.shareCount} satıldı` : "Stokta"}</td>
                        <td className="px-3 py-2.5">{a.isSold ? <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[11px] font-bold">Satıldı</span> : <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-bold">Açık</span>}</td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          {a.isJointOwned && hs.length > 0 ? (
                            <button onClick={() => setEkipModalAnimalId(a.id)} className="rounded-md border border-[#cbd5d0] px-2 py-1 text-xs font-semibold hover:bg-[#f8faf9]">
                              {boss ? fullName(boss) : "Ekip Başı Seç"}
                            </button>
                          ) : (
                            boss ? fullName(boss) : "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          {hs.length > 0 && (
                            <button onClick={() => (hs.length === 1 ? setPayModalCustId(hs[0].id) : setPickPayFilter(a.animalNumber))} className="rounded-md bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-xs font-semibold text-white">
                              Ödeme Al
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (route === "hayvan_yeni" && draftAnimal) {
      const d = draftAnimal;
      const breedOpts = d.isSmallBreed ? BREEDS.kucukbas : BREEDS.buyukbas;
      const tCost = animalCost(d);
      const profit = animalProfit(d);
      const sp = sharePrice(d);
      const missingKg = bulk.priceMode === "per_kg" && !(bulk.avgWeight > 0);
      const tagOk = bulk.tagMode === "none" || /\d+$/.test(bulk.firstTag.trim());
      const bulkPerHead = missingKg ? 0 : bulk.priceMode === "total" ? bulk.priceVal / Math.max(1, bulk.count) : bulk.priceMode === "per_kg" ? bulk.priceVal * bulk.avgWeight : bulk.priceVal;
      const baseTag = bulk.tagMode === "none" ? "HC-0001" : bulk.firstTag.trim();
      const lastTag = tagOk ? incrementTag(baseTag, Math.max(1, bulk.count) - 1) : null;
      const bulkErrors: string[] = [];
      if (missingKg) bulkErrors.push("Kilo başı fiyat için ortalama kiloyu girin.");
      if (bulk.tagMode === "seq" && !tagOk) bulkErrors.push("İlk küpe numarası rakamla bitmeli.");
      if (bulk.payStatus === "credit" && !bulk.dueDate) bulkErrors.push("Vade tarihini girin.");

      return (
        <div className="space-y-3">
          <button onClick={() => go("hayvanlar")} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Hayvanlara dön</button>
          <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
            {(["tek", "toplu", "excel"] as const).map((m) => (
              <button key={m} onClick={() => setAddMode(m)} className={`px-3 py-1.5 rounded-md text-xs font-semibold ${addMode === m ? "bg-white shadow-sm" : "text-[#5d6c65]"}`}>
                {m === "tek" ? "Tek hayvan" : m === "toplu" ? "Toplu kayıt" : "Excel'den yükle (.xlsx)"}
              </button>
            ))}
          </div>

          {addMode === "tek" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
                  <h3 className="font-bold text-sm">Genel</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Küpe Numarası *</label><input value={d.animalNumber} onChange={(e) => setDraftAnimal({ ...d, animalNumber: e.target.value })} placeholder="TR-105" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ağırlık (kg)</label><input type="number" min={0} value={d.weight || ""} onChange={(e) => setDraftAnimal({ ...d, weight: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tür</label><select value={String(d.isSmallBreed)} onChange={(e) => { const sm = e.target.value === "true"; setDraftAnimal({ ...d, isSmallBreed: sm, breed: sm ? "Akkaraman" : "Simental" }); }} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="false">Büyükbaş</option><option value="true">Küçükbaş</option></select></div>
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Cinsiyet</label><select value={d.sex} onChange={(e) => setDraftAnimal({ ...d, sex: e.target.value as AnimalSex })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="erkek">Erkek</option><option value="disi">Dişi</option></select></div>
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Irk</label><select value={d.breed} onChange={(e) => setDraftAnimal({ ...d, breed: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm">{breedOpts.map((b) => <option key={b}>{b}</option>)}</select></div>
                    <div>
                      <label className="block text-xs font-semibold text-[#5d6c65] mb-1">Grup</label>
                      <div className="flex gap-1.5">
                        <select value={d.group} onChange={(e) => setDraftAnimal({ ...d, group: e.target.value })} className="flex-1 rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm">{state.groups.map((g) => <option key={g}>{g}</option>)}</select>
                        <button type="button" onClick={() => setNewGroupOpen((v) => !v)} className="rounded-lg border border-[#cbd5d0] px-2.5 text-xs font-semibold">+ Grup</button>
                      </div>
                      {newGroupOpen && (
                        <div className="flex gap-1.5 mt-1.5">
                          <input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Grup adı" className="flex-1 rounded-lg border border-[#cbd5d0] px-2 py-1 text-xs" />
                          <button type="button" onClick={async () => { const g = newGroupName.trim(); if (!g) return; if (dataSource === "supabase") { const res = await dbAddGroup(state.activeBusinessId, g); if (!res.ok) return notify(res.error ?? "Grup eklenemedi"); } updateState((p) => ({ ...p, groups: p.groups.includes(g) ? p.groups : [...p.groups, g] })); setDraftAnimal({ ...d, group: g }); setNewGroupOpen(false); setNewGroupName(""); }} className="rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white">Ekle</button>
                        </div>
                      )}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={d.isJointOwned} onChange={(e) => setDraftAnimal({ ...d, isJointOwned: e.target.checked, shareCount: e.target.checked ? Math.max(2, d.shareCount) : 1 })} className="accent-emerald-700" />
                    <span>Hisseli satış</span>
                  </label>
                  {d.isJointOwned && (
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Toplam Hisse Sayısı (1–20)</label><input type="number" min={1} max={20} value={d.shareCount} onChange={(e) => setDraftAnimal({ ...d, shareCount: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                      <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ortak Sayısı (opsiyonel)</label><input type="number" min={0} value={d.partnerCount} onChange={(e) => setDraftAnimal({ ...d, partnerCount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
                  <h3 className="font-bold text-sm">Alış</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tutar (₺)</label><input type="number" min={0} value={d.purchasePrice || ""} placeholder="0" onChange={(e) => setDraftAnimal({ ...d, purchasePrice: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Açıklama</label><input value={d.purchaseNote} onChange={(e) => setDraftAnimal({ ...d, purchaseNote: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                  </div>
                  {d.purchasePrice > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Alış tarihi</label><input type="date" value={d.purchaseDate} onChange={(e) => setDraftAnimal({ ...d, purchaseDate: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                      <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tedarikçi (isteğe bağlı)</label><select value={d.supplierId} onChange={(e) => setDraftAnimal({ ...d, supplierId: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="">Seçilmedi</option>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                      <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ödeme durumu</label><select value={d.payStatus} onChange={(e) => setDraftAnimal({ ...d, payStatus: e.target.value as "paid" | "partial" | "credit" })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="paid">Peşin</option><option value="credit">Vadeli</option><option value="partial">Kısmi</option></select></div>
                      {d.payStatus === "partial" && <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ödenen tutar (₺)</label><input type="number" min={0} value={d.partialPaid || ""} onChange={(e) => setDraftAnimal({ ...d, partialPaid: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>}
                      {(d.payStatus === "credit" || d.payStatus === "partial") && (
                        <>
                          <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Vade tarihi</label><input type="date" value={d.dueDate} onChange={(e) => setDraftAnimal({ ...d, dueDate: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                          <div className="sm:col-span-2 text-xs text-[#5d6c65]">Kalan <strong>{money0(Math.max(0, d.purchasePrice - (d.payStatus === "partial" ? d.partialPaid : 0)))}</strong> borç olarak yazılır.</div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
                  <h3 className="font-bold text-sm">Masraflar</h3>
                  {COST_KEYS.map((k) => (
                    <div key={k} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-[#5d6c65]">{COST_LABELS[k]}</label>
                        <button type="button" onClick={() => setDraftAnimal({ ...d, [k]: [...d[k], { amount: 0, description: "", createdAt: Date.now() }] })} className="rounded-md border border-[#cbd5d0] px-2 py-0.5 text-xs font-semibold">+ Ekle</button>
                      </div>
                      {d[k].map((row, idx) => (
                        <div key={idx} className="flex gap-2">
                          <input type="number" min={0} placeholder="₺ Tutar" value={row.amount || ""} onChange={(e) => { const next = [...d[k]]; next[idx] = { ...row, amount: Number(e.target.value) || 0 }; setDraftAnimal({ ...d, [k]: next }); }} className="w-28 rounded-lg border border-[#cbd5d0] px-2 py-1 text-sm" />
                          <input placeholder="Açıklama" value={row.description} onChange={(e) => { const next = [...d[k]]; next[idx] = { ...row, description: e.target.value }; setDraftAnimal({ ...d, [k]: next }); }} className="flex-1 rounded-lg border border-[#cbd5d0] px-2 py-1 text-sm" />
                          <button type="button" onClick={() => setDraftAnimal({ ...d, [k]: d[k].filter((_, i) => i !== idx) })} className="rounded-md bg-red-50 text-red-700 px-2 text-xs font-semibold">Sil</button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
                  <h3 className="font-bold text-sm">Satış</h3>
                  <input type="number" min={0} value={d.salePrice || ""} placeholder="Satış Fiyatı (₺)" onChange={(e) => setDraftAnimal({ ...d, salePrice: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={d.isSold} onChange={(e) => setDraftAnimal({ ...d, isSold: e.target.checked })} className="accent-emerald-700" /> Satıldı</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={d.isClosed} onChange={(e) => setDraftAnimal({ ...d, isClosed: e.target.checked })} className="accent-emerald-700" /> Satışa Kapandı</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={d.isOffsetFlag} onChange={(e) => setDraftAnimal({ ...d, isOffsetFlag: e.target.checked })} className="accent-emerald-700" /> Mahsuplu Ödeme Var</label>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm sticky top-20 space-y-2">
                <h3 className="font-bold text-sm mb-2">Özet</h3>
                <div className="flex justify-between text-sm border-b border-dashed border-[#dfe5e2] py-1"><span>Toplam Maliyet</span><strong className="tabular-nums">{money0(tCost)}</strong></div>
                <div className="flex justify-between text-sm border-b border-dashed border-[#dfe5e2] py-1"><span>Satış Fiyatı</span><strong className="tabular-nums">{money0(d.salePrice)}</strong></div>
                {d.isJointOwned && <div className="flex justify-between text-sm border-b border-dashed border-[#dfe5e2] py-1"><span>Hisse Fiyatı</span><strong className="tabular-nums">{money0(sp)}</strong></div>}
                <div className="flex justify-between text-base font-extrabold pt-2"><span>Tahmini Kâr</span><span className={`tabular-nums ${profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>{money0(profit)}</span></div>
                <button onClick={saveAnimal} className="w-full mt-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2 text-sm">{d.id ? "Güncelle" : "Kaydet"}</button>
              </div>
            </div>
          )}

          {addMode === "toplu" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">Aynı alıştan gelen hayvanları tek seferde kaydedin. Alış tutarı <strong>Gider → Alışlar</strong> tablosuna tek kayıt olarak eklenir.</div>
                <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Hayvan sayısı</label><input type="number" min={1} max={200} value={bulk.count} onChange={(e) => { setBulk({ ...bulk, count: Math.max(1, Number(e.target.value) || 1) }); setBulkShowAll(false); }} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tür</label><select value={String(bulk.isSmallBreed)} onChange={(e) => { const sm = e.target.value === "true"; setBulk({ ...bulk, isSmallBreed: sm, breed: sm ? "Akkaraman" : "Simental" }); }} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="false">Büyükbaş</option><option value="true">Küçükbaş</option></select></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Cinsiyet</label><select value={bulk.sex} onChange={(e) => setBulk({ ...bulk, sex: e.target.value as AnimalSex })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="erkek">Erkek</option><option value="disi">Dişi</option><option value="karisik">Karışık</option></select></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Satış şekli</label><select value={bulk.saleMode} onChange={(e) => setBulk({ ...bulk, saleMode: e.target.value as "joint" | "single" })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="joint">Hisseli (7)</option><option value="single">Bütün</option></select></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Fiyat girişi</label><select value={bulk.priceMode} onChange={(e) => setBulk({ ...bulk, priceMode: e.target.value as "per_head" | "total" | "per_kg" })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="per_head">Hayvan başı</option><option value="total">Toplam</option><option value="per_kg">Kilo başı</option></select></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tutar (₺)</label><input type="number" min={0} value={bulk.priceVal} onChange={(e) => setBulk({ ...bulk, priceVal: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ortalama ağırlık (kg)</label><input type="number" min={0} value={bulk.avgWeight || ""} onChange={(e) => setBulk({ ...bulk, avgWeight: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Planlanan satış (hayvan başı ₺)</label><input type="number" min={0} value={bulk.salePrice} onChange={(e) => setBulk({ ...bulk, salePrice: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Küpe modu</label><select value={bulk.tagMode} onChange={(e) => setBulk({ ...bulk, tagMode: e.target.value as "seq" | "none" })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="seq">Sıralı numara</option><option value="none">Küpesiz kaydet</option></select></div>
                  {bulk.tagMode === "seq" ? (
                    <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">İlk küpe numarası</label><input value={bulk.firstTag} onChange={(e) => setBulk({ ...bulk, firstTag: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /><div className="text-[11px] text-[#5d6c65] mt-0.5">{tagOk ? `Son numara: ${lastTag}` : "İlk küpe numarası rakamla bitmeli."}</div></div>
                  ) : (
                    <div className="text-xs text-[#5d6c65] pt-6">Geçici numara verilir (HC-0001, HC-0002 gibi).</div>
                  )}
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tedarikçi</label><select value={bulk.supplierId} onChange={(e) => setBulk({ ...bulk, supplierId: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="">Seçilmedi</option>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                  <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ödeme durumu</label><select value={bulk.payStatus} onChange={(e) => setBulk({ ...bulk, payStatus: e.target.value as "paid" | "partial" | "credit" })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="paid">Peşin</option><option value="credit">Vadeli</option><option value="partial">Kısmi</option></select></div>
                  {bulk.payStatus === "partial" && <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ödenen tutar (₺)</label><input type="number" min={0} value={bulk.partialPaid || ""} onChange={(e) => setBulk({ ...bulk, partialPaid: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>}
                  {(bulk.payStatus === "credit" || bulk.payStatus === "partial") && <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Vade tarihi</label><input type="date" value={bulk.dueDate} onChange={(e) => setBulk({ ...bulk, dueDate: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>}
                </div>

                {bulkErrors.length > 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                    {bulkErrors.map((er, i) => <div key={i}>• {er}</div>)}
                  </div>
                ) : (
                  <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
                    <h3 className="font-bold text-sm mb-2">Önizleme</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead><tr className="bg-[#f8faf9] text-[#5d6c65]"><th className="text-left p-2">#</th><th className="text-left p-2">Küpe no</th><th className="text-left p-2">Tür, ırk</th><th className="text-left p-2">Cinsiyet</th><th className="text-right p-2">Alış</th></tr></thead>
                        <tbody>
                          {Array.from({ length: bulkShowAll ? bulk.count : Math.min(bulk.count, 6) }, (_, i) => (
                            <tr key={i} className="border-t border-[#edf1ef]">
                              <td className="p-2">{i + 1}</td>
                              <td className="p-2 font-bold">{incrementTag(baseTag, i)}</td>
                              <td className="p-2">{bulk.isSmallBreed ? "Küçükbaş" : "Büyükbaş"} · {bulk.breed}</td>
                              <td className="p-2">{bulk.sex === "karisik" ? "Karışık" : bulk.sex === "disi" ? "Dişi" : "Erkek"}</td>
                              <td className="p-2 text-right tabular-nums">{money0(bulkPerHead)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {bulk.count > 6 && (
                      <button type="button" onClick={() => setBulkShowAll((v) => !v)} className="mt-2 rounded-lg border border-[#cbd5d0] px-3 py-1 text-xs font-semibold">
                        {bulkShowAll ? "İlk 6 satırı göster" : `+ ${bulk.count - 6} hayvan daha · tümünü göster`}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm sticky top-20 space-y-2">
                <h3 className="font-bold text-sm">Özet</h3>
                <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Hayvan</span><strong>{bulk.count} {bulk.isSmallBreed ? "küçükbaş" : "büyükbaş"}</strong></div>
                <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Satış şekli</span><strong>{bulk.saleMode === "joint" ? "Hisseli (7)" : "Bütün"}</strong></div>
                <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Hayvan başı</span><strong className="tabular-nums">{money0(bulkPerHead)}</strong></div>
                <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Küpe</span><strong>{tagOk ? (bulk.count === 1 ? baseTag : `${baseTag} ile ${lastTag}`) : "—"}</strong></div>
                <div className="flex justify-between text-base font-extrabold pt-2"><span>Toplam alış</span><span className="tabular-nums">{money0(bulkPerHead * bulk.count)}</span></div>
                <button disabled={bulkErrors.length > 0} onClick={commitBulk} className="w-full mt-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold py-2 text-sm">{bulk.count} hayvanı kaydet</button>
              </div>
            </div>
          )}

          {addMode === "excel" && (
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap gap-3 items-center">
                <button onClick={downloadAnimalTemplateXLSX} className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold hover:bg-[#f8faf9]">
                  <FileSpreadsheet className="w-3.5 h-3.5" /> .xlsx Şablonu İndir
                </button>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const parsed = await parseAnimalExcelFile(file);
                    setExcelRows(parsed);
                    notify(`${parsed.length} satır okundu`);
                  }}
                  className="text-xs"
                />
              </div>
              {excelRows.length > 0 ? (
                <div className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead><tr className="bg-[#f8faf9]"><th className="text-left p-2">Küpe</th><th className="text-left p-2">Tür</th><th className="text-left p-2">Irk</th><th className="text-right p-2">Alış</th><th className="text-right p-2">Satış</th><th className="text-right p-2">Hisse</th></tr></thead>
                      <tbody>
                        {excelRows.map((r, i) => (
                          <tr key={i} className="border-t border-[#edf1ef]"><td className="p-2 font-bold">{r.animalNumber}</td><td className="p-2">{r.isSmallBreed ? "Küçükbaş" : "Büyükbaş"}</td><td className="p-2">{r.breed}</td><td className="p-2 text-right tabular-nums">{money0(r.purchasePrice)}</td><td className="p-2 text-right tabular-nums">{money0(r.salePrice)}</td><td className="p-2 text-right">{r.shareCount}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex gap-2">
                      <select value={excelSupplier} onChange={(e) => setExcelSupplier(e.target.value)} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-xs"><option value="">Tedarikçi seçilmedi</option>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                      <select value={excelPayStatus} onChange={(e) => setExcelPayStatus(e.target.value as "paid" | "credit")} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-xs"><option value="paid">Peşin</option><option value="credit">Vadeli</option></select>
                    </div>
                    <button
                      onClick={async () => {
                        const pId = uid("p");
                        const pDate = new Date().toISOString().slice(0, 10);
                        const total = excelRows.reduce((s, r) => s + r.purchasePrice, 0);
                        const paidAmount = excelPayStatus === "paid" ? total : 0;
                        const newAnimals: Animal[] = excelRows.map((r) => ({
                          id: uid("a"),
                          purchaseId: pId,
                          animalNumber: r.animalNumber,
                          isSmallBreed: r.isSmallBreed,
                          sex: r.sex,
                          breed: r.breed,
                          group: r.group,
                          weight: r.weight,
                          purchasePrice: r.purchasePrice,
                          purchaseNote: "Excel yükleme",
                          salePrice: r.salePrice,
                          isJointOwned: r.isJointOwned,
                          shareCount: r.shareCount,
                          partnerCount: 0,
                          isSold: false,
                          isClosed: false,
                          isOffsetFlag: false,
                          ekipBasiCustomerId: null,
                          processingStatus: "bekliyor",
                          queueIndex: null,
                          vetCost: [],
                          foodCost: [],
                          strawCost: [],
                          otherCost: [],
                          createdAt: Date.now(),
                        }));
                        if (dataSource === "supabase") {
                          const res = await dbBulkCreateAnimals(state.activeBusinessId, newAnimals, {
                            date: pDate,
                            supplierId: excelSupplier,
                            totalAmount: total,
                            paidAmount,
                            payStatus: excelPayStatus,
                            dueDate: "",
                            note: `Excel yükleme (${excelRows.length} hayvan)`,
                          });
                          if (!res.ok) return notify(res.error ?? "Excel yükleme başarısız");
                          await refreshFromSupabase();
                          setExcelRows([]);
                          notify(`${newAnimals.length} hayvan yüklendi ve Gider'e eklendi`);
                          go("hayvanlar");
                          return;
                        }
                        updateState((prev) => ({
                          ...prev,
                          animals: [...prev.animals, ...newAnimals],
                          purchases: [
                            {
                              id: pId,
                              date: pDate,
                              supplierId: excelSupplier,
                              animalNumbers: excelRows.map((r) => r.animalNumber),
                              totalAmount: total,
                              paidAmount,
                              paymentStatus: excelPayStatus,
                              dueDate: "",
                              note: `Excel yükleme (${excelRows.length} hayvan)`,
                              payments: paidAmount > 0 ? [{ amount: paidAmount, method: "cash" as PurchasePaymentMethod, date: pDate, note: "Peşin ödeme" }] : [],
                            },
                            ...prev.purchases,
                          ],
                        }));
                        setExcelRows([]);
                        notify(`${newAnimals.length} hayvan yüklendi ve Gider'e eklendi`);
                        go("hayvanlar");
                      }}
                      className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white"
                    >
                      {excelRows.length} Hayvanı Kaydet
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-[#5d6c65]">Şablonu indirip düzenleyin ve `.xlsx` dosyasını seçin (en fazla 400 satır).</div>
              )}
            </div>
          )}
        </div>
      );
    }

    if (route === "hayvan_detay") {
      const a = getAnimal(param);
      if (!a) return <div className="py-10 text-center text-[#5d6c65]">Hayvan bulunamadı.</div>;
      const hs = animalShareholders(state.customers, a.animalNumber);
      const used = usedShares(state.customers, a.animalNumber);
      const boss = ekipBasi(a, state.customers);
      const taken = takenShareNumbersMap(a, state.customers);
      const linkedP = state.purchases.find((p) => p.animalNumbers.includes(a.animalNumber));

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button onClick={() => go("hayvanlar")} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Geri</button>
              <div>
                <h2 className="font-extrabold text-lg">Küpe: {a.animalNumber}</h2>
                <div className="text-xs text-[#5d6c65]">{a.isSmallBreed ? "Küçükbaş" : "Büyükbaş"} · {a.weight} kg · Eklendi {fmtDate(a.createdAt)}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold"><Printer className="w-3.5 h-3.5" /> PDF / Yazdır</button>
              <button onClick={async () => { const next = !a.isSold; if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { is_sold: next }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, isSold: next } : x)) })); }} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">{a.isSold ? "Satıldı ✓" : "Satıldı İşaretle"}</button>
              <button onClick={async () => { const inQ = a.queueIndex != null; const nextIdx = inQ ? null : queueList.length + 1; if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { queue_index: nextIdx }); if (!res.ok) return notify(res.error ?? "Sıra güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, queueIndex: nextIdx } : x)) })); }} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${a.queueIndex != null ? "border border-[#cbd5d0] bg-white" : "bg-emerald-700 text-white"}`}>{a.queueIndex != null ? "Sıradan Çıkar" : "Sıraya Al"}</button>
              <button onClick={() => openEditAnimal(a)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">Düzenle</button>
              <button onClick={() => setCostModalAnimalId(a.id)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">+ Masraf</button>
              <button onClick={async () => { if (!window.confirm(`${a.animalNumber} kaydını silmek istediğinize emin misiniz?`)) return; if (dataSource === "supabase") { const res = await dbDeleteAnimal(state.activeBusinessId, a.id); if (!res.ok) return notify(res.error ?? "Silinemedi"); await refreshFromSupabase(); } else { updateState((p) => ({ ...p, animals: p.animals.filter((x) => x.id !== a.id), customers: p.customers.map((c) => (c.purchasedAnimalNumber === a.animalNumber ? { ...c, purchasedAnimalNumber: null, shareNumbers: [] } : c)), purchases: p.purchases.map((pr) => ({ ...pr, animalNumbers: pr.animalNumbers.filter((n) => n !== a.animalNumber) })) })); } notify(`${a.animalNumber} silindi`); go("hayvanlar"); }} className="rounded-lg bg-red-50 text-red-700 px-3 py-1.5 text-xs font-semibold">Sil</button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Toplam Maliyet</div><div className="text-xl font-extrabold tabular-nums">{money0(animalCost(a))}</div><div className="text-xs text-[#5d6c65]">Alış {money0(a.purchasePrice)} + Masraf {money0(animalExpenses(a))}</div>{linkedP && <button onClick={() => go("alis_detay", linkedP.id)} className="text-xs font-semibold text-emerald-700 mt-1 hover:underline">Bağlı alış →</button>}</div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Satış / 1 Hisse</div><div className="text-xl font-extrabold tabular-nums">{money0(a.salePrice)}</div><div className="text-xs text-[#5d6c65]">1 Hisse: {money0(sharePrice(a))} ({used}/{a.shareCount})</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Tahmini Kâr</div><div className={`text-xl font-extrabold tabular-nums ${animalProfit(a) >= 0 ? "text-emerald-700" : "text-red-700"}`}>{money0(animalProfit(a))}</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Ekip Başı</div><div className="text-base font-bold mt-1">{boss ? fullName(boss) : "Seçilmedi"}</div>{a.isJointOwned && hs.length > 0 && <button onClick={() => setEkipModalAnimalId(a.id)} className="mt-1 text-xs font-semibold text-emerald-700 hover:underline">Ekip Başı Seç</button>}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
              <div className="flex justify-between mb-2"><h3 className="font-bold text-sm">Hisse Durumu</h3><span className="text-xs text-[#5d6c65]">{used} / {a.shareCount} hisse satıldı</span></div>
              <ShareBoxes total={a.shareCount} takenMap={taken} selected={[]} />
              <div className="mt-4">
                <h4 className="font-bold text-sm mb-2">Kesim Durumu</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.entries(PROC_LABELS) as [ProcessingStatus, string][]).map(([k, l]) => (
                    <button key={k} onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { processing_status: k }); if (!res.ok) return notify(res.error ?? "Durum güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, processingStatus: k } : x)) })); }} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${a.processingStatus === k ? "bg-emerald-700 text-white" : "border border-[#cbd5d0]"}`}>{l}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
              <h3 className="font-bold text-sm mb-2">Masraf Detayı</h3>
              {COST_KEYS.map((k) => (
                <div key={k} className="py-2 border-b last:border-b-0 border-[#edf1ef]">
                  <div className="flex justify-between text-sm font-semibold"><span>{COST_LABELS[k]}</span><span className="tabular-nums">{money0(sumArr(a[k]))}</span></div>
                  {a[k].length === 0 ? <div className="text-xs text-[#5d6c65]">Kayıt yok</div> : a[k].map((x, i) => <div key={i} className="text-xs text-[#5d6c65]">{x.description || "—"} · {money0(x.amount)}</div>)}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-sm">Müşteriler ({hs.length})</h3>
              <button onClick={() => { go("musteri_yeni"); setDraftCust({ id: null, firstName: "", lastName: "", phoneNumber: "", purchasedAnimalNumber: a.animalNumber, purchasedShareCount: 1, shareNumbers: [], paymentsAndMethods: { cash: [], transfer: [], visa: [], offset: [] } }); }} className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white">+ Müşteri Ekle</button>
            </div>
            {hs.length === 0 ? <div className="py-6 text-center text-sm text-[#5d6c65]">Bağlı müşteri yok.</div> : hs.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b last:border-b-0 border-[#edf1ef]">
                <div>
                  <button onClick={() => go("musteri_detay", c.id)} className="font-semibold text-sm hover:text-emerald-700">{fullName(c)}</button>
                  <div className="text-xs text-[#5d6c65]">{c.purchasedShareCount}/{a.shareCount} hisse · {c.phoneNumber || "-"} · {money0(totalPaid(c))} / {money0(totalDue(c, a))}</div>
                </div>
                <div className="flex items-center gap-2">
                  <PayBadge status={payStatus(c, a)} />
                  {a.isJointOwned && (boss?.id === c.id ? <button disabled className="rounded-md border border-[#dfe5e2] px-2 py-1 text-xs font-semibold text-slate-400">Ekip Başı</button> : <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { ekip_basi_customer_id: c.id }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, ekipBasiCustomerId: c.id } : x)) })); }} className="rounded-md border border-[#cbd5d0] px-2 py-1 text-xs font-semibold">Ekip Başı Yap</button>)}
                  <button onClick={() => setPayModalCustId(c.id)} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Ödeme Al</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (route === "musteriler") {
      const rows = state.customers
        .map((c) => {
          const a = getAnimalByNum(c.purchasedAnimalNumber);
          return { c, a, st: payStatus(c, a), due: totalDue(c, a), paid: totalPaid(c), qIdx: a?.queueIndex ?? 99999 };
        })
        .filter((r) => {
          const q = cSearch.toLowerCase();
          if (q && !fullName(r.c).toLowerCase().includes(q) && !(r.c.purchasedAnimalNumber ?? "").toLowerCase().includes(q)) return false;
          if (cStatuses.length && !cStatuses.includes(r.st)) return false;
          if (cMethods.length && !cMethods.some((m) => paidByMethod(r.c, m as PaymentMethod) > 0)) return false;
          if (cTypes.length && (!r.a || !cTypes.includes(r.a.isJointOwned ? "joint" : "single"))) return false;
          return true;
        })
        .sort((x, y) => {
          if (cSort === "name_desc") return fullName(y.c).localeCompare(fullName(x.c), "tr");
          if (cSort === "new_desc") return y.c.createdAt - x.c.createdAt;
          if (cSort === "new_asc") return x.c.createdAt - y.c.createdAt;
          if (cSort === "q_asc") return x.qIdx - y.qIdx;
          if (cSort === "q_desc") return y.qIdx - x.qIdx;
          return fullName(x.c).localeCompare(fullName(y.c), "tr");
        });

      return (
        <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="font-bold">Müşteriler ({rows.length})</h3><p className="text-xs text-[#5d6c65]">Toplam {state.customers.length} kayıtlı müşteri</p></div>
            <div className="flex gap-2">
              <button onClick={() => downloadCustomersXLSX(state.customers, state.animals)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold"><FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)</button>
              <button onClick={() => go("musteri_yeni")} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">+ Yeni Müşteri</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <input value={cSearch} onChange={(e) => setCSearch(e.target.value)} placeholder="İsim veya küpe no..." className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-[13px]" />
            <MultiFilter label="Durum" options={[["paid", "Ödendi"], ["partial", "Kısmi"], ["unpaid", "Ödenmedi"], ["lead", "Lead"]]} selected={cStatuses} onChange={setCStatuses} />
            <MultiFilter label="Ödeme Şekli" options={METHODS.map((m) => [m, METHOD_LABELS[m]])} selected={cMethods} onChange={setCMethods} />
            <MultiFilter label="Hayvan Tipi" options={[["joint", "Hisseli"], ["single", "Müstakil"]]} selected={cTypes} onChange={setCTypes} />
            <select value={cSort} onChange={(e) => setCSort(e.target.value)} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-[13px]">
              <option value="name_asc">İsim (A→Z)</option>
              <option value="name_desc">İsim (Z→A)</option>
              <option value="new_desc">Eklenme (Yeni → Eski)</option>
              <option value="new_asc">Eklenme (Eski → Yeni)</option>
              <option value="q_asc">Kesim sırası (1 → N)</option>
              <option value="q_desc">Kesim sırası (N → 1)</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead><tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]"><th className="text-left px-3 py-2">Müşteri</th><th className="text-left px-3 py-2">Telefon</th><th className="text-left px-3 py-2">Hayvan</th><th className="text-right px-3 py-2">Tutar</th><th className="text-right px-3 py-2">Ödeme</th><th className="text-left px-3 py-2">Durum</th><th className="text-right px-3 py-2"></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.c.id} onClick={() => go("musteri_detay", r.c.id)} className="border-b last:border-b-0 border-[#edf1ef] hover:bg-[#f6faf8] cursor-pointer">
                    <td className="px-3 py-2.5 font-semibold">{fullName(r.c)}</td>
                    <td className="px-3 py-2.5 text-[#5d6c65]">{r.c.phoneNumber || "-"}</td>
                    <td className="px-3 py-2.5">{r.a ? `${r.a.animalNumber} · ${r.a.isJointOwned ? `${r.c.purchasedShareCount}/${r.a.shareCount}` : "Müstakil"}` : "Lead"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money0(r.due)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 font-semibold">{money0(r.paid)} / {money0(r.due)}</td>
                    <td className="px-3 py-2.5"><PayBadge status={r.st} /></td>
                    <td className="px-3 py-2.5 text-right space-x-1.5" onClick={(e) => e.stopPropagation()}>
                      {r.a?.isJointOwned && <button onClick={() => setEkipModalAnimalId(r.a!.id)} className="rounded-md border border-[#cbd5d0] px-2 py-1 text-xs font-semibold">Ekip Başı Seç</button>}
                      <button onClick={() => setPayModalCustId(r.c.id)} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Ödeme Al</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (route === "musteri_yeni" && draftCust) {
      const a = getAnimalByNum(draftCust.purchasedAnimalNumber || null);
      const taken = takenShareNumbersMap(a, state.customers, draftCust.id);
      const due = totalDue(draftCust, a);
      const paid = totalPaid(draftCust);
      const rem = Math.max(0, due - paid);
      const toggleShare = (n: number) => {
        const cur = draftCust.shareNumbers;
        const next = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort((x, y) => x - y);
        setDraftCust({ ...draftCust, shareNumbers: next, purchasedShareCount: Math.max(1, next.length) });
      };

      return (
        <div className="space-y-3">
          <button onClick={() => go("musteriler")} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Müşterilere dön</button>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ad *</label><input value={draftCust.firstName} onChange={(e) => setDraftCust({ ...draftCust, firstName: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Soyad *</label><input value={draftCust.lastName} onChange={(e) => setDraftCust({ ...draftCust, lastName: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div className="sm:col-span-2"><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Telefon</label><input value={draftCust.phoneNumber} onChange={(e) => setDraftCust({ ...draftCust, phoneNumber: e.target.value })} placeholder="05XX XXX XX XX" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
              </div>
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 space-y-3">
                <h3 className="font-bold text-sm">Hayvan &amp; Hisse</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select value={draftCust.purchasedAnimalNumber} onChange={(e) => {
                    const num = e.target.value;
                    const target = getAnimalByNum(num || null);
                    const tMap = takenShareNumbersMap(target, state.customers, draftCust.id);
                    const auto: number[] = [];
                    if (target) for (let i = 1; i <= target.shareCount && auto.length < draftCust.purchasedShareCount; i++) if (!tMap[i]) auto.push(i);
                    setDraftCust({ ...draftCust, purchasedAnimalNumber: num, shareNumbers: auto });
                  }} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm">
                    <option value="">— Seçilmedi (lead) —</option>
                    {state.animals.map((an) => <option key={an.id} value={an.animalNumber}>{an.animalNumber} · {money0(sharePrice(an))}/hisse {an.isSold ? "" : "(Açık)"}</option>)}
                  </select>
                  {a && <input type="number" min={1} max={a.shareCount} value={draftCust.purchasedShareCount} onChange={(e) => {
                    const cnt = Math.max(1, Number(e.target.value) || 1);
                    const auto: number[] = [];
                    for (let i = 1; i <= a.shareCount && auto.length < cnt; i++) if (!taken[i]) auto.push(i);
                    setDraftCust({ ...draftCust, purchasedShareCount: cnt, shareNumbers: auto });
                  }} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />}
                </div>
                {a && (
                  <div>
                    <div className="text-xs text-[#5d6c65]">Kalan: <strong>{Math.max(0, a.shareCount - Object.keys(taken).length)}</strong> / Toplam: <strong>{a.shareCount}</strong> · Hisse fiyatı: <strong>{money0(sharePrice(a))}</strong> · Seçili: <strong>{draftCust.shareNumbers.join(", ") || "—"}</strong></div>
                    <ShareBoxes total={a.shareCount} takenMap={taken} selected={draftCust.shareNumbers} interactive onToggle={toggleShare} />
                  </div>
                )}
              </div>
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 space-y-3">
                <h3 className="font-bold text-sm">Ödemeler</h3>
                {METHODS.map((m) => (
                  <div key={m} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#5d6c65]">{METHOD_LABELS[m]}</label>
                      <button type="button" onClick={() => setDraftCust({ ...draftCust, paymentsAndMethods: { ...draftCust.paymentsAndMethods, [m]: [...draftCust.paymentsAndMethods[m], { amount: 0, description: "", createdAt: Date.now() }] } })} className="rounded-md border border-[#cbd5d0] px-2 py-0.5 text-xs font-semibold">+ Ekle</button>
                    </div>
                    {draftCust.paymentsAndMethods[m].map((row, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input type="number" min={0} placeholder="₺ Tutar" value={row.amount || ""} onChange={(e) => { const next = [...draftCust.paymentsAndMethods[m]]; next[idx] = { ...row, amount: Number(e.target.value) || 0 }; setDraftCust({ ...draftCust, paymentsAndMethods: { ...draftCust.paymentsAndMethods, [m]: next } }); }} className="w-28 rounded-lg border border-[#cbd5d0] px-2 py-1 text-sm" />
                        <input placeholder="Açıklama" value={row.description} onChange={(e) => { const next = [...draftCust.paymentsAndMethods[m]]; next[idx] = { ...row, description: e.target.value }; setDraftCust({ ...draftCust, paymentsAndMethods: { ...draftCust.paymentsAndMethods, [m]: next } }); }} className="flex-1 rounded-lg border border-[#cbd5d0] px-2 py-1 text-sm" />
                        <button type="button" onClick={() => setDraftCust({ ...draftCust, paymentsAndMethods: { ...draftCust.paymentsAndMethods, [m]: draftCust.paymentsAndMethods[m].filter((_, i) => i !== idx) } })} className="rounded-md bg-red-50 text-red-700 px-2 text-xs font-semibold">Sil</button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm sticky top-20 space-y-2">
              <h3 className="font-bold text-sm">Önizleme</h3>
              <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Müşteri</span><strong>{fullName(draftCust)}</strong></div>
              <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Telefon</span><strong>{draftCust.phoneNumber || "-"}</strong></div>
              <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Hisse Fiyatı</span><strong className="tabular-nums">{money0(a ? sharePrice(a) : 0)}</strong></div>
              <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Toplam Borç</span><strong className="tabular-nums">{money0(due)}</strong></div>
              <div className="flex justify-between text-xs py-1 border-b border-dashed border-[#dfe5e2]"><span>Ödendi</span><strong className="tabular-nums text-emerald-700">{money0(paid)}</strong></div>
              <div className="flex justify-between text-base font-extrabold pt-2"><span>Kalan</span><span className={`tabular-nums ${rem > 0 ? "text-red-700" : "text-emerald-700"}`}>{money0(rem)}</span></div>
              <button onClick={saveCustomer} className="w-full mt-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2 text-sm">{draftCust.id ? "Güncelle" : "Kaydet"}</button>
            </div>
          </div>
        </div>
      );
    }

    if (route === "musteri_detay" || route === "odeme_detay") {
      const c = getCustomer(param);
      if (!c) return <div className="py-10 text-center text-[#5d6c65]">Müşteri bulunamadı.</div>;
      const a = getAnimalByNum(c.purchasedAnimalNumber);
      const due = totalDue(c, a);
      const paid = totalPaid(c);
      const rem = remaining(c, a);
      const st = payStatus(c, a);
      const boss = a ? ekipBasi(a, state.customers) : null;
      const isBoss = Boolean(boss && boss.id === c.id);
      const sNums = a ? getCustomerShareNumbers(c, a, state.customers) : [];
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button onClick={() => go(route === "odeme_detay" ? "odemeler" : "musteriler")} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Geri</button>
              <div>
                <div className="flex items-center gap-2"><h2 className="font-extrabold text-lg">{fullName(c)}{route === "odeme_detay" ? " — Ödeme Detayı" : ""}</h2>{isBoss && <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[11px] font-bold">Ekip Başı</span>}</div>
                <div className="text-xs text-[#5d6c65]">{c.phoneNumber || "-"} · Eklendi: {fmtDate(c.createdAt)}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => openEditCustomer(c)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">Düzenle</button>
              <button onClick={() => setPayModalCustId(c.id)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Ödeme Al</button>
              <button onClick={async () => { if (!window.confirm(`${fullName(c)} müşterisini silmek istediğinize emin misiniz?`)) return; if (dataSource === "supabase") { const res = await dbDeleteCustomer(state.activeBusinessId, c.id); if (!res.ok) return notify(res.error ?? "Silinemedi"); await refreshFromSupabase(); } else { updateState((p) => ({ ...p, customers: p.customers.filter((x) => x.id !== c.id), animals: p.animals.map((an) => (an.ekipBasiCustomerId === c.id ? { ...an, ekipBasiCustomerId: null } : an)) })); } notify(`${fullName(c)} silindi`); go(route === "odeme_detay" ? "odemeler" : "musteriler"); }} className="rounded-lg bg-red-50 text-red-700 px-3 py-1.5 text-xs font-semibold">Sil</button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Ödeme Özeti</h3><div className="flex items-center gap-2"><PayBadge status={st} />{route === "musteri_detay" && <button onClick={() => go("odeme_detay", c.id)} className="text-xs font-semibold text-emerald-700 hover:underline">Detay →</button>}</div></div>
              <div className="flex justify-between text-sm"><span>Hisse Fiyatı (Toplam)</span><strong className="tabular-nums">{money0(due)}</strong></div>
              <div className="flex justify-between text-sm"><span>Ödenen</span><strong className="tabular-nums text-emerald-700">{money0(paid)}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Kalan</span><span className={`tabular-nums ${rem > 0 ? "text-red-700" : "text-emerald-700"}`}>{money0(rem)}</span></div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-emerald-600" style={{ width: `${due > 0 ? Math.min(100, Math.round((paid / due) * 100)) : 0}%` }} /></div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <div className="flex justify-between items-center"><h3 className="font-bold text-sm">Bağlı Hayvan</h3>{a && <button onClick={() => go("hayvan_detay", a.id)} className="text-xs font-semibold text-emerald-700 hover:underline">Hayvanı görüntüle →</button>}</div>
              {a ? (
                <>
                  <div className="flex justify-between text-sm"><span>Küpe No</span><strong>{a.animalNumber}</strong></div>
                  <div className="flex justify-between text-sm"><span>Hisse</span><strong>{a.isJointOwned ? `${c.purchasedShareCount}/${a.shareCount} (#${sNums.join(", #")})` : "Müstakil"}</strong></div>
                  <div className="flex justify-between text-sm"><span>Satış Fiyatı</span><strong className="tabular-nums">{money0(a.salePrice)}</strong></div>
                  {a.isJointOwned && <button onClick={() => setEkipModalAnimalId(a.id)} className="mt-1 rounded-md border border-[#cbd5d0] px-2.5 py-1 text-xs font-semibold">Ekip Başı: {boss ? fullName(boss) : "Seç"}</button>}
                </>
              ) : <div className="text-sm text-[#5d6c65]">Henüz hayvan atanmamış (Lead).</div>}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {METHODS.map((m) => (
              <div key={m} className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
                <div className="flex justify-between font-bold text-sm mb-2"><span>{METHOD_LABELS[m]}</span><span className="tabular-nums">{money0(sumArr(c.paymentsAndMethods[m]))}</span></div>
                {c.paymentsAndMethods[m].length === 0 ? <div className="text-xs text-[#5d6c65]">Kayıt yok</div> : c.paymentsAndMethods[m].map((p, i) => <div key={i} className="text-xs text-[#5d6c65] py-1 border-b last:border-b-0 border-dashed">{p.description || "—"} · {fmtDate(p.createdAt)} · <strong>{money0(p.amount)}</strong></div>)}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (route === "odemeler") {
      let ciro = 0;
      let collected = 0;
      let offsetTot = 0;
      let offsetCnt = 0;
      let waitTot = 0;
      let waitCnt = 0;
      const rows = state.customers
        .map((c) => {
          const a = getAnimalByNum(c.purchasedAnimalNumber);
          const due = totalDue(c, a);
          const paid = totalPaid(c);
          const rem = remaining(c, a);
          const st = payStatus(c, a);
          ciro += due;
          collected += paid; // Verified: overpayment included in TAHSİL EDİLDİ
          offsetTot += paidByMethod(c, "offset");
          offsetCnt += c.paymentsAndMethods.offset.length;
          if (rem > 0) { waitTot += rem; waitCnt++; }
          return { c, a, due, paid, rem, st, last: lastPaymentAt(c) };
        })
        .filter((r) => {
          const q = oSearch.toLowerCase();
          if (q && !fullName(r.c).toLowerCase().includes(q) && !(r.c.purchasedAnimalNumber ?? "").toLowerCase().includes(q)) return false;
          if (oStatuses.length && !oStatuses.includes(r.st)) return false;
          if (oMethods.length && !oMethods.some((m) => paidByMethod(r.c, m as PaymentMethod) > 0)) return false;
          if (oTypes.length && (!r.a || !oTypes.includes(r.a.isJointOwned ? "joint" : "single"))) return false;
          return true;
        })
        .sort((x, y) => {
          if (oSort === "last_asc") return (x.last ?? 0) - (y.last ?? 0);
          if (oSort === "rem_desc") return y.rem - x.rem;
          if (oSort === "rem_asc") return x.rem - y.rem;
          if (oSort === "name_asc") return fullName(x.c).localeCompare(fullName(y.c), "tr");
          if (oSort === "name_desc") return fullName(y.c).localeCompare(fullName(x.c), "tr");
          return (y.last ?? 0) - (x.last ?? 0);
        });
      const pct = ciro > 0 ? Math.round((collected / ciro) * 100) : 0;

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Toplam Ciro</div><div className="text-2xl font-extrabold tabular-nums">{money0(ciro)}</div><div className="text-xs text-[#5d6c65]">{state.business.kurbanDate.slice(0, 4)} sezonu</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Tahsil Edildi</div><div className="text-2xl font-extrabold tabular-nums text-emerald-700">{money0(collected)}</div><div className="text-xs text-[#5d6c65]">%{pct} oranında</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Mahsup</div><div className="text-2xl font-extrabold tabular-nums">{money0(offsetTot)}</div><div className="text-xs text-[#5d6c65]">{offsetCnt} kayıt</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Bekleyen</div><div className="text-2xl font-extrabold tabular-nums text-red-700">{money0(waitTot)}</div><div className="text-xs text-[#5d6c65]">{waitCnt} müşteri</div></div>
          </div>

          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input value={oSearch} onChange={(e) => setOSearch(e.target.value)} placeholder="İsim / küpe no..." className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-[13px]" />
              <MultiFilter label="Durum" options={[["paid", "Ödendi"], ["partial", "Kısmi"], ["unpaid", "Ödenmedi"], ["lead", "Lead"]]} selected={oStatuses} onChange={setOStatuses} />
              <MultiFilter label="Ödeme Şekli" options={METHODS.map((m) => [m, METHOD_LABELS[m]])} selected={oMethods} onChange={setOMethods} />
              <MultiFilter label="Hayvan Tipi" options={[["joint", "Hisseli"], ["single", "Müstakil"]]} selected={oTypes} onChange={setOTypes} />
              <select value={oSort} onChange={(e) => setOSort(e.target.value)} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-[13px]">
                <option value="last_desc">Son Ödeme (Yeni→Eski)</option>
                <option value="last_asc">Son Ödeme (Eski→Yeni)</option>
                <option value="rem_desc">Kalan (Çok→Az)</option>
                <option value="rem_asc">Kalan (Az→Çok)</option>
                <option value="name_asc">İsim (A→Z)</option>
                <option value="name_desc">İsim (Z→A)</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead><tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]"><th className="text-left px-3 py-2">Müşteri</th><th className="text-left px-3 py-2">Hayvan / Hisse</th><th className="text-right px-3 py-2">Toplam</th><th className="text-right px-3 py-2">Ödenen</th><th className="text-right px-3 py-2">Kalan</th><th className="text-left px-3 py-2">Durum</th><th className="text-left px-3 py-2">Son Ödeme</th><th></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.c.id} onClick={() => go("odeme_detay", r.c.id)} className="border-b last:border-b-0 border-[#edf1ef] hover:bg-[#f6faf8] cursor-pointer">
                      <td className="px-3 py-2.5 font-semibold">{fullName(r.c)}</td>
                      <td className="px-3 py-2.5">{r.a ? `${r.a.animalNumber} · ${r.a.isJointOwned ? `${r.c.purchasedShareCount}/${r.a.shareCount} hisse` : "Müstakil"}` : "-"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{money0(r.due)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700 font-semibold">{money0(r.paid)}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums font-bold ${r.rem > 0 ? "text-red-700" : ""}`}>{money0(r.rem)}</td>
                      <td className="px-3 py-2.5"><PayBadge status={r.st} /></td>
                      <td className="px-3 py-2.5 text-[#5d6c65]">{fmtDate(r.last)}</td>
                      <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}><button onClick={() => setPayModalCustId(r.c.id)} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Ödeme Al</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (route === "gider") {
      let monthAmt = 0; let monthCnt = 0; let monthAn = 0;
      let yearAmt = 0; let yearCnt = 0; let yearAn = 0;
      let totalDebt = 0; let soonDebt = 0;
      const debtSups = new Set<string>();
      for (const p of state.purchases) {
        if (isThisMonth(p.date)) { monthAmt += p.totalAmount; monthCnt++; monthAn += p.animalNumbers.length; }
        if (isThisYear(p.date)) { yearAmt += p.totalAmount; yearCnt++; yearAn += p.animalNumbers.length; }
        const d = Math.max(0, p.totalAmount - p.paidAmount);
        totalDebt += d;
        if (d > 0 && p.supplierId) debtSups.add(p.supplierId);
        if (purchaseStatus(p) === "soon") soonDebt += d;
      }
      const list = state.purchases.filter((p) => {
        if (gStatus !== "all" && purchaseStatus(p) !== gStatus) return false;
        const q = gSearch.toLowerCase();
        const sn = (getSupplier(p.supplierId)?.name ?? "").toLowerCase();
        return !q || sn.includes(q) || p.animalNumbers.join(",").toLowerCase().includes(q);
      });

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Bu ay alış</div><div className="text-2xl font-extrabold tabular-nums">{money0(monthAmt)}</div><div className="text-xs text-[#5d6c65]">{monthCnt} alış · {monthAn} hayvan</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Bu yıl alış</div><div className="text-2xl font-extrabold tabular-nums">{money0(yearAmt)}</div><div className="text-xs text-[#5d6c65]">{yearCnt} alış · {yearAn} hayvan</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Toplam borç</div><div className="text-2xl font-extrabold tabular-nums text-red-700">{money0(totalDebt)}</div><div className="text-xs text-[#5d6c65]">{debtSups.size} tedarikçiye</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm"><div className="text-[11px] font-bold uppercase text-[#5d6c65]">Vadesi yakın</div><div className="text-2xl font-extrabold tabular-nums">{soonDebt > 0 ? money0(soonDebt) : "Yok"}</div><div className="text-xs text-[#5d6c65]">{soonDebt > 0 ? "7 gün içinde" : "Yaklaşan vade yok"}</div></div>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
              <button onClick={() => setGTab("alislar")} className={`px-3 py-1.5 rounded-md text-xs font-semibold ${gTab === "alislar" ? "bg-white shadow-sm" : "text-[#5d6c65]"}`}>Alışlar ({state.purchases.length})</button>
              <button onClick={() => setGTab("tedarikciler")} className={`px-3 py-1.5 rounded-md text-xs font-semibold ${gTab === "tedarikciler" ? "bg-white shadow-sm" : "text-[#5d6c65]"}`}>Tedarikçiler ({state.suppliers.length})</button>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSupplierModalOpen(true)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">+ Tedarikçi ekle</button>
              <button onClick={() => { setAddMode("toplu"); go("hayvan_yeni"); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">+ Hayvan alışı</button>
            </div>
          </div>
          {gTab === "alislar" ? (
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap gap-2">
                {[["all", "Tümü"], ["debt", "Borçlu"], ["soon", "Vadesi yakın"], ["paid", "Ödendi"]].map(([k, l]) => (
                  <button key={k} onClick={() => setGStatus(k)} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${gStatus === k ? "bg-emerald-700 text-white" : "border border-[#cbd5d0]"}`}>{l}</button>
                ))}
                <input value={gSearch} onChange={(e) => setGSearch(e.target.value)} placeholder="Tedarikçi veya küpe no..." className="rounded-lg border border-[#cbd5d0] px-3 py-1 text-xs" />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-[13px] border-collapse">
                  <thead><tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]"><th className="text-left p-2">Tarih</th><th className="text-left p-2">Tedarikçi</th><th className="text-left p-2">Hayvanlar</th><th className="text-right p-2">Tutar</th><th className="text-right p-2">Ödenen</th><th className="text-left p-2">Durum</th><th></th></tr></thead>
                  <tbody>
                    {list.map((p) => {
                      const d = Math.max(0, p.totalAmount - p.paidAmount);
                      return (
                        <tr key={p.id} onClick={() => go("alis_detay", p.id)} className="border-b last:border-b-0 border-[#edf1ef] hover:bg-[#f6faf8] cursor-pointer">
                          <td className="p-2 whitespace-nowrap">{fmtDate(p.date)}</td>
                          <td className="p-2 font-semibold">{getSupplier(p.supplierId)?.name ?? "Belirtilmedi"}</td>
                          <td className="p-2">{p.animalNumbers.join(", ")}</td>
                          <td className="p-2 text-right tabular-nums whitespace-nowrap">{money0(p.totalAmount)}</td>
                          <td className="p-2 text-right tabular-nums text-emerald-700 font-semibold whitespace-nowrap">{money0(p.paidAmount)}</td>
                          <td className="p-2"><PurchaseBadge status={purchaseStatus(p)} /></td>
                          <td className="p-2 text-right" onClick={(e) => e.stopPropagation()}>{d > 0 && <button onClick={() => setPurchasePayId(p.id)} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap">Ödeme ekle</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm overflow-x-auto">
              <table className="w-full min-w-[420px] text-[13px] border-collapse">
                <thead><tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]"><th className="text-left p-2">Tedarikçi</th><th className="text-left p-2">Telefon</th><th className="text-right p-2">Alış</th><th className="text-right p-2">Borç</th></tr></thead>
                <tbody>
                  {state.suppliers.map((s) => {
                    const ps = state.purchases.filter((p) => p.supplierId === s.id);
                    const debt = ps.reduce((sum, p) => sum + Math.max(0, p.totalAmount - p.paidAmount), 0);
                    return (
                      <tr key={s.id} onClick={() => go("tedarikci_detay", s.id)} className="border-b last:border-b-0 border-[#edf1ef] hover:bg-[#f6faf8] cursor-pointer">
                        <td className="p-2 font-semibold">{s.name}</td>
                        <td className="p-2 text-[#5d6c65] whitespace-nowrap">{s.phone || "-"}</td>
                        <td className="p-2 text-right tabular-nums">{ps.length}</td>
                        <td className={`p-2 text-right tabular-nums font-bold whitespace-nowrap ${debt > 0 ? "text-red-700" : ""}`}>{money0(debt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    if (route === "alis_detay") {
      const p = state.purchases.find((x) => x.id === param);
      if (!p) return <div className="py-10 text-center text-[#5d6c65]">Alış bulunamadı.</div>;
      const sup = getSupplier(p.supplierId);
      const debt = Math.max(0, p.totalAmount - p.paidAmount);
      const ans = p.animalNumbers.map((num) => getAnimalByNum(num)).filter((x): x is Animal => Boolean(x));
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <button onClick={() => { setGTab("alislar"); go("gider"); }} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Geri</button>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setEditPurchaseId(p.id)} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">Düzenle</button>
              {debt > 0 && <button onClick={() => setPurchasePayId(p.id)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">+ Ödeme ekle</button>}
              <button onClick={async () => { if (!window.confirm("Bu alış kaydını silmek istediğinize emin misiniz? Bağlı hayvanlar korunur.")) return; if (dataSource === "supabase") { const res = await dbDeletePurchase(state.activeBusinessId, p.id); if (!res.ok) return notify(res.error ?? "Alış silinemedi"); await refreshFromSupabase(); } else { updateState((prev) => ({ ...prev, purchases: prev.purchases.filter((x) => x.id !== p.id), animals: prev.animals.map((an) => (an.purchaseId === p.id ? { ...an, purchaseId: null } : an)) })); } notify("Alış kaydı silindi"); setGTab("alislar"); go("gider"); }} className="rounded-lg bg-red-50 text-red-700 px-3 py-1.5 text-xs font-semibold">Sil</button>
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 text-xs text-[#5d6c65] flex flex-wrap gap-4">
            <span>Tarih: <strong className="text-[#14201a]">{fmtDate(p.date)}</strong></span>
            {p.dueDate && <span>Vade: <strong className="text-[#14201a]">{fmtDate(p.dueDate)}</strong></span>}
            {p.note && <span>Not: <strong className="text-[#14201a]">{p.note}</strong></span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4"><div className="text-xs text-[#5d6c65]">Toplam</div><div className="text-xl font-extrabold tabular-nums">{money0(p.totalAmount)}</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4"><div className="text-xs text-[#5d6c65]">Ödenen</div><div className="text-xl font-extrabold tabular-nums text-emerald-700">{money0(p.paidAmount)}</div></div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4"><div className="text-xs text-[#5d6c65]">Kalan</div><div className="text-xl font-extrabold tabular-nums text-red-700">{money0(debt)}</div></div>
          </div>
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4">
            <h3 className="font-bold text-sm mb-2">Hayvanlar ({ans.length})</h3>
            {ans.map((a) => (
              <div key={a.id} className="flex justify-between py-2 border-b last:border-b-0 border-[#edf1ef]">
                <button onClick={() => go("hayvan_detay", a.id)} className="font-semibold text-sm hover:text-emerald-700">{a.animalNumber}</button>
                <span className="tabular-nums text-sm">{money0(a.purchasePrice)}</span>
              </div>
            ))}
          </div>
          {sup && (
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 flex justify-between items-center">
              <div><div className="font-bold text-sm">{sup.name}</div><div className="text-xs text-[#5d6c65]">{sup.phone || "-"}</div></div>
              <button onClick={() => go("tedarikci_detay", sup.id)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">Tedarikçiyi aç</button>
            </div>
          )}
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4">
            <h3 className="font-bold text-sm mb-2">Ödeme Geçmişi ({(p.payments ?? []).length})</h3>
            {(p.payments ?? []).length === 0 ? (
              <div className="text-xs text-[#5d6c65]">Ödeme kaydı yok.</div>
            ) : (
              (p.payments ?? []).map((pay, idx) => (
                <div key={pay.id ?? idx} className="flex justify-between items-center py-2 border-b last:border-b-0 border-[#edf1ef] text-sm">
                  <div>
                    <span className="font-semibold">{METHOD_LABELS[pay.method]}</span>
                    <span className="text-xs text-[#5d6c65] ml-2">{fmtDate(pay.date)}{pay.note ? ` · ${pay.note}` : ""}</span>
                  </div>
                  <strong className="tabular-nums text-emerald-700">{money0(pay.amount)}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (route === "tedarikci_detay") {
      const s = getSupplier(param);
      if (!s) return <div className="py-10 text-center text-[#5d6c65]">Tedarikçi bulunamadı.</div>;
      const ps = state.purchases.filter((p) => p.supplierId === s.id);
      return (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <button onClick={() => { setGTab("tedarikciler"); go("gider"); }} className="rounded-lg border border-[#cbd5d0] bg-white px-3 py-1.5 text-xs font-semibold">← Geri</button>
            <button disabled={ps.length > 0} onClick={async () => { if (ps.length > 0) return; if (!window.confirm(`${s.name} tedarikçisini silmek istediğinize emin misiniz?`)) return; if (dataSource === "supabase") { const res = await dbDeleteSupplier(state.activeBusinessId, s.id); if (!res.ok) return notify(res.error ?? "Tedarikçi silinemedi"); await refreshFromSupabase(); } else { updateState((p) => ({ ...p, suppliers: p.suppliers.filter((x) => x.id !== s.id) })); } notify("Tedarikçi silindi"); setGTab("tedarikciler"); go("gider"); }} title="Alışı olan tedarikçi silinemez." className="rounded-lg bg-red-50 text-red-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold">Sil</button>
          </div>
          {ps.length > 0 && <div className="text-xs text-[#5d6c65]">Alışı olan tedarikçi silinemez.</div>}
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4">
            <h2 className="font-extrabold text-lg">{s.name}</h2>
            <div className="text-xs text-[#5d6c65]">{s.phone || "-"} · {ps.length} alış</div>
          </div>
        </div>
      );
    }

    if (route === "raporlar") {
      const byM: Record<PaymentMethod, number> = { cash: 0, transfer: 0, visa: 0, offset: 0 };
      let paidC = 0; let partC = 0; let unpC = 0; let leadC = 0;
      for (const c of state.customers) {
        const st = payStatus(c, getAnimalByNum(c.purchasedAnimalNumber));
        if (st === "paid") paidC++; else if (st === "partial") partC++; else if (st === "unpaid") unpC++; else leadC++;
        for (const m of METHODS) byM[m] += paidByMethod(c, m);
      }
      const totalColl = byM.cash + byM.transfer + byM.visa + byM.offset;
      const purchaseSum = state.animals.reduce((s, a) => s + a.purchasePrice, 0);
      const foodSum = state.animals.reduce((s, a) => s + sumArr(a.foodCost), 0);
      const vetSum = state.animals.reduce((s, a) => s + sumArr(a.vetCost), 0);
      const strawSum = state.animals.reduce((s, a) => s + sumArr(a.strawCost), 0);
      const otherSum = state.animals.reduce((s, a) => s + sumArr(a.otherCost), 0);
      const totalExpense = purchaseSum + foodSum + vetSum + strawSum + otherSum;
      const net = totalColl - totalExpense;
      const soldCnt = state.animals.filter((a) => a.isSold).length;
      const nonLead = paidC + partC + unpC;
      const pct = (v: number, t: number) => (t > 0 ? `${Math.round((v / t) * 100)}%` : "0%");
      const ggTot = totalColl + totalExpense;

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Gelir / Gider Özeti</h3>
              <div className="flex justify-between text-sm"><span>Toplam Gelir ({pct(totalColl, ggTot)})</span><strong className="tabular-nums">{money0(totalColl)}</strong></div>
              <div className="flex justify-between text-sm"><span>Toplam Gider ({pct(totalExpense, ggTot)})</span><strong className="tabular-nums">{money0(totalExpense)}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Net Kâr</span><span className={`tabular-nums ${net >= 0 ? "text-emerald-700" : "text-red-700"}`}>{money0(net)}</span></div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Müşteri Özeti</h3>
              <div className="flex justify-between text-sm"><span>Hepsini Ödeyen ({pct(paidC, nonLead)})</span><strong className="text-emerald-700">{paidC}</strong></div>
              <div className="flex justify-between text-sm"><span>Kısmen Ödeyen ({pct(partC, nonLead)})</span><strong>{partC}</strong></div>
              <div className="flex justify-between text-sm"><span>Hiç Ödemeyen ({pct(unpC, nonLead)})</span><strong className="text-red-700">{unpC}</strong></div>
              <div className="flex justify-between text-sm"><span>Aday / Lead</span><strong className="text-[#5d6c65]">{leadC}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Toplam</span><span>{state.customers.length} müşteri</span></div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Ödeme Yöntemleri Dağılımı</h3>
              <div className="flex justify-between text-sm"><span>Nakit ({pct(byM.cash, totalColl)})</span><strong className="tabular-nums">{money0(byM.cash)}</strong></div>
              <div className="flex justify-between text-sm"><span>Havale ({pct(byM.transfer, totalColl)})</span><strong className="tabular-nums">{money0(byM.transfer)}</strong></div>
              <div className="flex justify-between text-sm"><span>Visa ({pct(byM.visa, totalColl)})</span><strong className="tabular-nums">{money0(byM.visa)}</strong></div>
              <div className="flex justify-between text-sm"><span>Mahsup ({pct(byM.offset, totalColl)})</span><strong className="tabular-nums">{money0(byM.offset)}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Toplam Tahsilat</span><span className="tabular-nums">{money0(totalColl)}</span></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Hayvan Sayısı Özeti</h3>
              <div className="flex justify-between text-sm"><span>Satılan ({pct(soldCnt, state.animals.length)})</span><strong className="text-emerald-700">{soldCnt}</strong></div>
              <div className="flex justify-between text-sm"><span>Satılmayan ({pct(state.animals.length - soldCnt, state.animals.length)})</span><strong>{state.animals.length - soldCnt}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Toplam</span><span>{state.animals.length} hayvan</span></div>
            </div>
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Hayvan Masraf Detayları</h3>
              <div className="flex justify-between text-sm"><span>Geliş Fiyatı ({pct(purchaseSum, totalExpense)})</span><strong className="tabular-nums">{money0(purchaseSum)}</strong></div>
              <div className="flex justify-between text-sm"><span>Yem Masrafı ({pct(foodSum, totalExpense)})</span><strong className="tabular-nums">{money0(foodSum)}</strong></div>
              <div className="flex justify-between text-sm"><span>Veteriner Masrafı ({pct(vetSum, totalExpense)})</span><strong className="tabular-nums">{money0(vetSum)}</strong></div>
              <div className="flex justify-between text-sm"><span>Saman Masrafı ({pct(strawSum, totalExpense)})</span><strong className="tabular-nums">{money0(strawSum)}</strong></div>
              <div className="flex justify-between text-sm"><span>Diğer Masraflar ({pct(otherSum, totalExpense)})</span><strong className="tabular-nums">{money0(otherSum)}</strong></div>
              <div className="flex justify-between text-base font-extrabold border-t pt-2"><span>Toplam Gider</span><span className="tabular-nums">{money0(totalExpense)}</span></div>
            </div>
          </div>
        </div>
      );
    }

    if (route === "kesim") {
      const nowActive = queueList[0] ?? null;
      const nowCount = nowActive ? 1 : 0;
      const waiting = Math.max(0, queueList.length - nowCount);
      const nextStep: Partial<Record<ProcessingStatus, [ProcessingStatus, string]>> = {
        bekliyor: ["hazirlaniyor", "Hazırlanıyor olarak işaretle"],
        hazirlaniyor: ["kesimde", "Kesimde olarak işaretle"],
        kesimde: ["kesildi", "Kesildi olarak işaretle"],
      };
      return (
        <div className="space-y-4">
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 flex flex-wrap justify-between items-center gap-2 no-print">
            <div><h3 className="font-bold text-sm">{queueList.length} hayvan sırada · {state.queueSettings.startTime} başlangıç</h3><div className="text-xs text-[#5d6c65]">Tahmini bitiş: {endTimeForQueue(queueList.length, state.queueSettings)}</div></div>
            <div className="flex flex-wrap gap-2">
              <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
                {(["grid", "list", "kanban"] as const).map((v) => <button key={v} onClick={() => updateState((p) => ({ ...p, queueView: v }))} className={`px-2.5 py-1 rounded text-xs font-semibold ${state.queueView === v ? "bg-white shadow-sm" : "text-[#5d6c65]"}`}>{v === "grid" ? "Izgara" : v === "list" ? "Liste" : "Pano"}</button>)}
              </div>
              <button onClick={() => setQueueSettingsOpen(true)} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1 text-xs font-semibold">Ayarlar</button>
              <button onClick={() => window.print()} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1 text-xs font-semibold">PDF / Yazdır</button>
              <button onClick={async () => { if (dataSource === "supabase") { const res = await dbClearQueue(state.activeBusinessId); if (!res.ok) return notify(res.error ?? "Temizlenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((a) => ({ ...a, queueIndex: null })) })); }} className="rounded-lg bg-red-50 text-red-700 px-2.5 py-1 text-xs font-semibold">Tümünü Temizle</button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            {state.queueView === "grid" && (
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {queueList.length === 0 ? (
                  <div className="sm:col-span-2 xl:col-span-3 rounded-xl bg-white border border-[#dfe5e2] p-8 text-center text-sm text-[#5d6c65]">Sırada hayvan yok. Sağdaki listeden sıraya ekleyin.</div>
                ) : (
                  queueList.map((a, i) => {
                    const idx = i + 1;
                    const hs = animalShareholders(state.customers, a.animalNumber);
                    const nxt = nextStep[a.processingStatus];
                    return (
                      <div key={a.id} className="rounded-xl bg-white border border-[#dfe5e2] p-3.5 shadow-sm space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-black">#{idx} · {a.animalNumber}</span>
                          <span className="text-xs text-[#5d6c65] tabular-nums">{timeForQueueIdx(idx, state.queueSettings)}</span>
                        </div>
                        <div className="text-xs text-[#5d6c65]">{PROC_LABELS[a.processingStatus]} · {hs.map((c) => fullName(c)).join(", ") || "Müşteri yok"}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {nxt && <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { processing_status: nxt[0] }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, processingStatus: nxt[0] } : x)) })); }} className="flex-1 rounded-md bg-emerald-700 hover:bg-emerald-800 px-2 py-1 text-[11px] font-semibold text-white leading-snug">{nxt[1]}</button>}
                          <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { queue_index: null }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, queueIndex: null } : x)) })); }} className="rounded-md border border-[#cbd5d0] px-2 py-1 text-[11px] font-semibold">Çıkar</button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {state.queueView === "list" && (
              <div className="lg:col-span-2 rounded-xl bg-white border border-[#dfe5e2] overflow-x-auto shadow-sm">
                <table className="w-full text-[13px] border-collapse">
                  <thead><tr className="bg-[#f8faf9] border-b border-[#dfe5e2] text-[11px] uppercase text-[#5d6c65]"><th className="text-left p-2.5">Sıra</th><th className="text-left p-2.5">Saat</th><th className="text-left p-2.5">Küpe No</th><th className="text-left p-2.5">Hissedarlar</th><th className="text-left p-2.5">Durum</th><th className="text-right p-2.5"></th></tr></thead>
                  <tbody>
                    {queueList.length === 0 ? (
                      <tr><td colSpan={6} className="text-center py-8 text-[#5d6c65]">Sırada hayvan yok.</td></tr>
                    ) : (
                      queueList.map((a, i) => {
                        const idx = i + 1;
                        const hs = animalShareholders(state.customers, a.animalNumber);
                        const nxt = nextStep[a.processingStatus];
                        return (
                          <tr key={a.id} className="border-b last:border-b-0 border-[#edf1ef]">
                            <td className="p-2.5 font-black tabular-nums">#{idx}</td>
                            <td className="p-2.5 tabular-nums text-[#5d6c65]">{timeForQueueIdx(idx, state.queueSettings)}</td>
                            <td className="p-2.5 font-semibold"><button onClick={() => go("hayvan_detay", a.id)} className="hover:text-emerald-700">{a.animalNumber}</button></td>
                            <td className="p-2.5 text-xs text-[#5d6c65]">{hs.map((c) => fullName(c)).join(", ") || "—"}</td>
                            <td className="p-2.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold">{PROC_LABELS[a.processingStatus]}</span></td>
                            <td className="p-2.5 text-right space-x-1">
                              {nxt && <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { processing_status: nxt[0] }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, processingStatus: nxt[0] } : x)) })); }} className="rounded-md bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white">İlerlet</button>}
                              <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { queue_index: null }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, queueIndex: null } : x)) })); }} className="rounded-md border border-[#cbd5d0] px-2 py-1 text-[11px] font-semibold">Çıkar</button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {state.queueView === "kanban" && (
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {(Object.entries(PROC_LABELS) as [ProcessingStatus, string][]).map(([k, l]) => {
                  const items = queueList.map((a, i) => ({ a, idx: i + 1 })).filter((x) => x.a.processingStatus === k);
                  return (
                    <div key={k} className="rounded-xl bg-[#f8faf9] border border-[#dfe5e2] p-2.5 min-h-[180px]">
                      <div className="flex justify-between text-xs font-bold uppercase text-[#5d6c65] mb-2"><span>{l}</span><span>{items.length}</span></div>
                      {items.map(({ a, idx }) => {
                        const hs = animalShareholders(state.customers, a.animalNumber);
                        const nxt = nextStep[a.processingStatus];
                        return (
                          <div key={a.id} className="rounded-lg bg-white border border-[#dfe5e2] p-2.5 mb-2 space-y-1.5">
                            <div className="flex justify-between text-xs font-bold"><span>#{idx} · {a.animalNumber}</span><span className="text-[#5d6c65] tabular-nums">{timeForQueueIdx(idx, state.queueSettings)}</span></div>
                            <div className="text-[11px] text-[#5d6c65]">{hs.map((c) => fullName(c)).join(", ") || "Müşteri yok"}</div>
                            {nxt && <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { processing_status: nxt[0] }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, processingStatus: nxt[0] } : x)) })); }} className="w-full rounded-md bg-emerald-700 hover:bg-emerald-800 px-2 py-1 text-[11px] font-semibold text-white leading-snug">{nxt[1]}</button>}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 no-print">
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-1.5 text-sm">
                <h3 className="font-bold mb-2">Günlük İstatistik</h3>
                <div className="flex justify-between"><span>Sırada</span><strong>{queueList.length}</strong></div>
                <div className="flex justify-between"><span>Sırada Olmayan</span><strong>{notInQueue.length}</strong></div>
                <div className="flex justify-between"><span>Şu An</span><strong>{nowCount}</strong></div>
                <div className="flex justify-between"><span>Bekliyor</span><strong>{waiting}</strong></div>
                <div className="flex justify-between"><span>Tahmini Bitiş</span><strong>{endTimeForQueue(queueList.length, state.queueSettings)}</strong></div>
                <div className="flex justify-between"><span>Ort. dk/hayvan</span><strong>{queueList.length ? state.queueSettings.minutesPerAnimal : 0} dk/hayvan</strong></div>
              </div>
              <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
                <h3 className="font-bold text-sm mb-2">Sırada Olmayan ({notInQueue.length})</h3>
                {notInQueue.length === 0 ? <div className="text-xs text-[#5d6c65]">Tüm hayvanlar sırada.</div> : notInQueue.map((a) => (
                  <div key={a.id} className="flex justify-between items-center py-2 border-b last:border-b-0 border-[#edf1ef]">
                    <span className="text-sm font-semibold">{a.animalNumber}</span>
                    <button onClick={async () => { const nextIdx = queueList.length + 1; if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, a.id, { queue_index: nextIdx }); if (!res.ok) return notify(res.error ?? "Sıraya alınamadı"); } updateState((p) => ({ ...p, animals: p.animals.map((x) => (x.id === a.id ? { ...x, queueIndex: nextIdx } : x)) })); }} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Sıraya Al</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (route === "siramatik") {
      const sm = state.siramatik;
      const active = queueList.find((a) => a.processingStatus === "kesimde");
      const prep = queueList.filter((a) => a.processingStatus === "hazirlaniyor");
      const wait = queueList.filter((a) => a.processingStatus === "bekliyor");
      const done = queueList.filter((a) => a.processingStatus === "kesildi");
      const tvHref = `/tv/${state.business.tvCode}/${sm.layout}`;

      return (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">
            <strong>Gizlilik kuralı:</strong> TV ekranında telefon, ödeme ve maliyet asla görünmez.
          </div>
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 className="font-bold text-sm">TV Bağlantısı</h3>
              <Link href={tvHref} target="_blank" className="text-xs font-mono text-emerald-700 hover:underline">{tvHref}</Link>
            </div>
            <div className="flex gap-2">
              <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
                {(["hero", "kanban", "liste"] as TVLayout[]).map((l) => (
                  <button key={l} onClick={() => updateState((p) => ({ ...p, siramatik: { ...p.siramatik, layout: l } }))} className={`px-2.5 py-1 rounded text-xs font-semibold ${sm.layout === l ? "bg-white shadow-sm" : "text-[#5d6c65]"}`}>{l === "hero" ? "Vurgu" : l === "kanban" ? "Pano" : "Liste"}</button>
                ))}
              </div>
              <button onClick={() => setTvFullscreen(true)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Tam Ekran</button>
            </div>
          </div>

          <div className={`${tvFullscreen ? "fixed inset-0 z-50 overflow-y-auto p-8" : "rounded-2xl p-6"} ${sm.theme === "dark" ? "bg-[#0b1712] text-emerald-50" : "bg-[#f8faf9] text-[#14201a] border border-[#dfe5e2]"}`}>
            <div className="flex justify-between items-center mb-6">
              <div><div className="text-xl font-extrabold">{state.business.name}</div><div className="text-xs opacity-70">{queueList.length} hayvan · {done.length} tamamlandı</div></div>
              {tvFullscreen && <button onClick={() => setTvFullscreen(false)} className="rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold">Çık</button>}
            </div>
            <div className="rounded-xl bg-gradient-to-br from-emerald-900 to-emerald-700 text-white p-6 text-center mb-4">
              <div className="text-xs tracking-widest opacity-80">KESİMDE</div>
              <div className="text-4xl font-black mt-1">{active ? active.animalNumber : "—"}</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-4"><div className="text-xs font-bold mb-2">HAZIRLANIYOR ({prep.length})</div>{prep.map((a) => <div key={a.id} className="font-bold">{a.animalNumber}</div>)}</div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4"><div className="text-xs font-bold mb-2">BEKLİYOR ({wait.length})</div>{wait.map((a) => <div key={a.id} className="font-bold">{a.animalNumber}</div>)}</div>
            </div>
          </div>
        </div>
      );
    }

    if (route === "sms") {
      const custs = smsDraft.includeCustomers
        ? state.customers.filter((c) => {
            const a = getAnimalByNum(c.purchasedAnimalNumber);
            const st = payStatus(c, a);
            if (smsDraft.ownership === "joint" && (!a || !a.isJointOwned)) return false;
            if (smsDraft.ownership === "single" && (!a || a.isJointOwned)) return false;
            if (smsDraft.payment === "paid" && st !== "paid") return false;
            if (smsDraft.payment === "partial" && st !== "partial") return false;
            if (smsDraft.payment === "unpaid" && st !== "unpaid") return false;
            if (smsDraft.payment === "offset" && paidByMethod(c, "offset") <= 0) return false;
            return Boolean(c.phoneNumber);
          })
        : [];
      const parsed = parseCustomPhones(smsDraft.customNumbers);
      const validPhones = parsed.filter((x) => x.ok).map((x) => x.normalized!);
      const sendableCusts = custs.map((c) => ({ c, ...resolveSMSText(smsDraft.text, c, state.animals, state.customers, state.business.name, state.queueSettings, false) })).filter((x) => x.missing.length === 0);
      const skippedCusts = custs.map((c) => ({ c, ...resolveSMSText(smsDraft.text, c, state.animals, state.customers, state.business.name, state.queueSettings, false) })).filter((x) => x.missing.length > 0);
      const preview = sendableCusts[0]?.text ?? resolveSMSText(smsDraft.text, state.customers[0] ?? null, state.animals, state.customers, state.business.name, state.queueSettings, true).text;
      const info = calcSMSSegments(preview);
      const totalSend = sendableCusts.length + validPhones.length;

      return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex justify-between items-center">
              <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
                <button className="px-3 py-1 rounded bg-white shadow-sm text-xs font-semibold">Yeni SMS</button>
                <button onClick={() => go("sms_gecmis")} className="px-3 py-1 rounded text-xs font-semibold text-[#5d6c65]">Geçmiş ({state.smsHistory.length})</button>
              </div>
              <span className="rounded-full bg-blue-100 text-blue-800 px-3 py-1 text-xs font-bold">Bakiye: {state.business.smsBalance} kredi</span>
            </div>

            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 space-y-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={smsDraft.includeCustomers} onChange={(e) => setSmsDraft({ ...smsDraft, includeCustomers: e.target.checked })} className="accent-emerald-700" /> Müşterilere de gönder</label>
              <div className="grid grid-cols-2 gap-3">
                <select disabled={!smsDraft.includeCustomers} value={smsDraft.ownership} onChange={(e) => setSmsDraft({ ...smsDraft, ownership: e.target.value })} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm disabled:opacity-50"><option value="all">Sahiplik: Tümü</option><option value="joint">Hisseli</option><option value="single">Müstakil</option></select>
                <select disabled={!smsDraft.includeCustomers} value={smsDraft.payment} onChange={(e) => setSmsDraft({ ...smsDraft, payment: e.target.value })} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm disabled:opacity-50"><option value="all">Ödeme: Tümü</option><option value="paid">Tam Ödendi</option><option value="partial">Kısmi Ödendi</option><option value="unpaid">Ödenmedi</option><option value="offset">Mahsuplu</option></select>
              </div>
              <textarea rows={3} value={smsDraft.customNumbers} onChange={(e) => setSmsDraft({ ...smsDraft, customNumbers: e.target.value })} placeholder="Özel numaralar (satır başına 1 numara)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
              {parsed.length > 0 && (
                <div className="text-xs space-y-0.5">
                  {parsed.map((p, i) => <div key={i} className={p.ok ? "text-emerald-700" : "text-red-700"}>{p.ok ? `✓ ${p.normalized}` : `✗ ${p.raw} (${p.reason})`}</div>)}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 space-y-3">
              <div className="flex justify-between"><h3 className="font-bold text-sm">Mesaj &amp; Şablonlar</h3><button onClick={() => setTplModalOpen(true)} className="rounded-md border border-[#cbd5d0] px-2.5 py-1 text-xs font-semibold">+ Yeni Şablon</button></div>
              <div className="flex flex-wrap gap-1.5">
                {SMS_VARS.map(([tok, lbl]) => <button key={tok} type="button" onClick={() => setSmsDraft({ ...smsDraft, text: `${smsDraft.text} ${tok}` })} className="rounded-full border border-[#dfe5e2] bg-[#f8faf9] px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50">{lbl}</button>)}
              </div>
              <textarea rows={4} value={smsDraft.text} onChange={(e) => setSmsDraft({ ...smsDraft, text: e.target.value })} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="text-xs text-[#5d6c65]">{info.weightedLen}/{info.max} kar. · {info.seg} segment · <strong>{totalSend} alıcı ≈ {totalSend * info.seg} kredi</strong></span>
                <button disabled={totalSend === 0} onClick={async () => {
                  const credits = totalSend * info.seg;
                  const newBalance = Math.max(0, state.business.smsBalance - credits);
                  if (dataSource === "supabase") {
                    const res = await dbLogSMS(state.activeBusinessId, { recipients: totalSend, credits, templateText: smsDraft.text, preview }, newBalance);
                    if (!res.ok) return notify(res.error ?? "SMS kaydedilemedi");
                    await refreshFromSupabase();
                  } else {
                    updateState((p) => ({
                      ...p,
                      business: { ...p.business, smsBalance: newBalance },
                      smsHistory: [{ id: uid("sms"), at: Date.now(), recipients: totalSend, credits, templateText: smsDraft.text, preview }, ...p.smsHistory],
                    }));
                  }
                  notify(`${totalSend} alıcı için SMS simüle edildi`);
                  go("sms_gecmis");
                }} className="rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white">Gönder (Simülasyon)</button>
              </div>
              {skippedCusts.length > 0 && <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">{skippedCusts.length} alıcı için şablon doldurulamadı — bu alıcılara SMS gönderilmeyecek.</div>}
              <details className="text-xs">
                <summary className="cursor-pointer font-semibold text-emerald-700">Alıcı dökümü ({totalSend} gönderilecek{skippedCusts.length ? `, ${skippedCusts.length} atlanacak` : ""})</summary>
                <div className="mt-2 space-y-0.5">
                  {sendableCusts.map((x) => <div key={x.c.id} className="text-emerald-700">✓ {fullName(x.c)}</div>)}
                  {validPhones.map((num) => <div key={num} className="text-emerald-700">✓ {num}</div>)}
                  {skippedCusts.map((x) => <div key={x.c.id} className="text-red-700">✗ {fullName(x.c)} · Eksik alan: {x.missing.join(", ")}</div>)}
                </div>
              </details>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm sticky top-20">
            <h3 className="font-bold text-sm text-center mb-3">Önizleme</h3>
            <div className="bg-slate-900 rounded-3xl p-4 max-w-[280px] mx-auto">
              <div className="text-center text-[11px] text-slate-400 mb-2">{state.business.name}</div>
              <div className="bg-emerald-100 text-emerald-950 rounded-2xl rounded-bl-sm p-3 text-xs whitespace-pre-wrap">{preview}</div>
            </div>
            {/[{}]/.test(preview) && (
              <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                <strong>Gateway uyarısı:</strong> Mesajda çözülemeyen <code>{"{ }"}</code> karakterleri var. Operatör reddedebilir veya hatalı gidebilir.
              </div>
            )}
          </div>
        </div>
      );
    }

    if (route === "sms_gecmis") {
      return (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <div className="inline-flex rounded-lg bg-[#e8edea] p-1 gap-1">
              <button onClick={() => go("sms")} className="px-3 py-1 rounded text-xs font-semibold text-[#5d6c65]">Yeni SMS</button>
              <button className="px-3 py-1 rounded bg-white shadow-sm text-xs font-semibold">Geçmiş ({state.smsHistory.length})</button>
            </div>
            <button onClick={() => go("sms")} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">+ Yeni SMS</button>
          </div>
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm">
            {state.smsHistory.length === 0 ? <div className="py-8 text-center text-sm text-[#5d6c65]">Henüz SMS gönderilmemiş.</div> : state.smsHistory.map((h) => (
              <div key={h.id} className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b last:border-b-0 border-[#edf1ef]">
                <div><div className="text-sm font-semibold">{h.preview}</div><div className="text-xs text-[#5d6c65]">{fmtDate(h.at)} · {h.recipients} alıcı · {h.credits} kredi</div></div>
                <button onClick={() => { setSmsDraft({ ...smsDraft, text: h.templateText || h.preview }); go("sms"); }} className="rounded-md border border-[#cbd5d0] px-2.5 py-1 text-xs font-semibold">Yeniden Gönder</button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (route === "ekip") {
      return (
        <div className="space-y-4">
          <form onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fd = new FormData(form);
            const contact = String(fd.get("contact") ?? "").trim();
            const role = String(fd.get("role")) as MemberRole;
            if (!contact) return;
            if (dataSource === "supabase") {
              const res = await dbInviteTeamMember(state.activeBusinessId, contact, role);
              if (!res.ok || !res.data) return notify(res.error ?? "Davet eklenemedi");
              updateState((p) => ({ ...p, team: [...p.team, { id: res.data!.id, contact, role, status: "Davet edildi" }] }));
            } else {
              updateState((p) => ({ ...p, team: [...p.team, { id: uid("u"), contact, role, status: "Davet edildi" }] }));
            }
            form.reset();
            notify("Davet eklendi");
          }} className="rounded-xl bg-white border border-[#dfe5e2] p-4 flex flex-wrap gap-2">
            <input name="contact" required placeholder="E-posta veya +90 5XX..." className="flex-1 min-w-[220px] rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <select name="role" className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option>Yönetici</option><option>Ekip Üyesi</option></select>
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Davet Gönder</button>
          </form>
          <div className="rounded-xl bg-white border border-[#dfe5e2] p-4">
            {state.team.map((u) => (
              <div key={u.id} className="flex flex-wrap justify-between items-center gap-2 py-2.5 border-b last:border-b-0 border-[#edf1ef]">
                <div><div className="font-semibold text-sm">{u.contact}</div><div className="text-xs text-[#5d6c65]">{u.status}</div></div>
                <div className="flex items-center gap-2">
                  <select value={u.role} onChange={async (e) => { const role = e.target.value as MemberRole; if (dataSource === "supabase") { const res = await dbUpdateTeamRole(state.activeBusinessId, u.id, role); if (!res.ok) return notify(res.error ?? "Rol güncellenemedi"); } updateState((p) => ({ ...p, team: p.team.map((x) => (x.id === u.id ? { ...x, role } : x)) })); }} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1 text-xs"><option>Yönetici</option><option>Ekip Üyesi</option></select>
                  <button onClick={async () => { const isSelf = Boolean(userEmail && u.contact === userEmail); if (!window.confirm(isSelf ? "İşletmeden ayrılmak istediğinize emin misiniz?" : `${u.contact} üyesini kaldırmak istediğinize emin misiniz?`)) return; if (dataSource === "supabase") { const res = await dbRemoveTeamMember(state.activeBusinessId, u.id); if (!res.ok) return notify(res.error ?? "İşlem başarısız"); } updateState((p) => ({ ...p, team: p.team.filter((x) => x.id !== u.id) })); notify(isSelf ? "İşletmeden ayrıldınız" : "Üye kaldırıldı"); }} className="rounded-lg bg-red-50 text-red-700 px-2.5 py-1 text-xs font-semibold">{userEmail && u.contact === userEmail ? "Ayrıl" : "Kaldır"}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (route === "ayarlar") {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
              <h3 className="font-bold text-sm">İşletme Bilgileri</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2"><label className="block text-xs font-semibold text-[#5d6c65] mb-1">İşletme Adı</label><input value={state.business.name} onChange={(e) => updateState((p) => ({ ...p, business: { ...p.business, name: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Telefon</label><input value={state.business.phone} onChange={(e) => updateState((p) => ({ ...p, business: { ...p.business, phone: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Kurban Tarihi</label><input type="date" value={state.business.kurbanDate} onChange={(e) => updateState((p) => ({ ...p, business: { ...p.business, kurbanDate: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Vergi No</label><input value={state.business.taxNo} onChange={(e) => updateState((p) => ({ ...p, business: { ...p.business, taxNo: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">İl / İlçe</label><input value={`${state.business.city}${state.business.district ? ` / ${state.business.district}` : ""}`} readOnly className="w-full rounded-lg border border-[#edf1ef] bg-[#f8faf9] px-3 py-2 text-sm text-[#5d6c65]" /></div>
              </div>
              <div className="flex justify-end">
                <button onClick={async () => { if (dataSource === "supabase") { const res = await dbUpdateBusiness(state.activeBusinessId, { name: state.business.name, phone: state.business.phone, tax_no: state.business.taxNo, kurban_date: state.business.kurbanDate }); if (!res.ok) return notify(res.error ?? "Kaydedilemedi"); } notify("İşletme bilgileri kaydedildi"); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">İşletmeyi Kaydet</button>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-3">
              <h3 className="font-bold text-sm">Profil</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Ad</label><input value={state.profile.firstName} onChange={(e) => updateState((p) => ({ ...p, profile: { ...p.profile, firstName: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Soyad</label><input value={state.profile.lastName} onChange={(e) => updateState((p) => ({ ...p, profile: { ...p.profile, lastName: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
                <div className="sm:col-span-2"><label className="block text-xs font-semibold text-[#5d6c65] mb-1">E-posta</label><input type="email" value={state.profile.email} onChange={(e) => updateState((p) => ({ ...p, profile: { ...p.profile, email: e.target.value } }))} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
              </div>
              <div className="flex justify-end">
                <button onClick={async () => { if (dataSource === "supabase") { const res = await dbUpdateProfile(state.profile); if (!res.ok) return notify(res.error ?? "Profil kaydedilemedi"); } notify("Profil güncellendi"); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Profili Kaydet</button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">TV Bağlantı Kodu</h3>
              <div className="flex gap-2 items-center">
                <code className="rounded-lg bg-[#f8faf9] border border-[#dfe5e2] px-3 py-1.5 font-bold">{state.business.tvCode}</code>
                <button onClick={() => { navigator.clipboard?.writeText(state.business.tvCode); notify("TV kodu kopyalandı"); }} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-xs font-semibold">Kopyala</button>
                <button onClick={async () => { const code = `TV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`; if (dataSource === "supabase") { const res = await dbUpdateBusiness(state.activeBusinessId, { tv_code: code }); if (!res.ok) return notify(res.error ?? "TV kodu güncellenemedi"); } updateState((p) => ({ ...p, business: { ...p.business, tvCode: code } })); notify("Yeni TV kodu oluşturuldu"); }} className="rounded-lg border border-[#cbd5d0] px-2.5 py-1.5 text-xs font-semibold">Yeni Kod</button>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#dfe5e2] p-4 shadow-sm space-y-2">
              <h3 className="font-bold text-sm">Mobil Uygulama (Android / iOS)</h3>
              <p className="text-xs text-[#5d6c65]">
                Paneli telefonunda uygulama gibi tam ekran kullanmak için ana ekrana ekleyebilirsin.
              </p>
              {pwa.installed ? (
                <div className="inline-flex rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                  Uygulama olarak yüklü
                </div>
              ) : (
                <button
                  type="button"
                  onClick={pwa.triggerInstall}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" /> Uygulamayı İndir / Ana Ekrana Ekle
                </button>
              )}
            </div>

            <div className="rounded-xl bg-white border border-red-200 p-4 space-y-2">
              <h3 className="font-bold text-sm text-red-700">Hesabımı / İşletmeyi Sil</h3>
              {!deleteBizOpen ? (
                <button onClick={() => { setDeleteBizOpen(true); setDeleteBizText(""); }} className="rounded-lg bg-red-50 text-red-700 px-3 py-1.5 text-xs font-semibold">Devam et</button>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-red-700">Onaylamak için işletme adını yazın: <strong>{state.business.name}</strong></div>
                  <input value={deleteBizText} onChange={(e) => setDeleteBizText(e.target.value)} className="w-full rounded-lg border border-red-300 px-3 py-1.5 text-sm" />
                  <div className="flex gap-2">
                    <button onClick={() => setDeleteBizOpen(false)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">Vazgeç</button>
                    <button disabled={deleteBizText !== state.business.name} onClick={async () => { if (dataSource === "supabase") { const res = await dbDeleteBusiness(state.activeBusinessId); if (!res.ok) return notify(res.error ?? "İşletme silinemedi"); await refreshFromSupabase(); } else { setState(createSeedState()); } setDeleteBizOpen(false); notify("İşletme silindi"); go("panel"); }} className="rounded-lg bg-red-700 disabled:opacity-40 text-white px-3 py-1.5 text-xs font-semibold">İşletmeyi kalıcı olarak sil</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (route === "baslangic") {
      const districts = newBiz.city ? TR_CITIES[newBiz.city] ?? [] : [];
      const needsOnboarding = supabaseConfigured && state.activeBusinessId === "init";
      return (
        <div className="max-w-lg rounded-xl bg-white border border-[#dfe5e2] p-5 shadow-sm space-y-3">
          <h2 className="font-extrabold text-lg">İşletmenizi oluşturun</h2>
          {needsOnboarding && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              Hesabınız hazır! Başlamak için ilk işletmenizi oluşturun. Verileriniz doğrudan Supabase hesabınıza kaydedilir.
            </div>
          )}
          <input value={newBiz.name} onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })} placeholder="Örn: Yörükhan Besi Çiftliği" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={newBiz.city} onChange={(e) => setNewBiz({ ...newBiz, city: e.target.value, district: "" })} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="">İl seçin</option>{Object.keys(TR_CITIES).map((c) => <option key={c}>{c}</option>)}</select>
            <select disabled={!newBiz.city} value={newBiz.district} onChange={(e) => setNewBiz({ ...newBiz, district: e.target.value })} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm disabled:opacity-50"><option value="">{newBiz.city ? "İlçe seçin" : "Önce il seçin"}</option>{districts.map((d) => <option key={d}>{d}</option>)}</select>
          </div>
          <input value={newBiz.phone} onChange={(e) => setNewBiz({ ...newBiz, phone: e.target.value })} placeholder="0 (5XX) XXX XX XX" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            {!needsOnboarding && (
              <button onClick={() => go("panel")} className="rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm font-semibold">İptal</button>
            )}
            <button
              disabled={creatingBiz}
              onClick={async () => {
                if (creatingBiz) return;
                if (!newBiz.name.trim() || !newBiz.city || !newBiz.district) return notify("Tüm zorunlu alanları doldurun");
                if (dataSource === "supabase") {
                  setCreatingBiz(true);
                  try {
                    const res = await dbCreateBusiness({ name: newBiz.name.trim(), city: newBiz.city, district: newBiz.district, phone: newBiz.phone });
                    if (!res.ok || !res.data) return notify(res.error ?? "İşletme oluşturulamadı");
                    const loaded = await refreshFromSupabase(res.data.businessId);
                    if (!loaded) return notify("İşletme oluşturuldu ancak yüklenemedi. Sayfayı yenileyin.");
                    setNewBiz({ name: "", city: "", district: "", phone: "" });
                    notify(`${newBiz.name.trim()} oluşturuldu`);
                    go("panel", null, true);
                  } finally {
                    setCreatingBiz(false);
                  }
                  return;
                }
                const newId = uid("biz");
                updateState((prev) => {
                  const snap = { business: prev.business, groups: prev.groups, suppliers: prev.suppliers, purchases: prev.purchases, animals: prev.animals, customers: prev.customers, smsTemplates: prev.smsTemplates, smsHistory: prev.smsHistory, team: prev.team, queueSettings: prev.queueSettings };
                  const newInfo = { id: newId, name: newBiz.name.trim(), code: `KC-${Math.floor(1000 + Math.random() * 8999)}`, phone: newBiz.phone, taxNo: "", city: newBiz.city, district: newBiz.district, address: "", tvCode: `TV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`, kurbanDate: "2027-05-16", smsBalance: 100 };
                  return { ...prev, businesses: [...prev.businesses, { id: newId, name: newInfo.name }], activeBusinessId: newId, business: newInfo, groups: ["Kurbanlık", "Besi", "Damızlık"], suppliers: [], purchases: [], animals: [], customers: [], smsHistory: [], workspaces: { ...prev.workspaces, [prev.activeBusinessId]: snap } };
                });
                notify(`${newBiz.name} oluşturuldu`);
                go("panel", null, true);
              }}
              className="rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white"
            >
              {creatingBiz ? "Oluşturuluyor..." : "İşletmeyi Oluştur"}
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const payCust = getCustomer(payModalCustId);
  const payCustAnimal = payCust ? getAnimalByNum(payCust.purchasedAnimalNumber) : null;
  const costAnimal = getAnimal(costModalAnimalId);
  const ekipAnimal = getAnimal(ekipModalAnimalId);
  const kurbanDays =
    serverNowMs != null
      ? Math.max(
          0,
          Math.ceil((new Date(`${state.business.kurbanDate}T00:00:00`).getTime() - serverNowMs) / 86400000)
        )
      : hydrated && !supabaseConfigured
        ? daysUntil(state.business.kurbanDate)
        : null;
  const payPurchase = state.purchases.find((p) => p.id === purchasePayId) ?? null;
  const editPurchase = state.purchases.find((p) => p.id === editPurchaseId) ?? null;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[248px_1fr]">
      {/* Mobile drawer backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[264px] lg:w-auto bg-[#0d1d16] text-[#dbe8e1] p-3 pt-safe pb-safe flex flex-col gap-3 overflow-y-auto transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-[#052e16] font-black grid place-items-center shrink-0">
                {(state.business.name || "Y")[0].toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[13px] text-white truncate">{state.business.name}</div>
                <div className="text-[11px] text-[#8fb09f]">{dataSource === "supabase" ? "Supabase Canlı" : "Yerel Önizleme"}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden rounded-lg p-1.5 text-[#9fc2b0] hover:bg-white/10"
              aria-label="Menüyü kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <select value={state.activeBusinessId} onChange={(e) => switchBusiness(e.target.value)} className="w-full rounded-md bg-white/10 border border-white/15 px-2 py-1.5 text-xs text-white">
            {state.businesses.map((b) => <option key={b.id} value={b.id} className="text-slate-900">{b.name}</option>)}
            <option value="__new__" className="text-slate-900">+ Yeni işletme oluştur</option>
          </select>
        </div>

        <nav className="space-y-3">
          <div className="space-y-0.5">
            <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#6e8f7d]">Çiftlik</div>
            {navItem("panel", "Ana Sayfa", <Home className="w-4 h-4" />)}
            {navItem("hayvanlar", "Hayvanlar", <ClipboardList className="w-4 h-4" />, state.animals.length)}
            {navItem("musteriler", "Müşteriler", <Users className="w-4 h-4" />, state.customers.length)}
            {navItem("odemeler", "Ödemeler", <Wallet className="w-4 h-4" />)}
            {navItem("gider", "Gider", <Database className="w-4 h-4" />, state.purchases.length)}
          </div>
          <div className="space-y-0.5">
            <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#6e8f7d]">Araçlar</div>
            {navItem("raporlar", "Raporlar", <BarChart3 className="w-4 h-4" />)}
            {navItem("sms", "SMS", <MessageSquare className="w-4 h-4" />, state.smsHistory.length)}
          </div>
          <div className="space-y-0.5">
            <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#6e8f7d]">Kurban</div>
            {navItem("kesim", "Kesim Sırası", <Scissors className="w-4 h-4" />, kurbanDays != null ? `${kurbanDays}g` : "—")}
            {navItem("siramatik", "Sıramatik (TV)", <Tv className="w-4 h-4" />)}
          </div>
          <div className="space-y-0.5">
            <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#6e8f7d]">Hesap</div>
            {navItem("ekip", "Ekip", <Users className="w-4 h-4" />)}
            {navItem("ayarlar", "Ayarlar", <Settings className="w-4 h-4" />)}
          </div>
        </nav>

        <div className="mt-auto border-t border-white/10 pt-2.5 space-y-1.5 text-[11px] text-[#8fb09f]">
          {pwa.ready && !pwa.installed && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                pwa.triggerInstall();
              }}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-bold text-white"
            >
              <Download className="w-3.5 h-3.5" /> Uygulamayı İndir
            </button>
          )}
          {userEmail && <div className="truncate px-1">{userEmail}</div>}
          {supabaseConfigured && (
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 py-1.5 text-xs font-semibold text-white">
              <LogOut className="w-3.5 h-3.5" /> Çıkış Yap
            </button>
          )}
          {!supabaseConfigured && (
            <button onClick={() => { setState(createSeedState()); notify("Örnek veriler yüklendi"); }} className="w-full rounded-lg bg-white/10 hover:bg-white/15 py-1.5 text-xs font-semibold text-white">
              Örnek Verileri Yükle
            </button>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="topbar sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#dfe5e2] px-3 sm:px-5 pt-safe pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-[#dfe5e2] bg-[#f8faf9] p-2 text-[#14201a] shrink-0"
              aria-label="Menüyü aç"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-base sm:text-lg font-extrabold truncate">{TITLES[route]}</h1>
            <span className={`hidden sm:inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${dataSource === "supabase" ? (state.activeBusinessId === "init" ? "bg-blue-100 text-blue-800" : "bg-emerald-100 text-emerald-800") : "bg-amber-100 text-amber-800"}`}>
              {dataSource === "supabase" ? (state.activeBusinessId === "init" ? "İlk İşletme Bekleniyor" : "Supabase Bağlı") : "Yerel Mod (.env.local bekleniyor)"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {pwa.ready && !pwa.installed && (
              <button
                type="button"
                onClick={pwa.triggerInstall}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1.5 text-xs font-semibold text-white"
                title="Uygulamayı ana ekrana ekle"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Uygulama İndir</span>
              </button>
            )}
            <button onClick={() => setSearchOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-[#dfe5e2] bg-[#f8faf9] px-2.5 sm:px-3 py-1.5 text-xs text-[#5d6c65] sm:min-w-[200px]" aria-label="Ara">
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Hayvan veya müşteri ara...</span>
              <kbd className="hidden sm:inline ml-auto rounded border border-[#dfe5e2] bg-white px-1 text-[10px]">Ctrl+K</kbd>
            </button>
            {!supabaseConfigured && <Link href="/giris" className="hidden sm:inline-flex rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold hover:bg-[#f8faf9]">Giriş Sayfası</Link>}
          </div>
        </header>
        <main className="p-3 sm:p-5 pb-24 lg:pb-6 max-w-[1360px] w-full">
          <MobileInstallBanner
            ready={pwa.ready}
            installed={pwa.installed}
            isMobile={pwa.isMobile}
            onInstall={pwa.triggerInstall}
          />
          {renderView()}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#dfe5e2] grid grid-cols-5 px-1 pt-1.5 pb-safe">
        {(
          [
            ["panel", "Ana", Home],
            ["hayvanlar", "Hayvan", ClipboardList],
            ["musteriler", "Müşteri", Users],
            ["odemeler", "Ödeme", Wallet],
            ["kesim", "Kesim", Scissors],
          ] as [Route, string, typeof Home][]
        ).map(([r, label, Icon]) => {
          const active = activeNav === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => go(r)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[10px] font-semibold transition ${
                active ? "text-emerald-700" : "text-[#5d6c65]"
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? "stroke-[2.5]" : ""}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <InstallGuideModal
        open={pwa.guideOpen}
        onClose={() => pwa.setGuideOpen(false)}
        isIOS={pwa.isIOS}
      />

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSearchOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center"><h2 className="font-bold">Çiftlikte ara</h2><button onClick={() => setSearchOpen(false)}><X className="w-4 h-4" /></button></div>
            <input autoFocus value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Küpe no, müşteri adı veya telefon..." className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {state.animals.filter((a) => !searchQ || a.animalNumber.toLowerCase().includes(searchQ.toLowerCase())).slice(0, 5).map((a) => (
                <button key={a.id} onClick={() => { setSearchOpen(false); go("hayvan_detay", a.id); }} className="w-full flex justify-between rounded-lg px-2.5 py-2 hover:bg-[#f8faf9] text-sm"><span>{a.animalNumber}</span><span className="text-xs text-[#5d6c65]">Hayvan</span></button>
              ))}
              {state.customers.filter((c) => !searchQ || fullName(c).toLowerCase().includes(searchQ.toLowerCase()) || c.phoneNumber.includes(searchQ)).slice(0, 5).map((c) => (
                <button key={c.id} onClick={() => { setSearchOpen(false); go("musteri_detay", c.id); }} className="w-full flex justify-between rounded-lg px-2.5 py-2 hover:bg-[#f8faf9] text-sm"><span>{fullName(c)}</span><span className="text-xs text-[#5d6c65]">Müşteri</span></button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pick customer for payment */}
      {pickPayFilter !== null && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPickPayFilter(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold">Ödeme al · müşteri seç</h2>
            <input value={pickPayFilter} onChange={(e) => setPickPayFilter(e.target.value)} placeholder="Ad, telefon veya hayvan no" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="max-h-72 overflow-y-auto divide-y divide-[#edf1ef]">
              {state.customers.filter((c) => !pickPayFilter || fullName(c).toLowerCase().includes(pickPayFilter.toLowerCase()) || (c.purchasedAnimalNumber ?? "").toLowerCase().includes(pickPayFilter.toLowerCase())).map((c) => (
                <div key={c.id} className="flex justify-between items-center py-2">
                  <div><div className="font-semibold text-sm">{fullName(c)}</div><div className="text-xs text-[#5d6c65]">{c.purchasedAnimalNumber ?? "Lead"} · Kalan {money0(remaining(c, getAnimalByNum(c.purchasedAnimalNumber)))}</div></div>
                  <button onClick={() => { setPickPayFilter(null); setPayModalCustId(c.id); }} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Seç</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pick animal for cost */}
      {pickCostOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPickCostOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-2" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold mb-2">Masraf gir · hayvan seç</h2>
            {state.animals.map((a) => (
              <div key={a.id} className="flex justify-between items-center py-2 border-b last:border-b-0">
                <span className="font-semibold text-sm">{a.animalNumber}</span>
                <button onClick={() => { setPickCostOpen(false); setCostModalAnimalId(a.id); }} className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">Seç</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payCust && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPayModalCustId(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const m = fd.get("method") as PaymentMethod;
              const amt = Number(fd.get("amount")) || 0;
              const desc = String(fd.get("description") ?? "").trim();
              const sendSms = fd.get("sendSms") === "on";
              if (amt <= 0) return;
              const remAfter = Math.max(0, totalDue(payCust, payCustAnimal) - (totalPaid(payCust) + amt));
              const msg = `${payCustAnimal ? payCustAnimal.animalNumber : "Kurban"} numaralı hayvan için ${fmtTL(amt)} ödemeniz alınmıştır. Kalan Borcunuz: ${fmtTL(remAfter)} dir.`;
              const seg = calcSMSSegments(msg).seg;
              if (dataSource === "supabase") {
                const res = await dbAddCustomerPayment(state.activeBusinessId, payCust.id, m, amt, desc);
                if (!res.ok) return notify(res.error ?? "Ödeme kaydedilemedi");
                if (sendSms && payCust.phoneNumber) {
                  await dbLogSMS(state.activeBusinessId, { recipients: 1, credits: seg, templateText: msg, preview: msg }, Math.max(0, state.business.smsBalance - seg));
                }
                await refreshFromSupabase();
                setPayModalCustId(null);
                notify(`${money0(amt)} (${METHOD_LABELS[m]}) eklendi`);
                return;
              }
              updateState((p) => {
                const customers = p.customers.map((c) =>
                  c.id === payCust.id
                    ? { ...c, paymentsAndMethods: { ...c.paymentsAndMethods, [m]: [...c.paymentsAndMethods[m], { amount: amt, description: desc, createdAt: Date.now() }] } }
                    : c
                );
                let smsHistory = p.smsHistory;
                let smsBalance = p.business.smsBalance;
                if (sendSms && payCust.phoneNumber) {
                  smsBalance = Math.max(0, smsBalance - seg);
                  smsHistory = [{ id: uid("sms"), at: Date.now(), recipients: 1, credits: seg, templateText: msg, preview: msg }, ...smsHistory];
                }
                return { ...p, customers, smsHistory, business: { ...p.business, smsBalance } };
              });
              setPayModalCustId(null);
              notify(`${money0(amt)} (${METHOD_LABELS[m]}) eklendi`);
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3"
          >
            <h2 className="font-bold">Ödeme Al — {fullName(payCust)}</h2>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-[#f8faf9] p-2"><div className="text-[#5d6c65]">Toplam</div><strong>{money0(totalDue(payCust, payCustAnimal))}</strong></div>
              <div className="rounded-lg bg-[#f8faf9] p-2"><div className="text-[#5d6c65]">Ödenen</div><strong className="text-emerald-700">{money0(totalPaid(payCust))}</strong></div>
              <div className="rounded-lg bg-[#f8faf9] p-2"><div className="text-[#5d6c65]">Kalan</div><strong className="text-red-700">{money0(remaining(payCust, payCustAnimal))}</strong></div>
            </div>
            <input name="amount" type="number" min="0.01" step="0.01" required placeholder="Tutar (₺)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <select name="method" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm">{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}</select>
            <input name="description" placeholder="Açıklama (opsiyonel)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <label className="flex items-center gap-2 text-xs"><input name="sendSms" type="checkbox" className="accent-emerald-700" /> Müşteriye SMS bildirimi gönder (simülasyon)</label>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setPayModalCustId(null)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">İptal</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Ödemeyi Kaydet</button></div>
          </form>
        </div>
      )}

      {/* Cost Modal */}
      {costAnimal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setCostModalAnimalId(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const k = fd.get("kind") as CostKind;
            const amt = Number(fd.get("amount")) || 0;
            const desc = String(fd.get("description") ?? "");
            if (amt <= 0) return;
            if (dataSource === "supabase") {
              const res = await dbAddAnimalCost(state.activeBusinessId, costAnimal.id, k, amt, desc);
              if (!res.ok) return notify(res.error ?? "Masraf kaydedilemedi");
              await refreshFromSupabase();
            } else {
              updateState((p) => ({ ...p, animals: p.animals.map((a) => (a.id === costAnimal.id ? { ...a, [k]: [...a[k], { amount: amt, description: desc, createdAt: Date.now() }] } : a)) }));
            }
            setCostModalAnimalId(null);
            notify("Masraf eklendi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">Masraf gir — {costAnimal.animalNumber}</h2>
            <select name="kind" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm">{COST_KEYS.map((k) => <option key={k} value={k}>{COST_LABELS[k]}</option>)}</select>
            <input name="amount" type="number" min="0.01" step="0.01" required placeholder="Tutar (₺)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <input name="description" placeholder="Açıklama" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setCostModalAnimalId(null)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">Vazgeç</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Kaydet</button></div>
          </form>
        </div>
      )}

      {/* Ekip Başı Modal */}
      {ekipAnimal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEkipModalAnimalId(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-2" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold mb-2">Ekip Başı — Küpe {ekipAnimal.animalNumber}</h2>
            {animalShareholders(state.customers, ekipAnimal.animalNumber).map((c) => (
              <div key={c.id} className="flex justify-between items-center py-2 border-b last:border-b-0">
                <div><div className="font-semibold text-sm">{fullName(c)}</div><div className="text-xs text-[#5d6c65]">{c.purchasedShareCount}/{ekipAnimal.shareCount} hisse</div></div>
                <button onClick={async () => { if (dataSource === "supabase") { const res = await dbPatchAnimal(state.activeBusinessId, ekipAnimal.id, { ekip_basi_customer_id: c.id }); if (!res.ok) return notify(res.error ?? "Güncellenemedi"); } updateState((p) => ({ ...p, animals: p.animals.map((a) => (a.id === ekipAnimal.id ? { ...a, ekipBasiCustomerId: c.id } : a)) })); setEkipModalAnimalId(null); notify("Ekip başı güncellendi"); }} className={`rounded-md px-2.5 py-1 text-xs font-semibold ${ekipAnimal.ekipBasiCustomerId === c.id ? "bg-emerald-700 text-white" : "border border-[#cbd5d0]"}`}>{ekipAnimal.ekipBasiCustomerId === c.id ? "Seçili" : "Seç"}</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Supplier Modal */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSupplierModalOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const name = String(fd.get("name") ?? "").trim();
            const phone = String(fd.get("phone") ?? "").trim();
            if (!name) return;
            if (dataSource === "supabase") {
              const res = await dbCreateSupplier(state.activeBusinessId, name, phone);
              if (!res.ok || !res.data) return notify(res.error ?? "Tedarikçi eklenemedi");
              updateState((p) => ({ ...p, suppliers: [...p.suppliers, res.data!] }));
            } else {
              updateState((p) => ({ ...p, suppliers: [...p.suppliers, { id: uid("s"), name, phone }] }));
            }
            setSupplierModalOpen(false);
            notify("Tedarikçi eklendi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">Yeni tedarikçi</h2>
            <input name="name" required placeholder="Ad" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <input name="phone" placeholder="Telefon (isteğe bağlı)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setSupplierModalOpen(false)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">İptal</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Kaydet</button></div>
          </form>
        </div>
      )}

      {/* Purchase Payment Modal (NO offset) */}
      {payPurchase && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPurchasePayId(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const amt = Number(fd.get("amount")) || 0;
            const method = fd.get("method") as PurchasePaymentMethod;
            const date = String(fd.get("date") ?? "");
            const note = String(fd.get("note") ?? "");
            if (amt <= 0) return;
            if (dataSource === "supabase") {
              const res = await dbAddPurchasePayment(state.activeBusinessId, payPurchase.id, amt, method, date, note);
              if (!res.ok) return notify(res.error ?? "Ödeme kaydedilemedi");
              await refreshFromSupabase();
            } else {
              updateState((p) => ({
                ...p,
                purchases: p.purchases.map((x) =>
                  x.id === payPurchase.id
                    ? {
                        ...x,
                        paidAmount: Math.min(x.totalAmount, x.paidAmount + amt),
                        paymentStatus: x.paidAmount + amt >= x.totalAmount ? "paid" : "partial",
                        payments: [...(x.payments ?? []), { amount: amt, method, date, note }],
                      }
                    : x
                ),
              }));
            }
            setPurchasePayId(null);
            notify("Alış ödemesi kaydedildi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">+ Ödeme ekle</h2>
            <div className="text-xs text-[#5d6c65]">Kalan borç: <strong className="text-red-700">{money0(Math.max(0, payPurchase.totalAmount - payPurchase.paidAmount))}</strong></div>
            <input name="amount" type="number" min="0.01" max={Math.max(0, payPurchase.totalAmount - payPurchase.paidAmount)} step="0.01" defaultValue={Math.max(0, payPurchase.totalAmount - payPurchase.paidAmount)} required className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <select name="method" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="cash">Nakit</option><option value="transfer">Havale</option><option value="visa">Kredi Kartı</option></select>
            <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <input name="note" placeholder="Not (isteğe bağlı)" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setPurchasePayId(null)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">İptal</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Ödemeyi kaydet</button></div>
          </form>
        </div>
      )}

      {/* Edit Purchase Modal */}
      {editPurchase && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditPurchaseId(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const patch = {
              supplierId: String(fd.get("supplierId") ?? ""),
              date: String(fd.get("date") ?? editPurchase.date),
              dueDate: String(fd.get("dueDate") ?? ""),
              note: String(fd.get("note") ?? ""),
            };
            if (dataSource === "supabase") {
              const res = await dbUpdatePurchase(state.activeBusinessId, editPurchase.id, patch);
              if (!res.ok) return notify(res.error ?? "Alış güncellenemedi");
              await refreshFromSupabase();
            } else {
              updateState((p) => ({
                ...p,
                purchases: p.purchases.map((x) => (x.id === editPurchase.id ? { ...x, ...patch } : x)),
              }));
            }
            setEditPurchaseId(null);
            notify("Alış kaydı güncellendi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">Alışı Düzenle</h2>
            <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Tedarikçi</label><select name="supplierId" defaultValue={editPurchase.supplierId} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm"><option value="">Seçilmedi</option>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Alış Tarihi</label><input name="date" type="date" defaultValue={editPurchase.date} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
            <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Vade Tarihi</label><input name="dueDate" type="date" defaultValue={editPurchase.dueDate} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
            <div><label className="block text-xs font-semibold text-[#5d6c65] mb-1">Not</label><input name="note" defaultValue={editPurchase.note} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" /></div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditPurchaseId(null)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">İptal</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Kaydet</button></div>
          </form>
        </div>
      )}

      {/* Queue Settings Modal */}
      {queueSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setQueueSettingsOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const next = { startTime: String(fd.get("startTime") || "07:00"), minutesPerAnimal: Math.min(180, Math.max(1, Number(fd.get("minutesPerAnimal")) || 10)) };
            if (dataSource === "supabase") {
              const res = await dbUpdateQueueSettings(state.activeBusinessId, next);
              if (!res.ok) return notify(res.error ?? "Ayar kaydedilemedi");
            }
            updateState((p) => ({ ...p, queueSettings: next }));
            setQueueSettingsOpen(false);
            notify("Kesim ayarları güncellendi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">Kesim Sırası Ayarları</h2>
            <input name="startTime" type="time" defaultValue={state.queueSettings.startTime} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <input name="minutesPerAnimal" type="number" min={1} max={180} defaultValue={state.queueSettings.minutesPerAnimal} className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setQueueSettingsOpen(false)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">İptal</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Kaydet</button></div>
          </form>
        </div>
      )}

      {/* Template Modal */}
      {tplModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setTplModalOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const name = String(fd.get("name") ?? "").trim();
            const text = String(fd.get("text") ?? "");
            if (dataSource === "supabase") {
              const res = await dbCreateSMSTemplate(state.activeBusinessId, name, text);
              if (!res.ok || !res.data) return notify(res.error ?? "Şablon kaydedilemedi");
              updateState((p) => ({ ...p, smsTemplates: [...p.smsTemplates, res.data!] }));
            } else {
              updateState((p) => ({ ...p, smsTemplates: [...p.smsTemplates, { id: uid("tpl"), name, text }] }));
            }
            setTplModalOpen(false);
            notify("Şablon kaydedildi");
          }} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h2 className="font-bold">Yeni Şablon</h2>
            <input name="name" required placeholder="Örn. Kesim hatırlatma" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <textarea name="text" required rows={4} placeholder="Şablon mesajı… Parametre ekleyebilirsiniz, örn. Sayın {tam_ad}, …" className="w-full rounded-lg border border-[#cbd5d0] px-3 py-2 text-sm" />
            <div className="text-xs text-[#5d6c65]">Parametreler şablona kaydedildiği gibi saklanır ve gönderim sırasında her alıcının verisiyle doldurulur.</div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setTplModalOpen(false)} className="rounded-lg border border-[#cbd5d0] px-3 py-1.5 text-xs font-semibold">Vazgeç</button><button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Kaydet</button></div>
          </form>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto z-50 rounded-xl bg-[#102018] text-white px-4 py-2.5 text-sm shadow-lg text-center sm:text-left">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
