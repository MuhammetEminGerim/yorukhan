-- ==============================================================================
-- Kurban Panel — Supabase Postgres Schema, Indexes, Triggers & Strict RLS
-- Run this script in Supabase Dashboard -> SQL Editor (or via supabase CLI).
-- ==============================================================================

-- 1. Extensions & Private Schema (non-exposed helpers for non-recursive RLS)
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 2. Profiles (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  email text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Businesses (Multi-tenant workspace)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  name text not null,
  code text not null unique,
  phone text not null default '',
  tax_no text not null default '',
  city text not null default '',
  district text not null default '',
  address text not null default '',
  tv_code text not null unique,
  kurban_date date not null default '2027-05-16',
  sms_balance integer not null default 0 check (sms_balance >= 0),
  queue_start_time text not null default '07:00',
  queue_minutes_per_animal integer not null default 10 check (queue_minutes_per_animal between 1 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists businesses_created_by_idx on public.businesses (created_by);

-- 4. Business Members (Authorization source of truth — never use user_metadata)
create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  contact text not null,
  role text not null check (role in ('admin', 'member')) default 'member',
  status text not null check (status in ('active', 'invited')) default 'active',
  created_at timestamptz not null default now()
);

create unique index if not exists business_members_biz_user_uidx
  on public.business_members (business_id, user_id)
  where user_id is not null;
create index if not exists business_members_user_id_idx
  on public.business_members (user_id);
create index if not exists business_members_business_id_idx
  on public.business_members (business_id);

-- Private non-recursive RLS helper functions (not exposed by PostgREST)
create or replace function private.is_business_member(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = bid
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.is_business_admin(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = bid
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
      and m.status = 'active'
  );
$$;

create or replace function private.is_business_creator(bid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = bid
      and b.created_by = (select auth.uid())
  );
$$;

revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.is_business_admin(uuid) from public, anon;
revoke all on function private.is_business_creator(uuid) from public, anon;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_admin(uuid) to authenticated;
grant execute on function private.is_business_creator(uuid) to authenticated;

-- 5. Animal Groups
create table if not exists public.animal_groups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);

-- 6. Suppliers
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  phone text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists suppliers_business_id_idx on public.suppliers (business_id);

-- 7. Purchases (ON DELETE RESTRICT on supplier -> "Alışı olan tedarikçi silinemez.")
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  supplier_id uuid references public.suppliers (id) on delete restrict,
  purchase_date date not null default current_date,
  due_date date,
  total_amount numeric(14, 2) not null default 0 check (total_amount >= 0),
  payment_status text not null check (payment_status in ('paid', 'partial', 'credit')) default 'paid',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists purchases_business_id_idx on public.purchases (business_id);
create index if not exists purchases_supplier_id_idx on public.purchases (supplier_id);

-- 8. Purchase Payments (NO 'offset' method — verified on original site)
create table if not exists public.purchase_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'transfer', 'visa')),
  payment_date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists purchase_payments_business_id_idx on public.purchase_payments (business_id);
create index if not exists purchase_payments_purchase_id_idx on public.purchase_payments (purchase_id);

-- 9. Animals
create table if not exists public.animals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  purchase_id uuid references public.purchases (id) on delete set null,
  animal_number text not null,
  is_small_breed boolean not null default false,
  sex text not null check (sex in ('erkek', 'disi', 'karisik')) default 'erkek',
  breed text not null default '',
  group_name text not null default 'Kurbanlık',
  weight_kg numeric(10, 2) not null default 0 check (weight_kg >= 0),
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  purchase_note text not null default '',
  sale_price numeric(14, 2) not null default 0 check (sale_price >= 0),
  is_joint_owned boolean not null default true,
  share_count integer not null default 7 check (share_count between 1 and 20),
  partner_count integer not null default 0 check (partner_count >= 0),
  is_sold boolean not null default false,
  is_closed boolean not null default false,
  is_offset_flag boolean not null default false,
  ekip_basi_customer_id uuid,
  processing_status text not null check (processing_status in ('bekliyor', 'hazirlaniyor', 'kesimde', 'kesildi')) default 'bekliyor',
  queue_index integer,
  created_at timestamptz not null default now(),
  unique (business_id, animal_number)
);
create index if not exists animals_business_id_idx on public.animals (business_id);
create index if not exists animals_purchase_id_idx on public.animals (purchase_id);
create index if not exists animals_queue_idx on public.animals (business_id, queue_index) where queue_index is not null;

