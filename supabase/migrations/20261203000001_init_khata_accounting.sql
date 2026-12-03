-- Khata Manager — Schema v6 (Accounting + Multi-Shop + Cloud Sync)
-- Idempotent migration for Supabase Postgres

create table if not exists public.shops (
  id text primary key,
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  profile jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  code text not null,
  name_en text not null,
  name_ur text not null,
  type text not null check (type in ('asset', 'liability', 'equity', 'income', 'expense')),
  is_system boolean not null default false,
  is_archived boolean not null default false
);

create table if not exists public.journal_entries (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  entry_date date not null,
  status text not null check (status in ('draft', 'posted')),
  source_type text not null,
  source_id text,
  customer_id text,
  payment_method text not null,
  memo text default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.journal_lines (
  id text primary key,
  entry_id text not null references public.journal_entries(id) on delete cascade,
  account_id text not null references public.accounts(id),
  debit_paisa bigint not null default 0 check (debit_paisa >= 0),
  credit_paisa bigint not null default 0 check (credit_paisa >= 0)
);

create table if not exists public.purchases (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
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
  shop_id text not null references public.shops(id) on delete cascade,
  supplier_name text not null,
  amount_paisa bigint not null check (amount_paisa > 0),
  date date not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.shops enable row level security;
alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.purchases enable row level security;
alter table public.supplier_payments enable row level security;

create policy "shops_owner_all" on public.shops
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "accounts_shop_owner" on public.accounts
  for all using (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid())
  );

create policy "journal_entries_shop_owner" on public.journal_entries
  for all using (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid())
  );

create policy "journal_lines_shop_owner" on public.journal_lines
  for all using (
    exists (
      select 1 from public.journal_entries je
      join public.shops s on s.id = je.shop_id
      where je.id = entry_id and s.owner_id = auth.uid()
    )
  );

create policy "purchases_shop_owner" on public.purchases
  for all using (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid())
  );

create policy "supplier_payments_shop_owner" on public.supplier_payments
  for all using (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid())
  );

create or replace function public.post_journal_entry(p_entry jsonb, p_lines jsonb)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_debit bigint := 0;
  v_credit bigint := 0;
  v_line jsonb;
begin
  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := v_debit + coalesce((v_line->>'debit_paisa')::bigint, 0);
    v_credit := v_credit + coalesce((v_line->>'credit_paisa')::bigint, 0);
  end loop;
  if v_debit <> v_credit or v_debit <= 0 then
    raise exception 'Journal entry is not balanced (debit=% credit=%)', v_debit, v_credit;
  end if;

  insert into public.journal_entries (
    id, shop_id, entry_date, status, source_type, source_id, customer_id, payment_method, memo, created_by
  ) values (
    p_entry->>'id',
    p_entry->>'shop_id',
    (p_entry->>'entry_date')::date,
    coalesce(p_entry->>'status', 'posted'),
    p_entry->>'source_type',
    p_entry->>'source_id',
    p_entry->>'customer_id',
    coalesce(p_entry->>'payment_method', 'cash'),
    coalesce(p_entry->>'memo', ''),
    auth.uid()
  ) on conflict (id) do update set
    status = excluded.status,
    memo = excluded.memo,
    updated_at = now();

  delete from public.journal_lines where entry_id = p_entry->>'id';
  insert into public.journal_lines (id, entry_id, account_id, debit_paisa, credit_paisa)
  select
    l->>'id',
    p_entry->>'id',
    l->>'account_id',
    coalesce((l->>'debit_paisa')::bigint, 0),
    coalesce((l->>'credit_paisa')::bigint, 0)
  from jsonb_array_elements(p_lines) l;

  return p_entry;
end;
$$;

create or replace function public.reverse_journal_entry(p_original_entry_id text, p_memo text default 'Reversal')
returns text
language plpgsql
security invoker
as $$
declare
  v_rev_id text := 'rev_' || p_original_entry_id;
begin
  insert into public.journal_entries (
    id, shop_id, entry_date, status, source_type, source_id, customer_id, payment_method, memo, created_by
  )
  select
    v_rev_id, shop_id, current_date, 'posted', 'adjustment', p_original_entry_id, customer_id, payment_method, p_memo, auth.uid()
  from public.journal_entries where id = p_original_entry_id
  on conflict (id) do nothing;

  insert into public.journal_lines (id, entry_id, account_id, debit_paisa, credit_paisa)
  select id || '_rev', v_rev_id, account_id, credit_paisa, debit_paisa
  from public.journal_lines where entry_id = p_original_entry_id
  on conflict (id) do nothing;

  return v_rev_id;
end;
$$;
