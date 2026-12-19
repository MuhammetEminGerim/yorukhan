import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Animal,
  AmountEntry,
  AppState,
  BusinessInfo,
  CostKind,
  Customer,
  PaymentMethod,
  Purchase,
  PurchasePayment,
  SMSHistoryEntry,
  SMSTemplate,
  Supplier,
  TeamMember,
} from "../types";

export function getServerTimestampMs(): number {
  return Date.now();
}

/**
 * Shared loader usable from both Server Components (via createServerSupabase)
 * and Client Components (via createClient). Runs strictly under RLS.
 */
export async function loadSupabaseStateWithClient(
  supabase: SupabaseClient,
  preferredBusinessId?: string
): Promise<AppState | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships, error: memErr } = await supabase
    .from("business_members")
    .select("business_id, role, status")
    .eq("user_id", user.id)
    .eq("status", "active");

  if (memErr) {
    console.error("[loadSupabaseState] business_members error:", memErr.message);
    return null;
  }
  if (!memberships || memberships.length === 0) return null;

  const bizIds = memberships.map((m) => m.business_id);
  const { data: businessesRows, error: bizErr } = await supabase
    .from("businesses")
    .select("*")
    .in("id", bizIds)
    .order("created_at", { ascending: true });

  if (bizErr) {
    console.error("[loadSupabaseState] businesses error:", bizErr.message);
    return null;
  }
  if (!businessesRows || businessesRows.length === 0) return null;

  const activeBiz =
    businessesRows.find((b) => b.id === preferredBusinessId) ?? businessesRows[0];
  const bid = activeBiz.id as string;

  const [
    profileRes,
    groupsRes,
    suppliersRes,
    purchasesRes,
    purchasePaysRes,
    animalsRes,
    costsRes,
    customersRes,
    sharesRes,
    custPaysRes,
    tplRes,
    smsLogRes,
    teamRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("animal_groups").select("name").eq("business_id", bid).order("name"),
    supabase.from("suppliers").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("purchases").select("*").eq("business_id", bid).order("created_at", { ascending: false }),
    supabase.from("purchase_payments").select("*").eq("business_id", bid).order("created_at", { ascending: false }),
    supabase.from("animals").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("animal_costs").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("customers").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("customer_shares").select("*").eq("business_id", bid).order("share_number"),
    supabase.from("customer_payments").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("sms_templates").select("*").eq("business_id", bid).order("created_at"),
    supabase.from("sms_logs").select("*").eq("business_id", bid).order("created_at", { ascending: false }),
    supabase.from("business_members").select("*").eq("business_id", bid).order("created_at"),
  ]);

  const animalById = new Map<string, string>();
  for (const a of animalsRes.data ?? []) {
    animalById.set(a.id, a.animal_number);
  }

  const costsByAnimal = new Map<string, Record<CostKind, AmountEntry[]>>();
  for (const c of costsRes.data ?? []) {
    const entry: AmountEntry = {
      id: c.id,
      amount: Number(c.amount) || 0,
      description: c.description ?? "",
      createdAt: new Date(c.created_at).getTime(),
    };
    const bucket =
      costsByAnimal.get(c.animal_id) ?? {
        vetCost: [],
        foodCost: [],
        strawCost: [],
        otherCost: [],
      };
    bucket[c.kind as CostKind].push(entry);
    costsByAnimal.set(c.animal_id, bucket);
  }

  const animals: Animal[] = (animalsRes.data ?? []).map((a) => {
    const cb = costsByAnimal.get(a.id) ?? {
      vetCost: [],
      foodCost: [],
      strawCost: [],
      otherCost: [],
    };
    return {
      id: a.id,
      purchaseId: a.purchase_id,
      animalNumber: a.animal_number,
      isSmallBreed: Boolean(a.is_small_breed),
      sex: a.sex,
      breed: a.breed ?? "",
      group: a.group_name ?? "Kurbanlık",
      weight: Number(a.weight_kg) || 0,
      purchasePrice: Number(a.purchase_price) || 0,
      purchaseNote: a.purchase_note ?? "",
      salePrice: Number(a.sale_price) || 0,
      isJointOwned: Boolean(a.is_joint_owned),
      shareCount: Number(a.share_count) || 7,
      partnerCount: Number(a.partner_count) || 0,
      isSold: Boolean(a.is_sold),
      isClosed: Boolean(a.is_closed),
      isOffsetFlag: Boolean(a.is_offset_flag),
      ekipBasiCustomerId: a.ekip_basi_customer_id ?? null,
      processingStatus: a.processing_status,
      queueIndex: a.queue_index ?? null,
      ...cb,
      createdAt: new Date(a.created_at).getTime(),
    };
  });

  const sharesByCust = new Map<string, number[]>();
  for (const s of sharesRes.data ?? []) {
    const arr = sharesByCust.get(s.customer_id) ?? [];
    arr.push(Number(s.share_number));
    sharesByCust.set(s.customer_id, arr);
  }

  const paysByCust = new Map<string, Record<PaymentMethod, AmountEntry[]>>();
  for (const p of custPaysRes.data ?? []) {
    const bucket =
      paysByCust.get(p.customer_id) ?? { cash: [], transfer: [], visa: [], offset: [] };
    bucket[p.method as PaymentMethod].push({
      id: p.id,
      amount: Number(p.amount) || 0,
      description: p.description ?? "",
      createdAt: new Date(p.created_at).getTime(),
    });
    paysByCust.set(p.customer_id, bucket);
  }

  const customers: Customer[] = (customersRes.data ?? []).map((c) => ({
    id: c.id,
    firstName: c.first_name ?? "",
    lastName: c.last_name ?? "",
    phoneNumber: c.phone_number ?? "",
    purchasedAnimalNumber: c.animal_id ? animalById.get(c.animal_id) ?? null : null,
    purchasedShareCount: Number(c.purchased_share_count) || 1,
    shareNumbers: (sharesByCust.get(c.id) ?? []).sort((x, y) => x - y),
    paymentsAndMethods:
      paysByCust.get(c.id) ?? { cash: [], transfer: [], visa: [], offset: [] },
    createdAt: new Date(c.created_at).getTime(),
  }));

  const ppByPurchase = new Map<string, PurchasePayment[]>();
  const ppSumByPurchase = new Map<string, number>();
  for (const pp of purchasePaysRes.data ?? []) {
    const list = ppByPurchase.get(pp.purchase_id) ?? [];
    list.push({
      id: pp.id,
      amount: Number(pp.amount) || 0,
      method: pp.method,
      date: pp.payment_date,
      note: pp.note ?? "",
    });
    ppByPurchase.set(pp.purchase_id, list);
    ppSumByPurchase.set(pp.purchase_id, (ppSumByPurchase.get(pp.purchase_id) ?? 0) + Number(pp.amount));
  }

  const purchases: Purchase[] = (purchasesRes.data ?? []).map((p) => {
    const linkedNums = animals
      .filter((a) => a.purchaseId === p.id)
      .map((a) => a.animalNumber);
    return {
      id: p.id,
      date: p.purchase_date,
      supplierId: p.supplier_id ?? "",
      animalNumbers: linkedNums,
      totalAmount: Number(p.total_amount) || 0,
      paidAmount: ppSumByPurchase.get(p.id) ?? 0,
      paymentStatus: p.payment_status,
      dueDate: p.due_date ?? "",
      note: p.note ?? "",
      payments: ppByPurchase.get(p.id) ?? [],
    };
  });

  const suppliers: Supplier[] = (suppliersRes.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone ?? "",
  }));

  const smsTemplates: SMSTemplate[] = (tplRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    text: t.body,
  }));

  const smsHistory: SMSHistoryEntry[] = (smsLogRes.data ?? []).map((h) => ({
    id: h.id,
    at: new Date(h.created_at).getTime(),
    recipients: Number(h.recipients_count) || 0,
    credits: Number(h.credits_used) || 0,
    templateText: h.template_body ?? "",
    preview: h.preview_text ?? "",
  }));

  const team: TeamMember[] = (teamRes.data ?? []).map((m) => ({
    id: m.id,
    contact: m.contact,
    role: m.role === "admin" ? "Yönetici" : "Ekip Üyesi",
    status: m.status === "active" ? "Aktif" : "Davet edildi",
  }));

  const business: BusinessInfo = {
    id: activeBiz.id,
    name: activeBiz.name,
    code: activeBiz.code,
    phone: activeBiz.phone ?? "",
    taxNo: activeBiz.tax_no ?? "",
    city: activeBiz.city ?? "",
    district: activeBiz.district ?? "",
    address: activeBiz.address ?? "",
    tvCode: activeBiz.tv_code,
    kurbanDate: activeBiz.kurban_date,
    smsBalance: Number(activeBiz.sms_balance) || 0,
  };

  return {
    business,
    profile: {
      firstName: profileRes.data?.first_name ?? "",
      lastName: profileRes.data?.last_name ?? "",
      email: profileRes.data?.email ?? user.email ?? "",
    },
    groups:
      groupsRes.data && groupsRes.data.length > 0
        ? groupsRes.data.map((g) => g.name)
        : ["Kurbanlık", "Besi", "Damızlık"],
    queueSettings: {
      startTime: activeBiz.queue_start_time ?? "07:00",
      minutesPerAnimal: Number(activeBiz.queue_minutes_per_animal) || 10,
    },
    queueView: "kanban",
    queueShowSide: true,
    siramatik: { layout: "hero", theme: "dark" },
    suppliers,
    purchases,
    animals,
    customers,
    smsTemplates,
    smsHistory,
    team,
    businesses: businessesRows.map((b) => ({ id: b.id, name: b.name })),
    activeBusinessId: bid,
    workspaces: {},
  };
}
