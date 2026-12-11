-- Applied to the live project (vxkvufcxqhafractrkti) on 2026-12-10/11 via the Supabase MCP as:
--   harden_functions_and_add_purchases, grant_api_access_with_rls, revoke_anon_execute_journal_functions
-- Kept here so a fresh project can be rebuilt. NOTE: live shops.id / journal ids are uuid; the older
-- 20261203000001 file declares text ids and must not be re-run over this database.

-- Whole-shop backup: one JSON snapshot per owner (written by src/services/cloudBackup.ts)
create table if not exists public.ledger_snapshots (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  schema_version int not null default 6,
  updated_at timestamptz not null default now()
);
alter table public.ledger_snapshots enable row level security;
create policy "ledger_snapshots_owner" on public.ledger_snapshots
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create table if not exists public.purchases (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  date date not null,
  supplier_name text not null,
  supplier_phone text,
  bill_number text,
  lines jsonb not null default '[]'::jsonb,
  total_paisa bigint not null default 0,
  paid_paisa bigint not null default 0,
  payable_paisa bigint not null default 0,
  payment_method text not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists public.supplier_payments (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  supplier_name text not null,
  amount_paisa bigint not null check (amount_paisa > 0),
  date date not null,
  note text,
  created_at timestamptz not null default now()
);
alter table public.purchases enable row level security;
alter table public.supplier_payments enable row level security;
create policy "purchases_shop_owner" on public.purchases for all to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
create policy "supplier_payments_shop_owner" on public.supplier_payments for all to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

-- API access: this project does not auto-grant table privileges, so signed-in owners get DML (RLS limits rows),
-- anonymous visitors get nothing.
grant select, insert, update, delete on
  public.shops, public.customers, public.accounts, public.journal_entries, public.journal_lines,
  public.purchases, public.supplier_payments, public.ledger_snapshots to authenticated;
grant all on
  public.shops, public.customers, public.accounts, public.journal_entries, public.journal_lines,
  public.purchases, public.supplier_payments, public.ledger_snapshots to service_role;
revoke all on
  public.shops, public.customers, public.accounts, public.journal_entries, public.journal_lines,
  public.purchases, public.supplier_payments, public.ledger_snapshots from anon;

-- Journal RPCs: signed-in only
revoke execute on function public.post_journal_entry(jsonb, jsonb) from public, anon;
revoke execute on function public.reverse_journal_entry(text, text) from public, anon;
revoke execute on function public.reverse_journal_entry(uuid, text) from public, anon;
grant execute on function public.post_journal_entry(jsonb, jsonb) to authenticated;
grant execute on function public.reverse_journal_entry(text, text) to authenticated;
grant execute on function public.reverse_journal_entry(uuid, text) to authenticated;
