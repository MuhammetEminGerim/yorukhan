import { createClient } from "./client";
import type {
  Animal,
  CostKind,
  Customer,
  MemberRole,
  PaymentMethod,
  ProcessingStatus,
  PurchasePayStatus,
  PurchasePaymentMethod,
  QueueSettings,
  SMSHistoryEntry,
  SMSTemplate,
  Supplier,
} from "../types";

export interface MutationResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

function db() {
  const client = createClient();
  if (!client) throw new Error("Supabase yapılandırılmamış.");
  return client;
}

function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e !== null && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return "Veritabanı işlemi başarısız.";
}

export async function dbAddGroup(businessId: string, name: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("animal_groups")
      .upsert({ business_id: businessId, name: name.trim() }, { onConflict: "business_id,name" });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbCreateAnimalWithOptionalPurchase(
  businessId: string,
  animal: Animal,
  purchase?: {
    date: string;
    supplierId: string;
    payStatus: PurchasePayStatus;
    partialPaid: number;
    dueDate: string;
    note: string;
  }
): Promise<MutationResult<{ animalId: string; purchaseId: string | null }>> {
  try {
    const supabase = db();
    let purchaseId: string | null = null;

    if (purchase && animal.purchasePrice > 0) {
      const { data: pRow, error: pErr } = await supabase
        .from("purchases")
        .insert({
          business_id: businessId,
          supplier_id: purchase.supplierId || null,
          purchase_date: purchase.date || new Date().toISOString().slice(0, 10),
          due_date: purchase.dueDate || null,
          total_amount: animal.purchasePrice,
          payment_status: purchase.payStatus,
          note: purchase.note || `Tekil alış (${animal.animalNumber})`,
        })
        .select("id")
        .single();
      if (pErr) throw pErr;
      purchaseId = pRow.id as string;

      const initPaid =
        purchase.payStatus === "paid"
          ? animal.purchasePrice
          : purchase.payStatus === "partial"
            ? Math.min(animal.purchasePrice, Math.max(0, purchase.partialPaid))
            : 0;
      if (initPaid > 0) {
        const { error: ppErr } = await supabase.from("purchase_payments").insert({
          business_id: businessId,
          purchase_id: purchaseId,
          amount: initPaid,
          method: "cash",
          payment_date: purchase.date || new Date().toISOString().slice(0, 10),
          note: purchase.payStatus === "paid" ? "Peşin ödeme" : "İlk kısmi ödeme",
        });
        if (ppErr) throw ppErr;
      }
    }

    const { data: aRow, error: aErr } = await supabase
      .from("animals")
      .insert({
        business_id: businessId,
        purchase_id: purchaseId,
        animal_number: animal.animalNumber,
        is_small_breed: animal.isSmallBreed,
        sex: animal.sex,
        breed: animal.breed,
        group_name: animal.group,
        weight_kg: animal.weight,
        purchase_price: animal.purchasePrice,
        purchase_note: animal.purchaseNote,
        sale_price: animal.salePrice,
        is_joint_owned: animal.isJointOwned,
        share_count: animal.shareCount,
        partner_count: animal.partnerCount,
        is_sold: animal.isSold,
        is_closed: animal.isClosed,
        is_offset_flag: animal.isOffsetFlag,
        processing_status: animal.processingStatus,
        queue_index: animal.queueIndex,
      })
      .select("id")
      .single();
    if (aErr) throw aErr;
    const animalId = aRow.id as string;

    const costRows = (["vetCost", "foodCost", "strawCost", "otherCost"] as CostKind[]).flatMap((k) =>
      animal[k]
        .filter((r) => r.amount > 0)
        .map((r) => ({
          business_id: businessId,
          animal_id: animalId,
          kind: k,
          amount: r.amount,
          description: r.description ?? "",
        }))
    );
    if (costRows.length > 0) {
      const { error: cErr } = await supabase.from("animal_costs").insert(costRows);
      if (cErr) throw cErr;
    }

    return { ok: true, data: { animalId, purchaseId } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdateAnimal(
  businessId: string,
  animal: Animal
): Promise<MutationResult> {
  try {
    const supabase = db();
    const { error } = await supabase
      .from("animals")
      .update({
        animal_number: animal.animalNumber,
        is_small_breed: animal.isSmallBreed,
        sex: animal.sex,
        breed: animal.breed,
        group_name: animal.group,
        weight_kg: animal.weight,
        purchase_price: animal.purchasePrice,
        purchase_note: animal.purchaseNote,
        sale_price: animal.salePrice,
        is_joint_owned: animal.isJointOwned,
        share_count: animal.shareCount,
        partner_count: animal.partnerCount,
        is_sold: animal.isSold,
        is_closed: animal.isClosed,
        is_offset_flag: animal.isOffsetFlag,
        ekip_basi_customer_id: animal.ekipBasiCustomerId,
        processing_status: animal.processingStatus,
        queue_index: animal.queueIndex,
      })
      .eq("id", animal.id)
      .eq("business_id", businessId);
    if (error) throw error;

    // Replace cost items cleanly to keep draft edits in sync
    const { error: delErr } = await supabase
      .from("animal_costs")
      .delete()
      .eq("animal_id", animal.id)
      .eq("business_id", businessId);
    if (delErr) throw delErr;

    const costRows = (["vetCost", "foodCost", "strawCost", "otherCost"] as CostKind[]).flatMap((k) =>
      animal[k]
        .filter((r) => r.amount > 0)
        .map((r) => ({
          business_id: businessId,
          animal_id: animal.id,
          kind: k,
          amount: r.amount,
          description: r.description ?? "",
        }))
    );
    if (costRows.length > 0) {
      const { error: insErr } = await supabase.from("animal_costs").insert(costRows);
      if (insErr) throw insErr;
    }

    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbPatchAnimal(
  businessId: string,
  animalId: string,
  patch: Partial<{
    is_sold: boolean;
    is_closed: boolean;
    processing_status: ProcessingStatus;
    queue_index: number | null;
    ekip_basi_customer_id: string | null;
  }>
): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("animals")
      .update(patch)
      .eq("id", animalId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbClearQueue(businessId: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("animals")
      .update({ queue_index: null })
      .eq("business_id", businessId)
      .not("queue_index", "is", null);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbDeleteAnimal(businessId: string, animalId: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("animals")
      .delete()
      .eq("id", animalId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbAddAnimalCost(
  businessId: string,
  animalId: string,
  kind: CostKind,
  amount: number,
  description: string
): Promise<MutationResult<{ id: string }>> {
  try {
    const { data, error } = await db()
      .from("animal_costs")
      .insert({ business_id: businessId, animal_id: animalId, kind, amount, description })
      .select("id")
      .single();
    if (error) throw error;
    return { ok: true, data: { id: data.id as string } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbBulkCreateAnimals(
  businessId: string,
  animals: Animal[],
  purchase: {
    date: string;
    supplierId: string;
    totalAmount: number;
    paidAmount: number;
    payStatus: PurchasePayStatus;
    dueDate: string;
    note: string;
  }
): Promise<MutationResult<{ purchaseId: string; animalIds: string[] }>> {
  try {
    const supabase = db();
    const { data: pRow, error: pErr } = await supabase
      .from("purchases")
      .insert({
        business_id: businessId,
        supplier_id: purchase.supplierId || null,
        purchase_date: purchase.date || new Date().toISOString().slice(0, 10),
        due_date: purchase.dueDate || null,
        total_amount: purchase.totalAmount,
        payment_status: purchase.payStatus,
        note: purchase.note,
      })
      .select("id")
      .single();
    if (pErr) throw pErr;
    const purchaseId = pRow.id as string;

    if (purchase.paidAmount > 0) {
      const { error: ppErr } = await supabase.from("purchase_payments").insert({
        business_id: businessId,
        purchase_id: purchaseId,
        amount: purchase.paidAmount,
        method: "cash",
        payment_date: purchase.date || new Date().toISOString().slice(0, 10),
        note: purchase.payStatus === "paid" ? "Peşin ödeme" : "İlk kısmi ödeme",
      });
      if (ppErr) throw ppErr;
    }

    const { data: aRows, error: aErr } = await supabase
      .from("animals")
      .insert(
        animals.map((a) => ({
          business_id: businessId,
          purchase_id: purchaseId,
          animal_number: a.animalNumber,
          is_small_breed: a.isSmallBreed,
          sex: a.sex,
          breed: a.breed,
          group_name: a.group,
          weight_kg: a.weight,
          purchase_price: a.purchasePrice,
          purchase_note: a.purchaseNote,
          sale_price: a.salePrice,
          is_joint_owned: a.isJointOwned,
          share_count: a.shareCount,
          partner_count: a.partnerCount,
          is_sold: false,
          is_closed: false,
          is_offset_flag: false,
          processing_status: "bekliyor",
        }))
      )
      .select("id");
    if (aErr) throw aErr;
    return {
      ok: true,
      data: { purchaseId, animalIds: (aRows ?? []).map((r) => r.id as string) },
    };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbSaveCustomer(
  businessId: string,
  customer: Customer,
  animalId: string | null,
  isEdit: boolean
): Promise<MutationResult<{ customerId: string }>> {
  try {
    const supabase = db();
    let customerId = customer.id;
    if (isEdit) {
      const { error } = await supabase
        .from("customers")
        .update({
          animal_id: animalId,
          first_name: customer.firstName,
          last_name: customer.lastName,
          phone_number: customer.phoneNumber,
          purchased_share_count: customer.purchasedShareCount,
        })
        .eq("id", customer.id)
        .eq("business_id", businessId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase
        .from("customers")
        .insert({
          business_id: businessId,
          animal_id: animalId,
          first_name: customer.firstName,
          last_name: customer.lastName,
          phone_number: customer.phoneNumber,
          purchased_share_count: customer.purchasedShareCount,
        })
        .select("id")
        .single();
      if (error) throw error;
      customerId = data.id as string;
    }

    // Sync customer_shares (DB UNIQUE(animal_id, share_number) enforces concurrency safety)
    const { error: delShErr } = await supabase
      .from("customer_shares")
      .delete()
      .eq("customer_id", customerId)
      .eq("business_id", businessId);
    if (delShErr) throw delShErr;

    if (animalId && customer.shareNumbers.length > 0) {
      const { error: insShErr } = await supabase.from("customer_shares").insert(
        customer.shareNumbers.map((sn) => ({
          business_id: businessId,
          animal_id: animalId,
          customer_id: customerId,
          share_number: sn,
        }))
      );
      if (insShErr) throw insShErr;
    }

    // Sync customer_payments on edit/create from form draft
    const { error: delPayErr } = await supabase
      .from("customer_payments")
      .delete()
      .eq("customer_id", customerId)
      .eq("business_id", businessId);
    if (delPayErr) throw delPayErr;

    const payRows = (["cash", "transfer", "visa", "offset"] as PaymentMethod[]).flatMap((m) =>
      customer.paymentsAndMethods[m]
        .filter((r) => r.amount > 0)
        .map((r) => ({
          business_id: businessId,
          customer_id: customerId,
          amount: r.amount,
          method: m,
          description: r.description ?? "",
        }))
    );
    if (payRows.length > 0) {
      const { error: insPayErr } = await supabase.from("customer_payments").insert(payRows);
      if (insPayErr) throw insPayErr;
    }

    return { ok: true, data: { customerId } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbDeleteCustomer(businessId: string, customerId: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("customers")
      .delete()
      .eq("id", customerId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbAddCustomerPayment(
  businessId: string,
  customerId: string,
  method: PaymentMethod,
  amount: number,
  description: string
): Promise<MutationResult<{ id: string }>> {
  try {
    const { data, error } = await db()
      .from("customer_payments")
      .insert({ business_id: businessId, customer_id: customerId, method, amount, description })
      .select("id")
      .single();
    if (error) throw error;
    return { ok: true, data: { id: data.id as string } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbCreateSupplier(
  businessId: string,
  name: string,
  phone: string
): Promise<MutationResult<Supplier>> {
  try {
    const { data, error } = await db()
      .from("suppliers")
      .insert({ business_id: businessId, name, phone })
      .select("id, name, phone")
      .single();
    if (error) throw error;
    return { ok: true, data: { id: data.id as string, name: data.name, phone: data.phone ?? "" } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbDeleteSupplier(businessId: string, supplierId: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("suppliers")
      .delete()
      .eq("id", supplierId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbAddPurchasePayment(
  businessId: string,
  purchaseId: string,
  amount: number,
  method: PurchasePaymentMethod,
  date: string,
  note: string
): Promise<MutationResult> {
  try {
    const { error } = await db().from("purchase_payments").insert({
      business_id: businessId,
      purchase_id: purchaseId,
      amount,
      method,
      payment_date: date || new Date().toISOString().slice(0, 10),
      note,
    });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdatePurchase(
  businessId: string,
  purchaseId: string,
  patch: { supplierId: string; date: string; dueDate: string; note: string }
): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("purchases")
      .update({
        supplier_id: patch.supplierId || null,
        purchase_date: patch.date,
        due_date: patch.dueDate || null,
        note: patch.note,
      })
      .eq("id", purchaseId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbDeletePurchase(businessId: string, purchaseId: string): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("purchases")
      .delete()
      .eq("id", purchaseId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbCreateSMSTemplate(
  businessId: string,
  name: string,
  text: string
): Promise<MutationResult<SMSTemplate>> {
  try {
    const { data, error } = await db()
      .from("sms_templates")
      .insert({ business_id: businessId, name, body: text })
      .select("id, name, body")
      .single();
    if (error) throw error;
    return { ok: true, data: { id: data.id as string, name: data.name, text: data.body } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbLogSMS(
  businessId: string,
  entry: Omit<SMSHistoryEntry, "id" | "at">,
  newBalance: number
): Promise<MutationResult> {
  try {
    const supabase = db();
    const { error: logErr } = await supabase.from("sms_logs").insert({
      business_id: businessId,
      recipients_count: entry.recipients,
      credits_used: entry.credits,
      template_body: entry.templateText,
      preview_text: entry.preview,
      status: "simulated",
    });
    if (logErr) throw logErr;
    const { error: bizErr } = await supabase
      .from("businesses")
      .update({ sms_balance: Math.max(0, newBalance) })
      .eq("id", businessId);
    if (bizErr) throw bizErr;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdateBusiness(
  businessId: string,
  patch: Partial<{
    name: string;
    phone: string;
    tax_no: string;
    city: string;
    district: string;
    address: string;
    tv_code: string;
    kurban_date: string;
    queue_start_time: string;
    queue_minutes_per_animal: number;
  }>
): Promise<MutationResult> {
  try {
    const { error } = await db().from("businesses").update(patch).eq("id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdateQueueSettings(
  businessId: string,
  settings: QueueSettings
): Promise<MutationResult> {
  return dbUpdateBusiness(businessId, {
    queue_start_time: settings.startTime,
    queue_minutes_per_animal: settings.minutesPerAnimal,
  });
}

export async function dbCreateBusiness(info: {
  name: string;
  city: string;
  district: string;
  phone: string;
}): Promise<MutationResult<{ businessId: string; code: string; tvCode: string }>> {
  try {
    const supabase = db();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Oturum bulunamadı.");
    const code = `KC-${Math.floor(1000 + Math.random() * 8999)}`;
    const tvCode = `TV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
    const { data: biz, error: bizErr } = await supabase
      .from("businesses")
      .insert({
        name: info.name,
        code,
        tv_code: tvCode,
        city: info.city,
        district: info.district,
        phone: info.phone,
        sms_balance: 100,
      })
      .select("id")
      .single();
    if (bizErr) throw bizErr;
    const { error: memErr } = await supabase.from("business_members").insert({
      business_id: biz.id,
      user_id: user.id,
      contact: user.email ?? "",
      role: "admin",
      status: "active",
    });
    if (memErr) throw memErr;
    await supabase.from("profiles").upsert({
      id: user.id,
      email: user.email ?? "",
      first_name: String(user.user_metadata?.first_name ?? ""),
      last_name: String(user.user_metadata?.last_name ?? ""),
      updated_at: new Date().toISOString(),
    });
    return { ok: true, data: { businessId: biz.id as string, code, tvCode } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbDeleteBusiness(businessId: string): Promise<MutationResult> {
  try {
    const { error } = await db().from("businesses").delete().eq("id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdateProfile(profile: {
  firstName: string;
  lastName: string;
  email: string;
}): Promise<MutationResult> {
  try {
    const supabase = db();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Oturum bulunamadı.");
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      first_name: profile.firstName,
      last_name: profile.lastName,
      email: profile.email,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbInviteTeamMember(
  businessId: string,
  contact: string,
  role: MemberRole
): Promise<MutationResult<{ id: string }>> {
  try {
    const { data, error } = await db()
      .from("business_members")
      .insert({
        business_id: businessId,
        contact,
        role: role === "Yönetici" ? "admin" : "member",
        status: "invited",
      })
      .select("id")
      .single();
    if (error) throw error;
    return { ok: true, data: { id: data.id as string } };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbUpdateTeamRole(
  businessId: string,
  memberId: string,
  role: MemberRole
): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("business_members")
      .update({ role: role === "Yönetici" ? "admin" : "member" })
      .eq("id", memberId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function dbRemoveTeamMember(
  businessId: string,
  memberId: string
): Promise<MutationResult> {
  try {
    const { error } = await db()
      .from("business_members")
      .delete()
      .eq("id", memberId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}
