alter table public.sales add column if not exists idempotency_key uuid;
alter table public.sales add column if not exists voided_at timestamptz;
alter table public.sales add column if not exists void_reason text;
create unique index if not exists sales_idempotency_idx on public.sales(idempotency_key) where idempotency_key is not null;

create table if not exists public.staff_members (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  email text not null,
  display_name text not null,
  role text not null default 'cashier' check (role in ('owner','manager','cashier','stock')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (shop_id, email)
);

create table if not exists public.held_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  label text not null,
  customer_id uuid references public.customers(id) on delete set null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  note text,
  held_by uuid references public.staff_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger held_orders_set_updated_at before update on public.held_orders
for each row execute function public.set_updated_at();

alter table public.staff_members enable row level security;
alter table public.held_orders enable row level security;

create or replace function public.complete_pos_sale(
  p_shop_id uuid,
  p_branch_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_cashier_email text,
  p_customer_id uuid default null,
  p_discount numeric default 0,
  p_note text default null,
  p_idempotency_key uuid default gen_random_uuid()
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.sales%rowtype;
  v_sale_id uuid := gen_random_uuid();
  v_receipt text;
  v_subtotal numeric(12,2) := 0;
  v_tax_rate numeric(5,4);
  v_tax numeric(12,2);
  v_total numeric(12,2);
  v_staff public.staff_members%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_stock integer;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;
  if p_payment_method not in ('cash','qr','card') then raise exception 'INVALID_PAYMENT'; end if;

  select * into v_existing from public.sales where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('id', v_existing.id, 'receipt_no', v_existing.receipt_no, 'total', v_existing.total, 'created_at', v_existing.created_at, 'duplicate', true);
  end if;

  select * into v_staff from public.staff_members
  where shop_id = p_shop_id and lower(email) = lower(p_cashier_email) and active = true;
  if not found then raise exception 'STAFF_UNAUTHORIZED'; end if;
  if v_staff.branch_id is not null and v_staff.branch_id <> p_branch_id and v_staff.role not in ('owner','manager') then
    raise exception 'BRANCH_FORBIDDEN';
  end if;

  select tax_rate into v_tax_rate from public.shops where id = p_shop_id;
  if not found then raise exception 'SHOP_NOT_FOUND'; end if;

  for v_item in
    select value->>'product_id' product_id, (value->>'quantity')::integer quantity
    from jsonb_array_elements(p_items) order by value->>'product_id'
  loop
    if v_item.quantity <= 0 then raise exception 'INVALID_QUANTITY'; end if;
    select * into v_product from public.products where id = v_item.product_id::uuid and shop_id = p_shop_id and active = true;
    if not found then raise exception 'PRODUCT_NOT_FOUND:%', v_item.product_id; end if;
    select quantity into v_stock from public.inventory where branch_id = p_branch_id and product_id = v_product.id for update;
    if not found or v_stock < v_item.quantity then raise exception 'INSUFFICIENT_STOCK:%', v_product.name; end if;
    v_subtotal := v_subtotal + (v_product.price * v_item.quantity);
  end loop;

  if p_discount < 0 or p_discount > v_subtotal then raise exception 'INVALID_DISCOUNT'; end if;
  v_tax := round((v_subtotal - p_discount) * v_tax_rate, 2);
  v_total := v_subtotal - p_discount + v_tax;
  v_receipt := 'A-' || to_char(clock_timestamp(), 'YYMMDD') || '-' || lpad(nextval('public.audit_logs_id_seq')::text, 6, '0');

  insert into public.sales(id, shop_id, branch_id, receipt_no, cashier_id, customer_id, status, subtotal, discount, tax, total, note, completed_at, idempotency_key)
  values(v_sale_id, p_shop_id, p_branch_id, v_receipt, null, p_customer_id, 'completed', v_subtotal, p_discount, v_tax, v_total, p_note, now(), p_idempotency_key);

  for v_item in select value->>'product_id' product_id, (value->>'quantity')::integer quantity from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products where id = v_item.product_id::uuid;
    update public.inventory set quantity = quantity - v_item.quantity
      where branch_id = p_branch_id and product_id = v_product.id returning quantity into v_stock;
    insert into public.sale_items(sale_id, product_id, product_name, sku, unit_price, quantity, line_total)
      values(v_sale_id, v_product.id, v_product.name, v_product.sku, v_product.price, v_item.quantity, v_product.price * v_item.quantity);
    insert into public.stock_movements(branch_id, product_id, sale_id, type, quantity, balance_after, note)
      values(p_branch_id, v_product.id, v_sale_id, 'sale', -v_item.quantity, v_stock, v_receipt);
  end loop;

  insert into public.payments(sale_id, method, amount) values(v_sale_id, p_payment_method, v_total);
  insert into public.audit_logs(shop_id, action, entity_type, entity_id, detail)
    values(p_shop_id, 'sale.completed', 'sale', v_sale_id::text, jsonb_build_object('receipt_no', v_receipt, 'cashier_email', p_cashier_email, 'total', v_total));
  return jsonb_build_object('id', v_sale_id, 'receipt_no', v_receipt, 'subtotal', v_subtotal, 'discount', p_discount, 'tax', v_tax, 'total', v_total, 'created_at', now(), 'duplicate', false);
end;
$$;

create or replace function public.reverse_pos_sale(
  p_sale_id uuid,
  p_cashier_email text,
  p_reason text,
  p_status text default 'voided'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_sale public.sales%rowtype; v_item record; v_balance integer; v_role text;
begin
  if p_status not in ('voided','refunded') then raise exception 'INVALID_REVERSAL_STATUS'; end if;
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then raise exception 'SALE_NOT_FOUND'; end if;
  if v_sale.status <> 'completed' then raise exception 'SALE_ALREADY_REVERSED'; end if;
  select role into v_role from public.staff_members where shop_id = v_sale.shop_id and lower(email) = lower(p_cashier_email) and active = true;
  if v_role not in ('owner','manager') then raise exception 'MANAGER_REQUIRED'; end if;
  for v_item in select product_id, quantity from public.sale_items where sale_id = p_sale_id and product_id is not null
  loop
    update public.inventory set quantity = quantity + v_item.quantity where branch_id = v_sale.branch_id and product_id = v_item.product_id returning quantity into v_balance;
    insert into public.stock_movements(branch_id, product_id, sale_id, type, quantity, balance_after, note)
      values(v_sale.branch_id, v_item.product_id, p_sale_id, 'return', v_item.quantity, v_balance, p_reason);
  end loop;
  update public.sales set status = p_status, voided_at = now(), void_reason = p_reason where id = p_sale_id;
  insert into public.audit_logs(shop_id, action, entity_type, entity_id, detail)
    values(v_sale.shop_id, 'sale.' || p_status, 'sale', p_sale_id::text, jsonb_build_object('reason', p_reason, 'cashier_email', p_cashier_email));
  return jsonb_build_object('id', p_sale_id, 'status', p_status, 'restored', true);
end;
$$;

revoke all on function public.complete_pos_sale(uuid,uuid,jsonb,text,text,uuid,numeric,text,uuid) from public, anon, authenticated;
revoke all on function public.reverse_pos_sale(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.complete_pos_sale(uuid,uuid,jsonb,text,text,uuid,numeric,text,uuid) to service_role;
grant execute on function public.reverse_pos_sale(uuid,text,text,text) to service_role;
