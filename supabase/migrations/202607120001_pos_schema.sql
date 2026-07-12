create extension if not exists pgcrypto;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tax_id text,
  currency char(3) not null default 'THB',
  tax_rate numeric(5,4) not null default 0.0700 check (tax_rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  code text not null,
  name text not null,
  address text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (shop_id, code)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  display_name text not null,
  role text not null default 'cashier' check (role in ('owner','manager','cashier','stock')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  unique (shop_id, name)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  sku text not null,
  barcode text,
  name text not null,
  price numeric(12,2) not null check (price >= 0),
  cost numeric(12,2) not null default 0 check (cost >= 0),
  icon text not null default '📦',
  tone text not null default 'product',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, sku),
  unique (shop_id, barcode)
);

create table public.inventory (
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  low_stock_at integer not null default 5 check (low_stock_at >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, product_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  branch_id uuid not null references public.branches(id),
  receipt_no text not null,
  cashier_id uuid references public.profiles(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'completed' check (status in ('held','completed','voided','refunded')),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  tax numeric(12,2) not null check (tax >= 0),
  total numeric(12,2) not null check (total >= 0),
  note text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (branch_id, receipt_no)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  sku text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  line_total numeric(12,2) not null check (line_total >= 0)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  method text not null check (method in ('cash','qr','card')),
  amount numeric(12,2) not null check (amount > 0),
  reference text,
  received_at timestamptz not null default now()
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  product_id uuid not null references public.products(id),
  sale_id uuid references public.sales(id) on delete set null,
  type text not null check (type in ('opening','purchase','sale','return','adjustment','transfer_in','transfer_out')),
  quantity integer not null check (quantity <> 0),
  balance_after integer not null check (balance_after >= 0),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index products_shop_active_idx on public.products(shop_id, active);
create index sales_branch_created_idx on public.sales(branch_id, created_at desc);
create index sale_items_sale_idx on public.sale_items(sale_id);
create index stock_movements_product_created_idx on public.stock_movements(product_id, created_at desc);
create index customers_shop_phone_idx on public.customers(shop_id, phone);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger shops_set_updated_at before update on public.shops
for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();
create trigger inventory_set_updated_at before update on public.inventory
for each row execute function public.set_updated_at();

alter table public.shops enable row level security;
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.inventory enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.current_shop_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select shop_id from public.profiles where id = auth.uid() and active = true
$$;

create policy shop_members_read_products on public.products for select to authenticated
using (shop_id = public.current_shop_id());
create policy shop_members_read_categories on public.categories for select to authenticated
using (shop_id = public.current_shop_id());
create policy shop_members_read_branches on public.branches for select to authenticated
using (shop_id = public.current_shop_id());
create policy shop_members_read_customers on public.customers for select to authenticated
using (shop_id = public.current_shop_id());
create policy shop_members_read_sales on public.sales for select to authenticated
using (shop_id = public.current_shop_id());
create policy users_read_own_profile on public.profiles for select to authenticated
using (id = auth.uid());

comment on table public.sales is 'Immutable POS receipt header; void/refund by status rather than deletion.';
comment on table public.stock_movements is 'Append-only inventory ledger. Positive quantities add stock; negative quantities remove it.';
