-- AUTO ZONE — 08) Compatibility fix for projects where an earlier orders
-- table already existed with status='pending', car_year as text, or a
-- non-generated order_items.line_total. Safe to re-run.

do $$
declare
  constraint_row record;
begin
  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%status%'
        or pg_get_constraintdef(oid) ilike '%car_year%'
      )
  loop
    execute format('alter table public.orders drop constraint %I', constraint_row.conname);
  end loop;
end $$;

update public.orders set status = 'new' where status = 'pending';

alter table public.orders
  alter column status set default 'new',
  alter column car_year drop default,
  alter column car_year type integer
    using (
      case
        when car_year::text ~ '^[0-9]{4}$' then car_year::text::integer
        else null
      end
    ),
  alter column car_year drop not null;

alter table public.orders
  add constraint orders_status_check
    check (status in ('new', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  add constraint orders_car_year_check
    check (car_year is null or car_year between 1950 and 2100);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'order_items'
      and column_name = 'line_total'
      and is_generated = 'NEVER'
  ) then
    execute 'update public.order_items set line_total = unit_price * quantity where line_total is null';
  end if;
end $$;

create or replace function public.set_order_item_line_total()
returns trigger
language plpgsql
as $$
begin
  new.line_total := new.unit_price * new.quantity;
  return new;
end;
$$;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'order_items'
      and column_name = 'line_total'
      and is_generated = 'NEVER'
  ) then
    drop trigger if exists trg_order_items_line_total on public.order_items;
    create trigger trg_order_items_line_total
      before insert or update of unit_price, quantity, line_total
      on public.order_items
      for each row execute function public.set_order_item_line_total();
  end if;
end $$;
