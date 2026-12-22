-- ============================================================
-- AUTO ZONE — 03) Row Level Security
-- قراءة عامة للكتالوج الظاهر بس، الأدمن يدير كل حاجة،
-- المستخدم يشوف طلباته وبروفايله بس، الزائر ما يقراش طلبات.
-- ============================================================

-- صلاحيات الجداول الأساسية (RLS بيحكم الصفوف بعدها)
grant select on public.categories, public.car_brands, public.brand_models,
  public.products, public.product_images, public.product_fitments,
  public.reviews, public.banners, public.faqs, public.store_settings
  to anon, authenticated;
grant insert, update, delete on public.categories, public.car_brands,
  public.brand_models, public.products, public.product_images,
  public.product_fitments, public.reviews, public.banners, public.faqs,
  public.store_settings
  to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update, delete on public.orders to authenticated;
grant insert on public.newsletter_subscribers to anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;

alter table public.profiles               enable row level security;
alter table public.categories             enable row level security;
alter table public.car_brands             enable row level security;
alter table public.brand_models           enable row level security;
alter table public.products               enable row level security;
alter table public.product_images         enable row level security;
alter table public.product_fitments       enable row level security;
alter table public.reviews                enable row level security;
alter table public.banners                enable row level security;
alter table public.faqs                   enable row level security;
alter table public.store_settings         enable row level security;
alter table public.orders                 enable row level security;
alter table public.order_items            enable row level security;
alter table public.newsletter_subscribers enable row level security;

-- ---------- كتالوج بعمود is_hidden ----------
do $$
declare t text;
begin
  foreach t in array array['categories','car_brands','products','reviews','banners','faqs'] loop
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format(
      'create policy %I on public.%I for select to anon, authenticated
       using (is_hidden = false or public.is_admin())', t || '_public_read', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
       using (public.is_admin()) with check (public.is_admin())', t || '_admin_write', t);
  end loop;
end $$;

-- ---------- جداول تابعة للكتالوج ----------
drop policy if exists brand_models_public_read on public.brand_models;
create policy brand_models_public_read on public.brand_models
  for select to anon, authenticated
  using (exists (select 1 from public.car_brands b
                 where b.id = brand_id and (b.is_hidden = false or public.is_admin())));
drop policy if exists brand_models_admin_write on public.brand_models;
create policy brand_models_admin_write on public.brand_models
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists product_images_public_read on public.product_images;
create policy product_images_public_read on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p
                 where p.id = product_id and (p.is_hidden = false or public.is_admin())));
drop policy if exists product_images_admin_write on public.product_images;
create policy product_images_admin_write on public.product_images
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists product_fitments_public_read on public.product_fitments;
create policy product_fitments_public_read on public.product_fitments
  for select to anon, authenticated
  using (exists (select 1 from public.products p
                 where p.id = product_id and (p.is_hidden = false or public.is_admin())));
drop policy if exists product_fitments_admin_write on public.product_fitments;
create policy product_fitments_admin_write on public.product_fitments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- إعدادات المتجر: قراءة عامة، كتابة أدمن ----------
drop policy if exists store_settings_public_read on public.store_settings;
create policy store_settings_public_read on public.store_settings
  for select to anon, authenticated using (true);
drop policy if exists store_settings_admin_write on public.store_settings;
create policy store_settings_admin_write on public.store_settings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- profiles: صاحب الحساب أو الأدمن ----------
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_own_or_admin on public.profiles;
create policy profiles_update_own_or_admin on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
-- مفيش سياسة insert: الـ trigger بينشئ البروفايل، ومفيش delete من الواجهة.

-- ---------- الطلبات: صاحب الطلب أو الأدمن، والإنشاء من RPC بس ----------
drop policy if exists orders_select_own_or_admin on public.orders;
create policy orders_select_own_or_admin on public.orders
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists orders_admin_delete on public.orders;
create policy orders_admin_delete on public.orders
  for delete to authenticated
  using (public.is_admin());
-- مفيش سياسة insert مباشرة: الطلبات بتتنشئ من place_order() بس،
-- عشان الأسعار والمخزون يتحققوا من قاعدة البيانات.

drop policy if exists order_items_select_own_or_admin on public.order_items;
create policy order_items_select_own_or_admin on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o
                 where o.id = order_id
                   and (o.user_id = auth.uid() or public.is_admin())));

-- ---------- النشرة: اشتراك للكل، قراءة وحذف للأدمن ----------
drop policy if exists newsletter_insert_public on public.newsletter_subscribers;
create policy newsletter_insert_public on public.newsletter_subscribers
  for insert to anon, authenticated with check (true);
drop policy if exists newsletter_admin_read on public.newsletter_subscribers;
create policy newsletter_admin_read on public.newsletter_subscribers
  for select to authenticated using (public.is_admin());
drop policy if exists newsletter_admin_delete on public.newsletter_subscribers;
create policy newsletter_admin_delete on public.newsletter_subscribers
  for delete to authenticated using (public.is_admin());