-- 10. Animal Costs (Veteriner, Yem, Saman, Diğer)
create table if not exists public.animal_costs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  animal_id uuid not null references public.animals (id) on delete cascade,
  kind text not null check (kind in ('vetCost', 'foodCost', 'strawCost', 'otherCost')),
  amount numeric(14, 2) not null check (amount > 0),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists animal_costs_business_id_idx on public.animal_costs (business_id);
create index if not exists animal_costs_animal_id_idx on public.animal_costs (animal_id);

-- 11. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  animal_id uuid references public.animals (id) on delete set null,
  first_name text not null,
  last_name text not null default '',
  phone_number text not null default '',
  purchased_share_count integer not null default 1 check (purchased_share_count >= 1),
  created_at timestamptz not null default now()
);
create index if not exists customers_business_id_idx on public.customers (business_id);
create index if not exists customers_animal_id_idx on public.customers (animal_id);

alter table public.animals
  drop constraint if exists animals_ekip_basi_fk;
alter table public.animals
  add constraint animals_ekip_basi_fk
  foreign key (ekip_basi_customer_id) references public.customers (id) on delete set null;

-- 12. Customer Shares (DB-level uniqueness prevents double-selling the same share!)
create table if not exists public.customer_shares (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  animal_id uuid not null references public.animals (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  share_number integer not null check (share_number between 1 and 20),
  created_at timestamptz not null default now(),
  unique (animal_id, share_number)
);
create index if not exists customer_shares_business_id_idx on public.customer_shares (business_id);
create index if not exists customer_shares_customer_id_idx on public.customer_shares (customer_id);

-- 13. Customer Payments (Includes 'offset' / Mahsup)
create table if not exists public.customer_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'transfer', 'visa', 'offset')),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists customer_payments_business_id_idx on public.customer_payments (business_id);
create index if not exists customer_payments_customer_id_idx on public.customer_payments (customer_id);

-- 14. SMS Templates & Logs
create table if not exists public.sms_templates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists sms_templates_business_id_idx on public.sms_templates (business_id);

create table if not exists public.sms_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  recipients_count integer not null default 0,
  credits_used integer not null default 0,
  template_body text not null default '',
  preview_text text not null default '',
  status text not null default 'simulated',
  created_at timestamptz not null default now()
);
create index if not exists sms_logs_business_id_idx on public.sms_logs (business_id);

