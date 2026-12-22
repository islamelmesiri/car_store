-- AUTO ZONE — 07) Realtime for catalog/settings changes.
-- Lets open storefronts refresh after an admin publishes, without a reload.
-- Safe to re-run.

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'categories',
    'car_brands',
    'brand_models',
    'products',
    'product_images',
    'product_fitments',
    'reviews',
    'banners',
    'faqs',
    'store_settings'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end $$;
