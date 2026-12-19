import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Sanitized public TV endpoint for Sıramatik.
 * PRIVACY CONTRACT: Never returns phone numbers, payments, balances, or costs.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase environment variables are not configured." },
      { status: 503 }
    );
  }

  const { data: biz, error: bizErr } = await admin
    .from("businesses")
    .select("id, name, queue_start_time, queue_minutes_per_animal")
    .eq("tv_code", code)
    .maybeSingle();

  if (bizErr || !biz) {
    return NextResponse.json({ error: "TV kodu bulunamadı." }, { status: 404 });
  }

  const { data: animals } = await admin
    .from("animals")
    .select("id, animal_number, queue_index, processing_status, ekip_basi_customer_id")
    .eq("business_id", biz.id)
    .not("queue_index", "is", null)
    .order("queue_index", { ascending: true });

  const animalIds = (animals ?? []).map((a) => a.id);
  const { data: customers } = animalIds.length
    ? await admin
        .from("customers")
        .select("id, animal_id, first_name, last_name")
        .in("animal_id", animalIds)
    : { data: [] };

  const custByAnimal = new Map<string, { id: string; name: string }[]>();
  for (const c of customers ?? []) {
    if (!c.animal_id) continue;
    const list = custByAnimal.get(c.animal_id) ?? [];
    list.push({ id: c.id, name: `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() });
    custByAnimal.set(c.animal_id, list);
  }

  const queue = (animals ?? []).map((a) => {
    const holders = custByAnimal.get(a.id) ?? [];
    const boss = a.ekip_basi_customer_id
      ? holders.find((h) => h.id === a.ekip_basi_customer_id)?.name ?? null
      : null;
    return {
      animalNumber: a.animal_number,
      queueIndex: a.queue_index,
      processingStatus: a.processing_status,
      shareholders: holders.map((h) => h.name),
      ekipBasiName: boss,
    };
  });

  return NextResponse.json({
    businessName: biz.name,
    startTime: biz.queue_start_time,
    minutesPerAnimal: biz.queue_minutes_per_animal,
    total: queue.length,
    completed: queue.filter((q) => q.processingStatus === "kesildi").length,
    queue,
  });
}