-- 15. Triggers
-- Helper to recompute purchase total_amount and payment_status
create or replace function public.recalc_purchase(pid uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_total numeric(14, 2);
  paid_total numeric(14, 2);
begin
  if pid is null then
    return;
  end if;

  select coalesce(sum(a.purchase_price), 0)
    into new_total
    from public.animals a
    where a.purchase_id = pid;

  select coalesce(sum(pp.amount), 0)
    into paid_total
    from public.purchase_payments pp
    where pp.purchase_id = pid;

  update public.purchases
    set total_amount = new_total,
        payment_status = case
          when paid_total >= new_total and new_total > 0 then 'paid'
          when paid_total > 0 then 'partial'
          else 'credit'
        end
    where id = pid;
end;
$$;

create or replace function public.sync_purchase_total()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.purchase_id is distinct from new.purchase_id then
    perform public.recalc_purchase(old.purchase_id);
  end if;
  perform public.recalc_purchase(coalesce(new.purchase_id, old.purchase_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists animals_sync_purchase_total on public.animals;
create trigger animals_sync_purchase_total
  after insert or update of purchase_price, purchase_id or delete on public.animals
  for each row execute function public.sync_purchase_total();

create or replace function public.sync_purchase_payment_status()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.purchase_id is distinct from new.purchase_id then
    perform public.recalc_purchase(old.purchase_id);
  end if;
  perform public.recalc_purchase(coalesce(new.purchase_id, old.purchase_id));
  return coalesce(new, old);
end;
$$;

drop trigger if exists purchase_payments_sync_status on public.purchase_payments;
create trigger purchase_payments_sync_status
  after insert or update of amount, purchase_id or delete on public.purchase_payments
  for each row execute function public.sync_purchase_payment_status();

-- 16. Row Level Security (Strict tenant isolation on every table in public)
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.animal_groups enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_payments enable row level security;
alter table public.animals enable row level security;
alter table public.animal_costs enable row level security;
alter table public.customers enable row level security;
alter table public.customer_shares enable row level security;
alter table public.customer_payments enable row level security;
alter table public.sms_templates enable row level security;
alter table public.sms_logs enable row level security;

-- Explicit grants for Data API (no grants to anon; RLS enforces row-level access)
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- business_members policies (non-recursive via private helpers)
drop policy if exists "bm_select_own" on public.business_members;
drop policy if exists "bm_insert_self_or_admin" on public.business_members;
drop policy if exists "bm_update_admin" on public.business_members;
drop policy if exists "bm_delete_self_or_admin" on public.business_members;
create policy "bm_select_member" on public.business_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_business_member(business_id)));
create policy "bm_insert_creator_or_admin" on public.business_members
  for insert to authenticated
  with check (
    (user_id = (select auth.uid()) and role = 'admin' and (select private.is_business_creator(business_id)))
    or (select private.is_business_admin(business_id))
  );
create policy "bm_update_admin" on public.business_members
  for update to authenticated
  using ((select private.is_business_admin(business_id)))
  with check ((select private.is_business_admin(business_id)));
create policy "bm_delete_self_or_admin" on public.business_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_business_admin(business_id)));

-- businesses policies (creator can select for INSERT ... RETURNING)
drop policy if exists "biz_select_member" on public.businesses;
drop policy if exists "biz_insert_authenticated" on public.businesses;
drop policy if exists "biz_update_admin" on public.businesses;
drop policy if exists "biz_delete_admin" on public.businesses;
create policy "biz_select_member" on public.businesses
  for select to authenticated
  using (created_by = (select auth.uid()) or (select private.is_business_member(id)));
create policy "biz_insert_authenticated" on public.businesses
  for insert to authenticated
  with check ((select auth.uid()) is not null and created_by = (select auth.uid()));
create policy "biz_update_admin" on public.businesses
  for update to authenticated
  using ((select private.is_business_admin(id)))
  with check ((select private.is_business_admin(id)));
create policy "biz_delete_admin" on public.businesses
  for delete to authenticated
  using ((select private.is_business_admin(id)));

-- Business-scoped child tables
do $$
declare
  tbl text;
  tbls text[] := array[
    'animal_groups',
    'suppliers',
    'purchases',
    'purchase_payments',
    'animals',
    'animal_costs',
    'customers',
    'customer_shares',
    'customer_payments',
    'sms_templates',
    'sms_logs'
  ];
begin
  foreach tbl in array tbls loop
    execute format('drop policy if exists %I on public.%I', tbl || '_sel', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_ins', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_upd', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_del', tbl);
    execute format($f$
      create policy %I on public.%I for select to authenticated
        using ((select private.is_business_member(business_id)));
      create policy %I on public.%I for insert to authenticated
        with check ((select private.is_business_member(business_id)));
      create policy %I on public.%I for update to authenticated
        using ((select private.is_business_member(business_id)))
        with check ((select private.is_business_member(business_id)));
      create policy %I on public.%I for delete to authenticated
        using ((select private.is_business_member(business_id)));
    $f$,
      tbl || '_sel', tbl,
      tbl || '_ins', tbl,
      tbl || '_upd', tbl,
      tbl || '_del', tbl
    );
  end loop;
end $$;

-- 17. Enable Realtime on animals for live Sıramatik TV updates (idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'animals'
  ) then
    alter publication supabase_realtime add table public.animals;
  end if;
end $$;
