-- AUTO ZONE — one-paste Supabase setup
-- Paste this whole file into Supabase Dashboard → SQL Editor → Run.
-- It applies migrations 01-08 in order: normalized schema, Auth profiles,
-- RLS, RPC functions, Storage buckets, seed data, Realtime, and the
-- orders compatibility fix.
-- After it succeeds, create the admin user in Authentication → Users
-- (enable Auto Confirm User), then promote that profile to admin:
--
-- update public.profiles set role = 'admin'
-- where email = 'admin@example.com';
--
-- If you already ran migrations 01-07 individually, run only
-- supabase/migrations/20261222000800_compatibility_fix.sql instead.





-- ============================================================
-- 20261222000100_schema.sql
-- ============================================================

-- ============================================================
-- AUTO ZONE — 01) Schema (PostgreSQL / Supabase)
-- نفّذ الملفات بالترتيب في Supabase SQL Editor.
-- الجداول مبنية على بيانات الموقع الحالية (data.js / DEFAULT_STORE)
-- بنفس الـ id والـ slug عشان الواجهة ما تتغيرش.
-- ============================================================

-- gen_random_uuid() مدمجة في PostgreSQL 13+ (Supabase أحدث من كده)
-- ---------- دالة تحديث updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- المستخدمون (profiles مربوطة بـ auth.users) ----------
-- Supabase بيدير تسجيل الدخول في auth.users (جدول مُدار، ممنوع تعديله).
-- الجدول ده في public وبيضيف البيانات الزيادة: الاسم والتليفون والـ role.
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text,
  full_name  text,
  phone      text,
  role       text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- التصنيفات (الأقسام) ----------
create table if not exists public.categories (
  id         text primary key,
  slug       text not null unique,
  name_en    text not null,
  name_ar    text not null default '',
  image_url  text not null default '',
  is_hidden  boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- ماركات السيارات وموديلاتها ----------
create table if not exists public.car_brands (
  id         text primary key,
  slug       text not null unique,
  name_en    text not null,
  name_ar    text not null default '',
  logo_url   text not null default '',
  desc_en    text not null default '',
  desc_ar    text not null default '',
  featured   boolean not null default false,
  is_hidden  boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_models (
  id         text primary key,
  brand_id   text not null references public.car_brands (id) on delete cascade,
  name       text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, name)
);

-- ---------- المنتجات (مرتبطة بالقسم) ----------
create table if not exists public.products (
  id           text primary key,
  slug         text not null unique,
  category_id  text not null references public.categories (id) on delete restrict,
  name_en      text not null,
  name_ar      text not null default '',
  price        numeric(12,2) not null check (price >= 0),
  compare_at   numeric(12,2) check (compare_at is null or compare_at >= 0),
  stock        integer not null default 0 check (stock >= 0),
  best_seller  boolean not null default false,
  featured     boolean not null default false,
  is_hidden    boolean not null default false,
  sort_order   integer not null default 0,
  options      jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  desc_en      text not null default '',
  desc_ar      text not null default '',
  specs        jsonb not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.product_images (
  id         bigint generated always as identity primary key,
  product_id text not null references public.products (id) on delete cascade,
  url        text not null,
  alt_text   text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, sort_order)
);

-- توافق المنتج مع ماركة / موديل / سنوات
create table if not exists public.product_fitments (
  id         bigint generated always as identity primary key,
  product_id text not null references public.products (id) on delete cascade,
  brand_id   text not null references public.car_brands (id) on delete cascade,
  model_id   text references public.brand_models (id) on delete cascade,
  year_from  integer check (year_from is null or year_from between 1950 and 2100),
  year_to    integer check (year_to is null or year_to between 1950 and 2100),
  created_at timestamptz not null default now(),
  check (year_from is null or year_to is null or year_from <= year_to)
);

-- ---------- آراء العملاء / البنرات / الأسئلة الشائعة ----------
create table if not exists public.reviews (
  id         text primary key,
  name_en    text not null default '',
  name_ar    text not null default '',
  product_en text not null default '',
  product_ar text not null default '',
  image_url  text not null default '',
  is_hidden  boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.banners (
  id         text primary key,
  image_url  text not null default '',
  eyebrow_en text not null default '',
  eyebrow_ar text not null default '',
  title_en   text not null default '',
  title_ar   text not null default '',
  cta_en     text not null default '',
  cta_ar     text not null default '',
  link       text not null default '',
  is_hidden  boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.faqs (
  id         text primary key,
  question_en text not null default '',
  question_ar text not null default '',
  answer_en   text not null default '',
  answer_ar   text not null default '',
  is_hidden   boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- إعدادات المتجر (صف واحد) ----------
-- settings/hero/homeTexts/trust/policies بنفس شكل الواجهة بالظبط (jsonb)
-- عشان get_storefront ترجع نفس DEFAULT_STORE والموقع ما يتغيرش.
create table if not exists public.store_settings (
  id         integer primary key check (id = 1),
  version    integer not null default 2,
  settings   jsonb not null default '{}'::jsonb,
  hero       jsonb not null default '{}'::jsonb,
  home_texts jsonb not null default '{}'::jsonb,
  trust      jsonb not null default '[]'::jsonb,
  policies   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- الطلبات ----------
create sequence if not exists public.order_number_seq start with 100001;

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_number    text not null unique
                    default ('AZ-' || nextval('public.order_number_seq')::text),
  user_id         uuid references public.profiles (id) on delete set null,
  customer_name   text not null check (char_length(btrim(customer_name)) >= 3),
  phone           text not null check (phone ~ '^01[0125][0-9]{8}$'),
  governorate     text not null,
  address         text not null check (char_length(btrim(address)) >= 8),
  notes           text not null default '',
  car_brand       text not null default '',
  car_model       text not null default '',
  car_year        integer check (car_year is null or car_year between 1950 and 2100),
  subtotal        numeric(12,2) not null check (subtotal >= 0),
  shipping_fee    numeric(12,2) not null default 0 check (shipping_fee >= 0),
  total           numeric(12,2) not null check (total >= 0),
  payment_method  text not null default 'cod' check (payment_method = 'cod'),
  status          text not null default 'new'
                    check (status in ('new','confirmed','shipped','delivered','cancelled')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (total = subtotal + shipping_fee)
);

create table if not exists public.order_items (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders (id) on delete cascade,
  product_id   text references public.products (id) on delete set null,
  product_slug text not null default '',
  product_name text not null,
  option_name  text not null default '',
  unit_price   numeric(12,2) not null check (unit_price >= 0),
  quantity     integer not null check (quantity between 1 and 99),
  line_total   numeric(12,2) generated always as (unit_price * quantity) stored,
  created_at   timestamptz not null default now()
);

-- ---------- النشرة البريدية ----------
create table if not exists public.newsletter_subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);

-- ---------- فهارس ----------
create index if not exists idx_products_category   on public.products (category_id);
create index if not exists idx_products_visible    on public.products (is_hidden, sort_order);
create index if not exists idx_brands_visible      on public.car_brands (is_hidden, sort_order);
create index if not exists idx_categories_visible  on public.categories (is_hidden, sort_order);
create index if not exists idx_brand_models_brand  on public.brand_models (brand_id, sort_order);
create index if not exists idx_product_images_prod on public.product_images (product_id, sort_order);
create index if not exists idx_fitments_product    on public.product_fitments (product_id);
create index if not exists idx_fitments_brand      on public.product_fitments (brand_id);
create index if not exists idx_orders_user         on public.orders (user_id, created_at desc);
create index if not exists idx_orders_status       on public.orders (status, created_at desc);
create index if not exists idx_order_items_order   on public.order_items (order_id);
create index if not exists idx_profiles_role       on public.profiles (role);

-- ---------- triggers updated_at ----------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','categories','car_brands','brand_models','products',
    'reviews','banners','faqs','store_settings','orders'
  ] loop
    execute format('drop trigger if exists trg_%s_updated on public.%I', t, t);
    execute format(
      'create trigger trg_%s_updated before update on public.%I
       for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;


-- ============================================================
-- 20261222000200_auth_profiles.sql
-- ============================================================

-- ============================================================
-- AUTO ZONE — 02) Auth: profiles + منع ترقية النفس لـ admin
-- ============================================================

-- هل المستخدم الحالي أدمن؟ (تستخدم في RLS وRPC)
-- security definer + search_path فاضي + أسماء مؤهلة بالـ schema.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- إنشاء profile تلقائياً عند التسجيل في auth.users.
-- الـ role دايماً 'user' مهما اتبعت في بيانات التسجيل،
-- عشان محدش يرقّي نفسه لـ admin وقت إنشاء الحساب.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- منع تغيير الـ role إلا من أدمن حالي، أو من SQL Editor / service_role
-- (هناك auth.uid() بيكون null). المستخدم العادي لو حاول يعدّل بروفايله
-- ويغيّر role لنفسه، العملية هتترفض.
create or replace function public.prevent_role_self_promotion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'غير مسموح بتغيير الصلاحية';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_role_guard on public.profiles;
create trigger trg_profiles_role_guard
  before update on public.profiles
  for each row execute function public.prevent_role_self_promotion();

-- الدوال الداخلية دي مش API: اسحب التنفيذ من الجميع.
-- (الـ triggers بتشتغل من غير ما تحتاج EXECUTE للمستخدم)
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.prevent_role_self_promotion() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
-- is_admin بتستخدم جوه سياسات RLS، فلازم الأدوار تقدر تنفذها.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;


-- ============================================================
-- 20261222000300_rls.sql
-- ============================================================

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


-- ============================================================
-- 20261222000400_rpc.sql
-- ============================================================

-- ============================================================
-- AUTO ZONE — 04) RPCs (دوال PostgREST)
-- get_storefront / place_order / نشر الأدمن / إدارة الطلبات
-- كل دالة security definer مقفولة search_path='' وأسماء مؤهلة،
-- والتنفيذ ممنوح بس للأدوار اللي محتاجاه.
-- ============================================================

-- ---------- بناء JSON بنفس شكل DEFAULT_STORE ----------
create or replace function public.build_storefront(p_include_hidden boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'version', coalesce((select version from public.store_settings where id = 1), 2),
    'settings', coalesce((select settings from public.store_settings where id = 1), '{}'::jsonb),
    'hero', coalesce((select hero from public.store_settings where id = 1), '{}'::jsonb),
    'homeTexts', coalesce((select home_texts from public.store_settings where id = 1), '{}'::jsonb),
    'trust', coalesce((select trust from public.store_settings where id = 1), '[]'::jsonb),
    'policies', coalesce((select policies from public.store_settings where id = 1), '{}'::jsonb),
    'banners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'image', b.image_url,
        'eyebrowEn', b.eyebrow_en, 'eyebrowAr', b.eyebrow_ar,
        'titleEn', b.title_en, 'titleAr', b.title_ar,
        'ctaEn', b.cta_en, 'ctaAr', b.cta_ar, 'link', b.link,
        'hidden', b.is_hidden, 'order', b.sort_order
      ) order by b.sort_order, b.id)
      from public.banners b
      where p_include_hidden or not b.is_hidden
    ), '[]'::jsonb),
    'brands', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'name', b.name_en, 'nameAr', b.name_ar, 'slug', b.slug,
        'logo', b.logo_url, 'featured', b.featured, 'hidden', b.is_hidden,
        'order', b.sort_order,
        'models', coalesce((
          select jsonb_agg(m.name order by m.sort_order, m.name)
          from public.brand_models m where m.brand_id = b.id
        ), '[]'::jsonb),
        'descEn', b.desc_en, 'descAr', b.desc_ar
      ) order by b.sort_order, b.id)
      from public.car_brands b
      where p_include_hidden or not b.is_hidden
    ), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name_en, 'nameAr', c.name_ar, 'slug', c.slug,
        'image', c.image_url, 'hidden', c.is_hidden, 'order', c.sort_order
      ) order by c.sort_order, c.id)
      from public.categories c
      where p_include_hidden or not c.is_hidden
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'name', p.name_en, 'nameAr', p.name_ar,
        'category', (select c.slug from public.categories c where c.id = p.category_id),
        'price', p.price, 'compareAt', p.compare_at, 'stock', p.stock,
        'bestSeller', p.best_seller, 'featured', p.featured,
        'hidden', p.is_hidden, 'order', p.sort_order,
        'images', coalesce((
          select jsonb_agg(i.url order by i.sort_order)
          from public.product_images i where i.product_id = p.id
        ), '[]'::jsonb),
        'options', p.options, 'descAr', p.desc_ar, 'descEn', p.desc_en,
        'specs', p.specs,
        'fitment', jsonb_build_object(
          'brands', coalesce((
            select jsonb_agg(distinct b.slug)
            from public.product_fitments f
            join public.car_brands b on b.id = f.brand_id
            where f.product_id = p.id
          ), '[]'::jsonb),
          'models', coalesce((
            select jsonb_agg(distinct m.name)
            from public.product_fitments f
            join public.brand_models m on m.id = f.model_id
            where f.product_id = p.id
          ), '[]'::jsonb),
          'yearFrom', (select min(f.year_from) from public.product_fitments f where f.product_id = p.id),
          'yearTo', (select max(f.year_to) from public.product_fitments f where f.product_id = p.id)
        )
      ) order by p.sort_order, p.id)
      from public.products p
      where p_include_hidden or not p.is_hidden
    ), '[]'::jsonb),
    'reviews', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name_en, 'nameAr', r.name_ar,
        'product', r.product_en, 'productAr', r.product_ar,
        'image', r.image_url, 'hidden', r.is_hidden, 'order', r.sort_order
      ) order by r.sort_order, r.id)
      from public.reviews r
      where p_include_hidden or not r.is_hidden
    ), '[]'::jsonb),
    'faqs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'qEn', f.question_en, 'qAr', f.question_ar,
        'aEn', f.answer_en, 'aAr', f.answer_ar,
        'hidden', f.is_hidden, 'order', f.sort_order
      ) order by f.sort_order, f.id)
      from public.faqs f
      where p_include_hidden or not f.is_hidden
    ), '[]'::jsonb)
  );
$$;

-- قراءة المتجر للزوار (الظاهر بس)
create or replace function public.get_storefront()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select public.build_storefront(false); $$;

-- قراءة كاملة للأدمن (شاملة المخفي) عشان لوحة التحكم ما تفقدش حاجة
create or replace function public.admin_get_storefront()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مسموح: الحساب ده مش أدمن';
  end if;
  return public.build_storefront(true);
end;
$$;

-- ---------- إنشاء طلب (زائر أو مستخدم) ----------
-- الأسعار والمخزون والشحن من قاعدة البيانات نفسها،
-- مش من اللي العميل بعته. بينقص المخزون وينشئ order + items.
create or replace function public.place_order(
  p_customer_name text,
  p_phone         text,
  p_governorate   text,
  p_address       text,
  p_notes         text default '',
  p_car_brand     text default '',
  p_car_model     text default '',
  p_car_year      integer default null,
  p_items         jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item        record;
  v_product     public.products%rowtype;
  v_subtotal    numeric(12,2) := 0;
  v_shipping    numeric(12,2) := 0;
  v_free_over   numeric(12,2);
  v_ship_fee    numeric(12,2);
  v_order       public.orders%rowtype;
  v_lines       jsonb := '[]'::jsonb;
  v_count       integer;
begin
  if char_length(btrim(coalesce(p_customer_name, ''))) < 3 then
    raise exception 'اكتب الاسم بالكامل';
  end if;
  if coalesce(p_phone, '') !~ '^01[0125][0-9]{8}$' then
    raise exception 'رقم الموبايل مش صحيح';
  end if;
  if btrim(coalesce(p_governorate, '')) = '' then
    raise exception 'اختر المحافظة';
  end if;
  if char_length(btrim(coalesce(p_address, ''))) < 8 then
    raise exception 'اكتب العنوان بالتفصيل';
  end if;
  if p_car_year is not null and (p_car_year < 1950 or p_car_year > 2100) then
    raise exception 'سنة السيارة مش صحيحة';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'السلة فاضية أو فيها منتجات كتير جداً';
  end if;

  select coalesce((settings ->> 'freeShippingOver')::numeric, 3000),
         coalesce((settings ->> 'shippingFee')::numeric, 120)
    into v_free_over, v_ship_fee
    from public.store_settings where id = 1;
  v_free_over := coalesce(v_free_over, 3000);
  v_ship_fee  := coalesce(v_ship_fee, 120);

  -- تجميع التكرارات وقفل صفوف المنتجات ضد البيع المتزامن
  for v_item in
    select x.id as product_id,
           coalesce(x.option, '') as option_name,
           sum(x.qty)::integer as qty
    from jsonb_to_recordset(p_items) as x(id text, qty integer, option text)
    group by x.id, coalesce(x.option, '')
    order by x.id
  loop
    if v_item.product_id is null or v_item.qty is null
       or v_item.qty < 1 or v_item.qty > 99 then
      raise exception 'كمية غير صحيحة في السلة';
    end if;

    select * into v_product
      from public.products
     where id = v_item.product_id
     for update;

    if not found or v_product.is_hidden then
      raise exception 'منتج غير متاح: %', v_item.product_id;
    end if;
    if jsonb_array_length(v_product.options) > 0
       and v_item.option_name <> ''
       and not (v_product.options @> to_jsonb(v_item.option_name)) then
      raise exception 'اختيار غير متاح لمنتج %', v_product.name_ar;
    end if;
    if v_product.stock < v_item.qty then
      raise exception 'المخزون لا يكفي لمنتج % (المتبقي %)',
        v_product.name_ar, v_product.stock;
    end if;

    update public.products
       set stock = stock - v_item.qty
     where id = v_product.id;

    v_subtotal := v_subtotal + v_product.price * v_item.qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'slug', v_product.slug,
      'name', v_product.name_en,
      'nameAr', v_product.name_ar,
      'option', v_item.option_name,
      'unit_price', v_product.price,
      'quantity', v_item.qty,
      'line_total', v_product.price * v_item.qty
    );
  end loop;

  v_shipping := case when v_subtotal >= v_free_over then 0 else v_ship_fee end;

  insert into public.orders (
    user_id, customer_name, phone, governorate, address, notes,
    car_brand, car_model, car_year, subtotal, shipping_fee, total
  ) values (
    auth.uid(), btrim(p_customer_name), p_phone, btrim(p_governorate),
    btrim(p_address), coalesce(p_notes, ''),
    coalesce(p_car_brand, ''), coalesce(p_car_model, ''), p_car_year,
    v_subtotal, v_shipping, v_subtotal + v_shipping
  )
  returning * into v_order;

  insert into public.order_items
    (order_id, product_id, product_slug, product_name, option_name, unit_price, quantity)
  select v_order.id, l ->> 'product_id', l ->> 'slug',
         coalesce(nullif(l ->> 'nameAr', ''), l ->> 'name'),
         l ->> 'option', (l ->> 'unit_price')::numeric, (l ->> 'quantity')::integer
    from jsonb_array_elements(v_lines) as l;

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'subtotal', v_order.subtotal,
    'shipping_fee', v_order.shipping_fee,
    'total', v_order.total,
    'items', v_lines,
    'created_at', v_order.created_at
  );
end;
$$;

-- ---------- اشتراك النشرة ----------
create or replace function public.subscribe_newsletter(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(btrim(coalesce(p_email, ''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'الإيميل مش صحيح';
  end if;
  insert into public.newsletter_subscribers (email)
  values (lower(btrim(p_email)))
  on conflict (email) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- أدمن: حالة طلب وإحصائيات ----------
create or replace function public.admin_update_order_status(
  p_order_id uuid,
  p_status   text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'غير مسموح: الحساب ده مش أدمن';
  end if;
  if p_status not in ('new','confirmed','shipped','delivered','cancelled') then
    raise exception 'حالة طلب غير صحيحة';
  end if;
  update public.orders set status = p_status where id = p_order_id
  returning * into v_order;
  if not found then
    raise exception 'الطلب غير موجود';
  end if;
  return jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number,
    'status', v_order.status, 'total', v_order.total
  );
end;
$$;

create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مسموح: الحساب ده مش أدمن';
  end if;
  return jsonb_build_object(
    'products', (select count(*) from public.products),
    'orders_total', (select count(*) from public.orders),
    'orders_new', (select count(*) from public.orders where status = 'new'),
    'revenue_delivered', coalesce(
      (select sum(total) from public.orders where status = 'delivered'), 0),
    'subscribers', (select count(*) from public.newsletter_subscribers),
    'users', (select count(*) from public.profiles)
  );
end;
$$;

-- ---------- أدمن: نشر بيانات اللوحة كاملة في الجداول ----------
-- اللوحة بتبعت نفس شكل DEFAULT_STORE، والدالة توزعه على الجداول.
-- أي عنصر اتحذف من اللوحة بيتحذف من قاعدة البيانات (الطلبات القديمة
-- بتفضل محفوظة لأن order_items فيها نسخة من الاسم والسعر).
create or replace function public.publish_storefront(p_store jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مسموح: الحساب ده مش أدمن';
  end if;
  if p_store is null or jsonb_typeof(p_store) <> 'object'
     or not (p_store ? 'settings') then
    raise exception 'بيانات المتجر غير صحيحة';
  end if;

  insert into public.store_settings (id, version, settings, hero, home_texts, trust, policies)
  values (1,
    coalesce((p_store ->> 'version')::integer, 2),
    coalesce(p_store -> 'settings', '{}'::jsonb),
    coalesce(p_store -> 'hero', '{}'::jsonb),
    coalesce(p_store -> 'homeTexts', '{}'::jsonb),
    coalesce(p_store -> 'trust', '[]'::jsonb),
    coalesce(p_store -> 'policies', '{}'::jsonb))
  on conflict (id) do update set
    version = excluded.version, settings = excluded.settings,
    hero = excluded.hero, home_texts = excluded.home_texts,
    trust = excluded.trust, policies = excluded.policies;

  insert into public.categories (id, slug, name_en, name_ar, image_url, is_hidden, sort_order)
  select x.id, x.slug, coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.image, ''), coalesce(x.hidden, false), coalesce(x."order", 0)
    from jsonb_to_recordset(coalesce(p_store -> 'categories', '[]'::jsonb))
      as x(id text, slug text, name text, "nameAr" text, image text, hidden boolean, "order" integer)
  on conflict (id) do update set
    slug = excluded.slug, name_en = excluded.name_en, name_ar = excluded.name_ar,
    image_url = excluded.image_url, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order;

  insert into public.car_brands
    (id, slug, name_en, name_ar, logo_url, desc_en, desc_ar, featured, is_hidden, sort_order)
  select x.id, x.slug, coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.logo, ''), coalesce(x."descEn", ''), coalesce(x."descAr", ''),
         coalesce(x.featured, false), coalesce(x.hidden, false), coalesce(x."order", 0)
    from jsonb_to_recordset(coalesce(p_store -> 'brands', '[]'::jsonb))
      as x(id text, slug text, name text, "nameAr" text, logo text,
           "descEn" text, "descAr" text, featured boolean, hidden boolean, "order" integer)
  on conflict (id) do update set
    slug = excluded.slug, name_en = excluded.name_en, name_ar = excluded.name_ar,
    logo_url = excluded.logo_url, desc_en = excluded.desc_en, desc_ar = excluded.desc_ar,
    featured = excluded.featured, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order;

  -- موديلات الماركات: استبدال كامل لكل ماركة
  delete from public.brand_models m
   where not exists (
     select 1
       from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
       cross join lateral jsonb_array_elements_text(coalesce(b -> 'models', '[]'::jsonb)) mo(name)
      where m.brand_id = b ->> 'id' and m.name = mo.name);
  insert into public.brand_models (id, brand_id, name, sort_order)
  select (b ->> 'slug') || '-' || lower(regexp_replace(mo.name, '[^a-zA-Z0-9]+', '-', 'g')),
         b ->> 'id', mo.name, mo.ord::integer
    from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
    cross join lateral jsonb_array_elements_text(coalesce(b -> 'models', '[]'::jsonb))
      with ordinality as mo(name, ord)
  on conflict (brand_id, name) do update set sort_order = excluded.sort_order;

  -- حذف منتجات مش موجودة في اللوحة، ثم upsert الباقي
  delete from public.products p
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) x
      where x ->> 'id' = p.id);

  insert into public.products
    (id, slug, category_id, name_en, name_ar, price, compare_at, stock,
     best_seller, featured, is_hidden, sort_order, options, desc_en, desc_ar, specs)
  select x.id, x.slug, c.id, coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.price, 0), x."compareAt", coalesce(x.stock, 0),
         coalesce(x."bestSeller", false), coalesce(x.featured, false),
         coalesce(x.hidden, false), coalesce(x."order", 0),
         coalesce(x.options, '[]'::jsonb), coalesce(x."descEn", ''),
         coalesce(x."descAr", ''), coalesce(x.specs, '[]'::jsonb)
    from jsonb_to_recordset(coalesce(p_store -> 'products', '[]'::jsonb))
      as x(id text, slug text, name text, "nameAr" text, category text,
           price numeric, "compareAt" numeric, stock integer,
           "bestSeller" boolean, featured boolean, hidden boolean, "order" integer,
           options jsonb, "descEn" text, "descAr" text, specs jsonb)
    join public.categories c on c.slug = x.category
  on conflict (id) do update set
    slug = excluded.slug, category_id = excluded.category_id,
    name_en = excluded.name_en, name_ar = excluded.name_ar,
    price = excluded.price, compare_at = excluded.compare_at,
    stock = excluded.stock, best_seller = excluded.best_seller,
    featured = excluded.featured, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order, options = excluded.options,
    desc_en = excluded.desc_en, desc_ar = excluded.desc_ar, specs = excluded.specs;

  -- صور المنتجات: استبدال كامل
  delete from public.product_images;
  insert into public.product_images (product_id, url, sort_order)
  select p ->> 'id', img.url, img.ord::integer
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(coalesce(p -> 'images', '[]'::jsonb))
      with ordinality as img(url, ord)
   where exists (select 1 from public.products pr where pr.id = p ->> 'id');

  -- التوافق: استبدال كامل (ماركات + موديلات + سنوات)
  delete from public.product_fitments;
  insert into public.product_fitments (product_id, brand_id, model_id, year_from, year_to)
  select p ->> 'id', b.id, null,
         nullif(p -> 'fitment' ->> 'yearFrom', '')::integer,
         nullif(p -> 'fitment' ->> 'yearTo', '')::integer
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(
      coalesce(p -> 'fitment' -> 'brands', '[]'::jsonb)) bs(slug)
    join public.car_brands b on b.slug = bs.slug
   where exists (select 1 from public.products pr where pr.id = p ->> 'id');
  insert into public.product_fitments (product_id, brand_id, model_id, year_from, year_to)
  select p ->> 'id', m.brand_id, m.id,
         nullif(p -> 'fitment' ->> 'yearFrom', '')::integer,
         nullif(p -> 'fitment' ->> 'yearTo', '')::integer
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(
      coalesce(p -> 'fitment' -> 'models', '[]'::jsonb)) ms(name)
    join public.brand_models m on m.name = ms.name
   where exists (select 1 from public.products pr where pr.id = p ->> 'id');

  insert into public.reviews
    (id, name_en, name_ar, product_en, product_ar, image_url, is_hidden, sort_order)
  select x.id, coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.product, ''), coalesce(x."productAr", ''),
         coalesce(x.image, ''), coalesce(x.hidden, false), coalesce(x."order", 0)
    from jsonb_to_recordset(coalesce(p_store -> 'reviews', '[]'::jsonb))
      as x(id text, name text, "nameAr" text, product text, "productAr" text,
           image text, hidden boolean, "order" integer)
  on conflict (id) do update set
    name_en = excluded.name_en, name_ar = excluded.name_ar,
    product_en = excluded.product_en, product_ar = excluded.product_ar,
    image_url = excluded.image_url, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order;
  delete from public.reviews r
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'reviews', '[]'::jsonb)) x
      where x ->> 'id' = r.id);

  insert into public.banners
    (id, image_url, eyebrow_en, eyebrow_ar, title_en, title_ar,
     cta_en, cta_ar, link, is_hidden, sort_order)
  select x.id, coalesce(x.image, ''), coalesce(x."eyebrowEn", ''),
         coalesce(x."eyebrowAr", ''), coalesce(x."titleEn", ''),
         coalesce(x."titleAr", ''), coalesce(x."ctaEn", ''),
         coalesce(x."ctaAr", ''), coalesce(x.link, ''),
         coalesce(x.hidden, false), coalesce(x."order", 0)
    from jsonb_to_recordset(coalesce(p_store -> 'banners', '[]'::jsonb))
      as x(id text, image text, "eyebrowEn" text, "eyebrowAr" text,
           "titleEn" text, "titleAr" text, "ctaEn" text, "ctaAr" text,
           link text, hidden boolean, "order" integer)
  on conflict (id) do update set
    image_url = excluded.image_url, eyebrow_en = excluded.eyebrow_en,
    eyebrow_ar = excluded.eyebrow_ar, title_en = excluded.title_en,
    title_ar = excluded.title_ar, cta_en = excluded.cta_en,
    cta_ar = excluded.cta_ar, link = excluded.link,
    is_hidden = excluded.is_hidden, sort_order = excluded.sort_order;
  delete from public.banners b
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'banners', '[]'::jsonb)) x
      where x ->> 'id' = b.id);

  insert into public.faqs
    (id, question_en, question_ar, answer_en, answer_ar, is_hidden, sort_order)
  select x.id, coalesce(x."qEn", ''), coalesce(x."qAr", ''),
         coalesce(x."aEn", ''), coalesce(x."aAr", ''),
         coalesce(x.hidden, false), coalesce(x."order", 0)
    from jsonb_to_recordset(coalesce(p_store -> 'faqs', '[]'::jsonb))
      as x(id text, "qEn" text, "qAr" text, "aEn" text, "aAr" text,
           hidden boolean, "order" integer)
  on conflict (id) do update set
    question_en = excluded.question_en, question_ar = excluded.question_ar,
    answer_en = excluded.answer_en, answer_ar = excluded.answer_ar,
    is_hidden = excluded.is_hidden, sort_order = excluded.sort_order;
  delete from public.faqs f
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'faqs', '[]'::jsonb)) x
      where x ->> 'id' = f.id);

  -- حذف ماركات/تصنيفات اتشالت من اللوحة (بعد ما المنتجات اتظبطت)
  delete from public.car_brands b
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) x
      where x ->> 'id' = b.id);
  delete from public.categories c
   where not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'categories', '[]'::jsonb)) x
      where x ->> 'id' = c.id)
     and not exists (select 1 from public.products p where p.category_id = c.id);

  return jsonb_build_object('ok', true, 'published_at', now());
end;
$$;

-- ---------- صلاحيات التنفيذ ----------
revoke all on function public.build_storefront(boolean) from public, anon, authenticated;
revoke all on function public.get_storefront() from public;
grant execute on function public.get_storefront() to anon, authenticated;
revoke all on function public.place_order(text, text, text, text, text, text, text, integer, jsonb)
  from public;
grant execute on function public.place_order(text, text, text, text, text, text, text, integer, jsonb)
  to anon, authenticated;
revoke all on function public.subscribe_newsletter(text) from public;
grant execute on function public.subscribe_newsletter(text) to anon, authenticated;
revoke all on function public.admin_get_storefront() from public, anon;
grant execute on function public.admin_get_storefront() to authenticated;
revoke all on function public.publish_storefront(jsonb) from public, anon;
grant execute on function public.publish_storefront(jsonb) to authenticated;
revoke all on function public.admin_update_order_status(uuid, text) from public, anon;
grant execute on function public.admin_update_order_status(uuid, text) to authenticated;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- تحديث كاش PostgREST عشان الـ RPCs تظهر فوراً في الـ API
notify pgrst, 'reload schema';


-- ============================================================
-- 20261222000500_storage.sql
-- ============================================================

-- ============================================================
-- AUTO ZONE — 05) Storage buckets لصور المنتجات واللوجوهات والآراء
-- قراءة عامة (صور عرض)، رفع/تعديل/حذف للأدمن بس.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880,
   array['image/jpeg','image/png','image/webp','image/avif','image/svg+xml']),
  ('brand-logos', 'brand-logos', true, 2097152,
   array['image/jpeg','image/png','image/webp','image/avif','image/svg+xml']),
  ('review-images', 'review-images', true, 5242880,
   array['image/jpeg','image/png','image/webp','image/avif','image/svg+xml'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists auto_zone_storage_public_read on storage.objects;
create policy auto_zone_storage_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('product-images', 'brand-logos', 'review-images'));

drop policy if exists auto_zone_storage_admin_insert on storage.objects;
create policy auto_zone_storage_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('product-images', 'brand-logos', 'review-images')
    and public.is_admin()
  );

drop policy if exists auto_zone_storage_admin_update on storage.objects;
create policy auto_zone_storage_admin_update on storage.objects
  for update to authenticated
  using (
    bucket_id in ('product-images', 'brand-logos', 'review-images')
    and public.is_admin()
  )
  with check (
    bucket_id in ('product-images', 'brand-logos', 'review-images')
    and public.is_admin()
  );

drop policy if exists auto_zone_storage_admin_delete on storage.objects;
create policy auto_zone_storage_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('product-images', 'brand-logos', 'review-images')
    and public.is_admin()
  );


-- ============================================================
-- 20261222000600_seed.sql
-- ============================================================

-- ============================================================
-- AUTO ZONE — 06) Seed: بيانات الموقع الحالية (مولّدة من data.js)
-- 33 ماركة، 8 تصنيفات، 20 منتج.
-- آمن للتشغيل أكتر من مرة (on conflict do update).
-- لإعادة التوليد بعد تعديل data.js: node supabase/generate-seed.mjs
-- ============================================================

insert into public.store_settings (id, version, settings, hero, home_texts, trust, policies)
values (1, 2, '{"storeName":"AUTO ZONE","storeNameAr":"AUTO ZONE","taglineEn":"Premium Car Accessories","taglineAr":"إكسسوارات سيارات فاخرة","logo":"assets/logo/logo-horizontal-dark.svg","logoIcon":"assets/logo/icon-dark.svg","colors":{"bg":"#08090B","surface":"#121417","graphite":"#1C1E22","text":"#F5F5F2","muted":"#ABABAD","accent":"#E3262E"},"whatsapp":"201000000000","phone":"+20 100 000 0000","email":"support@autozone.example","addressEn":"Cairo, Egypt","addressAr":"القاهرة، مصر","hoursEn":"Daily 10 AM – 10 PM","hoursAr":"يومياً من 10 صباحاً حتى 10 مساءً","currency":"EGP","freeShippingOver":3000,"shippingFee":120,"codEnabled":true,"shippingDaysEn":"2–5 business days","shippingDaysAr":"من 2 إلى 5 أيام عمل","social":{"facebook":"https://facebook.com/","instagram":"https://instagram.com/","tiktok":"https://tiktok.com/"},"announcementEn":"Free shipping on orders over EGP 3,000 · Cash on Delivery","announcementAr":"شحن مجاني للطلبات فوق 3,000 جنيه · الدفع عند الاستلام","seoTitleEn":"AUTO ZONE — Premium Car Accessories","seoTitleAr":"AUTO ZONE — إكسسوارات سيارات فاخرة","seoDescEn":"Premium car accessories by car brand and collection. Cash on delivery across Egypt.","seoDescAr":"إكسسوارات سيارات فاخرة حسب ماركة عربيتك والتصنيف. دفع عند الاستلام في كل مصر."}'::jsonb, '{"image":"https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1800&q=80","eyebrowEn":"Premium Car Accessories","eyebrowAr":"إكسسوارات سيارات فاخرة","titleEn":"Drive Beyond Ordinary.","titleAr":"ارتقِ بتجربة قيادتك","subtitleEn":"Accessories engineered for your exact car — shop by brand or collection, cash on delivery anywhere in Egypt.","subtitleAr":"إكسسوارات مصممة على مقاس عربيتك بالظبط — تسوق حسب الماركة أو التصنيف، والدفع عند الاستلام في كل مصر.","ctaEn":"Shop All Products","ctaAr":"تسوق كل المنتجات","cta2En":"View Offers","cta2Ar":"شوف العروض"}'::jsonb, '{"brandsEyebrowEn":"Find Your Car","brandsEyebrowAr":"اعرف عربيتك","brandsTitleEn":"Shop by Car","brandsTitleAr":"تسوق حسب السيارة","catsEyebrowEn":"Collections","catsEyebrowAr":"التصنيفات","catsTitleEn":"Shop by Collection","catsTitleAr":"تسوق حسب التصنيف","bestEyebrowEn":"Best Sellers","bestEyebrowAr":"الأكثر مبيعاً","bestTitleEn":"Driver Favorites","bestTitleAr":"اختيارات السائقين","reviewsEyebrowEn":"Customer Reviews","reviewsEyebrowAr":"آراء العملاء","reviewsTitleEn":"What Drivers Say","reviewsTitleAr":"عملاؤنا بيقولوا إيه","trustEyebrowEn":"Why AUTO ZONE","trustEyebrowAr":"ليه AUTO ZONE","trustTitleEn":"Built on Trust","trustTitleAr":"ثقة تبني عليها","faqEyebrowEn":"FAQ","faqEyebrowAr":"الأسئلة الشائعة","faqTitleEn":"Common Questions","faqTitleAr":"أسئلة متكررة"}'::jsonb, '[{"icon":"🚚","titleEn":"Fast Delivery","titleAr":"توصيل سريع","descEn":"Fast shipping to all governorates, free over EGP 3,000.","descAr":"شحن سريع لكل المحافظات، ومجاني للطلبات فوق 3,000 جنيه."},{"icon":"💎","titleEn":"Premium Quality","titleAr":"جودة فاخرة","descEn":"Materials selected to last and look premium.","descAr":"خامات مختارة تعيش وشكلها فاخر."},{"icon":"🛡️","titleEn":"Warranty","titleAr":"ضمان","descEn":"Real warranty on selected products against defects.","descAr":"ضمان حقيقي على منتجات مختارة ضد عيوب الصناعة."},{"icon":"↩️","titleEn":"Easy Returns","titleAr":"استرجاع سهل","descEn":"Return or exchange within 14 days.","descAr":"استرجاع واستبدال خلال 14 يوم."},{"icon":"🎧","titleEn":"After-Sales Support","titleAr":"دعم ما بعد البيع","descEn":"WhatsApp support before and after your order.","descAr":"دعم واتساب قبل الطلب وبعده."},{"icon":"💵","titleEn":"Cash on Delivery","titleAr":"الدفع عند الاستلام","descEn":"Pay cash or card when your order arrives.","descAr":"ادفع كاش أو بالكارت لما طلبك يوصلك."}]'::jsonb, '{"shipping":{"titleEn":"Shipping Policy","titleAr":"سياسة الشحن","bodyEn":"We ship to all Egyptian governorates within 2–5 business days. Shipping fee EGP 120, free on orders over EGP 3,000. Cash or card on delivery. We call to confirm before shipping.","bodyAr":"بنشحن لكل محافظات مصر خلال 2–5 أيام عمل. رسوم الشحن 120 جنيه، ومجاني للطلبات فوق 3,000 جنيه. الدفع كاش أو بالكارت عند الاستلام، وبنكلمك للتأكيد قبل الشحن."},"returns":{"titleEn":"Returns & Exchange","titleAr":"الاسترجاع والاستبدال","bodyEn":"Return or exchange within 14 days of delivery if the product is in original condition with all accessories. Manufacturing defects: return shipping is on us. Start via WhatsApp with your order number.","bodyAr":"تقدر ترجع أو تبدل خلال 14 يوم من الاستلام لو المنتج بحالته الأصلية وبكل ملحقاته. عيوب الصناعة: شحن الاسترجاع علينا. ابدأ من واتساب برقم الطلب."},"privacy":{"titleEn":"Privacy Policy","titleAr":"سياسة الخصوصية","bodyEn":"We use your data (name, phone, address) only to deliver your order and contact you about it. We never sell it; it is shared only with the shipping company.","bodyAr":"بنستخدم بياناتك (الاسم، الموبايل، العنوان) لتوصيل طلبك والتواصل معاك بخصوصه فقط، ومش بنبيعها، وبتتشارك مع شركة الشحن بس."},"terms":{"titleEn":"Terms of Service","titleAr":"الشروط والأحكام","bodyEn":"Prices are in EGP and may change. Orders are confirmed by phone call. Product photos are illustrative; colors may vary slightly.","bodyAr":"الأسعار بالجنيه المصري وقابلة للتغيير. تأكيد الطلب بيتم بمكالمة تليفونية. صور المنتجات توضيحية ودرجات الألوان قد تختلف بسيطاً."},"warranty":{"titleEn":"Warranty","titleAr":"الضمان","bodyEn":"Selected products include warranty against manufacturing defects; duration is stated in each product specifications. Keep your order number as proof.","bodyAr":"منتجات مختارة تشمل ضمان ضد عيوب الصناعة، ومدته مكتوبة في مواصفات كل منتج. احتفظ برقم الطلب كإثبات."}}'::jsonb)
on conflict (id) do update set version=excluded.version, settings=excluded.settings,
  hero=excluded.hero, home_texts=excluded.home_texts, trust=excluded.trust, policies=excluded.policies;

insert into public.categories (id, slug, name_en, name_ar, image_url, is_hidden, sort_order) values
  ('cat-floor-mats', 'floor-mats', 'Floor Mats', 'دواسات أرضية', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=80', false, 1),
  ('cat-trunk-mats', 'trunk-mats', 'Trunk Mats', 'دواسات شنطة', 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80', false, 2),
  ('cat-dashboard-mats', 'dashboard-mats', 'Dashboard Mats', 'دواسات تابلوه', 'https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=900&q=80', false, 3),
  ('cat-sunshades', 'sunshades', 'Sunshades', 'شماسات', 'https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=900&q=80', false, 4),
  ('cat-car-covers', 'car-covers', 'Car Covers', 'أغطية سيارات', 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=900&q=80', false, 5),
  ('cat-steering-wheel-covers', 'steering-wheel-covers', 'Steering Wheel Covers', 'أغطية دركسيون', 'https://images.unsplash.com/photo-1617531653332-bd46c24f2068?auto=format&fit=crop&w=900&q=80', false, 6),
  ('cat-key-covers', 'key-covers', 'Key Covers', 'أغطية مفاتيح', 'https://images.unsplash.com/photo-1621135802920-133df287f89c?auto=format&fit=crop&w=900&q=80', false, 7),
  ('cat-accessories', 'accessories', 'Accessories', 'إكسسوارات', 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?auto=format&fit=crop&w=900&q=80', false, 8)
on conflict (id) do update set slug=excluded.slug, name_en=excluded.name_en, name_ar=excluded.name_ar,
  image_url=excluded.image_url, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;

insert into public.car_brands (id, slug, name_en, name_ar, logo_url, desc_en, desc_ar, featured, is_hidden, sort_order) values
  ('brand-audi', 'audi', 'Audi', 'Audi', 'https://cdn.simpleicons.org/audi/ffffff', 'Accessories compatible with Audi — precise fit, durable materials.', 'إكسسوارات متوافقة مع Audi — مقاسات مظبوطة وخامات تعيش.', true, false, 1),
  ('brand-baic', 'baic', 'BAIC', 'BAIC', '', 'Accessories compatible with BAIC — precise fit, durable materials.', 'إكسسوارات متوافقة مع BAIC — مقاسات مظبوطة وخامات تعيش.', false, false, 2),
  ('brand-bmw', 'bmw', 'BMW', 'BMW', 'https://cdn.simpleicons.org/bmw/ffffff', 'Accessories compatible with BMW — precise fit, durable materials.', 'إكسسوارات متوافقة مع BMW — مقاسات مظبوطة وخامات تعيش.', true, false, 3),
  ('brand-byd', 'byd', 'BYD', 'BYD', '', 'Accessories compatible with BYD — precise fit, durable materials.', 'إكسسوارات متوافقة مع BYD — مقاسات مظبوطة وخامات تعيش.', true, false, 4),
  ('brand-changan', 'changan', 'Changan', 'Changan', '', 'Accessories compatible with Changan — precise fit, durable materials.', 'إكسسوارات متوافقة مع Changan — مقاسات مظبوطة وخامات تعيش.', false, false, 5),
  ('brand-chery', 'chery', 'Chery', 'Chery', '', 'Accessories compatible with Chery — precise fit, durable materials.', 'إكسسوارات متوافقة مع Chery — مقاسات مظبوطة وخامات تعيش.', false, false, 6),
  ('brand-chevrolet', 'chevrolet', 'Chevrolet', 'Chevrolet', 'https://cdn.simpleicons.org/chevrolet/ffffff', 'Accessories compatible with Chevrolet — precise fit, durable materials.', 'إكسسوارات متوافقة مع Chevrolet — مقاسات مظبوطة وخامات تعيش.', false, false, 7),
  ('brand-citroen', 'citroen', 'Citroën', 'Citroën', 'https://cdn.simpleicons.org/citroen/ffffff', 'Accessories compatible with Citroën — precise fit, durable materials.', 'إكسسوارات متوافقة مع Citroën — مقاسات مظبوطة وخامات تعيش.', false, false, 8),
  ('brand-cupra', 'cupra', 'CUPRA', 'CUPRA', '', 'Accessories compatible with CUPRA — precise fit, durable materials.', 'إكسسوارات متوافقة مع CUPRA — مقاسات مظبوطة وخامات تعيش.', true, false, 9),
  ('brand-fiat', 'fiat', 'Fiat', 'Fiat', 'https://cdn.simpleicons.org/fiat/ffffff', 'Accessories compatible with Fiat — precise fit, durable materials.', 'إكسسوارات متوافقة مع Fiat — مقاسات مظبوطة وخامات تعيش.', false, false, 10),
  ('brand-ford', 'ford', 'Ford', 'Ford', 'https://cdn.simpleicons.org/ford/ffffff', 'Accessories compatible with Ford — precise fit, durable materials.', 'إكسسوارات متوافقة مع Ford — مقاسات مظبوطة وخامات تعيش.', false, false, 11),
  ('brand-forthing', 'forthing', 'Forthing', 'Forthing', '', 'Accessories compatible with Forthing — precise fit, durable materials.', 'إكسسوارات متوافقة مع Forthing — مقاسات مظبوطة وخامات تعيش.', false, false, 12),
  ('brand-geely', 'geely', 'Geely', 'Geely', '', 'Accessories compatible with Geely — precise fit, durable materials.', 'إكسسوارات متوافقة مع Geely — مقاسات مظبوطة وخامات تعيش.', false, false, 13),
  ('brand-haval', 'haval', 'Haval', 'Haval', '', 'Accessories compatible with Haval — precise fit, durable materials.', 'إكسسوارات متوافقة مع Haval — مقاسات مظبوطة وخامات تعيش.', false, false, 14),
  ('brand-hyundai', 'hyundai', 'Hyundai', 'Hyundai', 'https://cdn.simpleicons.org/hyundai/ffffff', 'Accessories compatible with Hyundai — precise fit, durable materials.', 'إكسسوارات متوافقة مع Hyundai — مقاسات مظبوطة وخامات تعيش.', true, false, 15),
  ('brand-jeep', 'jeep', 'Jeep', 'Jeep', 'https://cdn.simpleicons.org/jeep/ffffff', 'Accessories compatible with Jeep — precise fit, durable materials.', 'إكسسوارات متوافقة مع Jeep — مقاسات مظبوطة وخامات تعيش.', true, false, 16),
  ('brand-jetour', 'jetour', 'Jetour', 'Jetour', '', 'Accessories compatible with Jetour — precise fit, durable materials.', 'إكسسوارات متوافقة مع Jetour — مقاسات مظبوطة وخامات تعيش.', false, false, 17),
  ('brand-kia', 'kia', 'Kia', 'Kia', 'https://cdn.simpleicons.org/kia/ffffff', 'Accessories compatible with Kia — precise fit, durable materials.', 'إكسسوارات متوافقة مع Kia — مقاسات مظبوطة وخامات تعيش.', true, false, 18),
  ('brand-mercedes-benz', 'mercedes-benz', 'Mercedes-Benz', 'Mercedes-Benz', 'https://cdn.jsdelivr.net/npm/simple-icons@13/icons/mercedes.svg', 'Accessories compatible with Mercedes-Benz — precise fit, durable materials.', 'إكسسوارات متوافقة مع Mercedes-Benz — مقاسات مظبوطة وخامات تعيش.', true, false, 19),
  ('brand-mg', 'mg', 'MG', 'MG', 'https://cdn.simpleicons.org/mg/ffffff', 'Accessories compatible with MG — precise fit, durable materials.', 'إكسسوارات متوافقة مع MG — مقاسات مظبوطة وخامات تعيش.', false, false, 20),
  ('brand-mitsubishi', 'mitsubishi', 'Mitsubishi', 'Mitsubishi', 'https://cdn.simpleicons.org/mitsubishi/ffffff', 'Accessories compatible with Mitsubishi — precise fit, durable materials.', 'إكسسوارات متوافقة مع Mitsubishi — مقاسات مظبوطة وخامات تعيش.', false, false, 21),
  ('brand-nissan', 'nissan', 'Nissan', 'Nissan', 'https://cdn.simpleicons.org/nissan/ffffff', 'Accessories compatible with Nissan — precise fit, durable materials.', 'إكسسوارات متوافقة مع Nissan — مقاسات مظبوطة وخامات تعيش.', false, false, 22),
  ('brand-opel', 'opel', 'Opel', 'Opel', 'https://cdn.simpleicons.org/opel/ffffff', 'Accessories compatible with Opel — precise fit, durable materials.', 'إكسسوارات متوافقة مع Opel — مقاسات مظبوطة وخامات تعيش.', false, false, 23),
  ('brand-peugeot', 'peugeot', 'Peugeot', 'Peugeot', 'https://cdn.simpleicons.org/peugeot/ffffff', 'Accessories compatible with Peugeot — precise fit, durable materials.', 'إكسسوارات متوافقة مع Peugeot — مقاسات مظبوطة وخامات تعيش.', false, false, 24),
  ('brand-porsche', 'porsche', 'Porsche', 'Porsche', 'https://cdn.simpleicons.org/porsche/ffffff', 'Accessories compatible with Porsche — precise fit, durable materials.', 'إكسسوارات متوافقة مع Porsche — مقاسات مظبوطة وخامات تعيش.', true, false, 25),
  ('brand-range-rover', 'range-rover', 'Range Rover', 'Range Rover', 'https://cdn.jsdelivr.net/npm/simple-icons@13/icons/landrover.svg', 'Accessories compatible with Range Rover — precise fit, durable materials.', 'إكسسوارات متوافقة مع Range Rover — مقاسات مظبوطة وخامات تعيش.', true, false, 26),
  ('brand-renault', 'renault', 'Renault', 'Renault', 'https://cdn.simpleicons.org/renault/ffffff', 'Accessories compatible with Renault — precise fit, durable materials.', 'إكسسوارات متوافقة مع Renault — مقاسات مظبوطة وخامات تعيش.', false, false, 27),
  ('brand-seat', 'seat', 'SEAT', 'SEAT', 'https://cdn.simpleicons.org/seat/ffffff', 'Accessories compatible with SEAT — precise fit, durable materials.', 'إكسسوارات متوافقة مع SEAT — مقاسات مظبوطة وخامات تعيش.', false, false, 28),
  ('brand-skoda', 'skoda', 'Skoda', 'Skoda', 'https://cdn.simpleicons.org/skoda/ffffff', 'Accessories compatible with Skoda — precise fit, durable materials.', 'إكسسوارات متوافقة مع Skoda — مقاسات مظبوطة وخامات تعيش.', false, false, 29),
  ('brand-soueast', 'soueast', 'Soueast', 'Soueast', '', 'Accessories compatible with Soueast — precise fit, durable materials.', 'إكسسوارات متوافقة مع Soueast — مقاسات مظبوطة وخامات تعيش.', false, false, 30),
  ('brand-suzuki', 'suzuki', 'Suzuki', 'Suzuki', 'https://cdn.simpleicons.org/suzuki/ffffff', 'Accessories compatible with Suzuki — precise fit, durable materials.', 'إكسسوارات متوافقة مع Suzuki — مقاسات مظبوطة وخامات تعيش.', false, false, 31),
  ('brand-toyota', 'toyota', 'Toyota', 'Toyota', 'https://cdn.simpleicons.org/toyota/ffffff', 'Accessories compatible with Toyota — precise fit, durable materials.', 'إكسسوارات متوافقة مع Toyota — مقاسات مظبوطة وخامات تعيش.', true, false, 32),
  ('brand-volkswagen', 'volkswagen', 'Volkswagen', 'Volkswagen', 'https://cdn.simpleicons.org/volkswagen/ffffff', 'Accessories compatible with Volkswagen — precise fit, durable materials.', 'إكسسوارات متوافقة مع Volkswagen — مقاسات مظبوطة وخامات تعيش.', true, false, 33)
on conflict (id) do update set slug=excluded.slug, name_en=excluded.name_en, name_ar=excluded.name_ar,
  logo_url=excluded.logo_url, desc_en=excluded.desc_en, desc_ar=excluded.desc_ar,
  featured=excluded.featured, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;

insert into public.brand_models (id, brand_id, name, sort_order) values
  ('audi-a3', 'brand-audi', 'A3', 1),
  ('audi-a4', 'brand-audi', 'A4', 2),
  ('audi-a6', 'brand-audi', 'A6', 3),
  ('audi-q3', 'brand-audi', 'Q3', 4),
  ('audi-q5', 'brand-audi', 'Q5', 5),
  ('audi-q7', 'brand-audi', 'Q7', 6),
  ('baic-bj40', 'brand-baic', 'BJ40', 1),
  ('baic-x55', 'brand-baic', 'X55', 2),
  ('baic-eu5', 'brand-baic', 'EU5', 3),
  ('bmw-320i', 'brand-bmw', '320i', 1),
  ('bmw-520i', 'brand-bmw', '520i', 2),
  ('bmw-x1', 'brand-bmw', 'X1', 3),
  ('bmw-x3', 'brand-bmw', 'X3', 4),
  ('bmw-x5', 'brand-bmw', 'X5', 5),
  ('bmw-x6', 'brand-bmw', 'X6', 6),
  ('byd-atto-3', 'brand-byd', 'Atto 3', 1),
  ('byd-han', 'brand-byd', 'Han', 2),
  ('byd-tang', 'brand-byd', 'Tang', 3),
  ('byd-seal', 'brand-byd', 'Seal', 4),
  ('byd-song-plus', 'brand-byd', 'Song Plus', 5),
  ('changan-cs35', 'brand-changan', 'CS35', 1),
  ('changan-cs55', 'brand-changan', 'CS55', 2),
  ('changan-cs75', 'brand-changan', 'CS75', 3),
  ('changan-eado', 'brand-changan', 'Eado', 4),
  ('chery-tiggo-7', 'brand-chery', 'Tiggo 7', 1),
  ('chery-tiggo-8', 'brand-chery', 'Tiggo 8', 2),
  ('chery-arrizo-5', 'brand-chery', 'Arrizo 5', 3),
  ('chevrolet-optra', 'brand-chevrolet', 'Optra', 1),
  ('chevrolet-aveo', 'brand-chevrolet', 'Aveo', 2),
  ('chevrolet-captiva', 'brand-chevrolet', 'Captiva', 3),
  ('chevrolet-cruze', 'brand-chevrolet', 'Cruze', 4),
  ('citroen-c3', 'brand-citroen', 'C3', 1),
  ('citroen-c4', 'brand-citroen', 'C4', 2),
  ('citroen-c5-aircross', 'brand-citroen', 'C5 Aircross', 3),
  ('cupra-formentor', 'brand-cupra', 'Formentor', 1),
  ('cupra-leon', 'brand-cupra', 'Leon', 2),
  ('cupra-born', 'brand-cupra', 'Born', 3),
  ('cupra-ateca', 'brand-cupra', 'Ateca', 4),
  ('fiat-tipo', 'brand-fiat', 'Tipo', 1),
  ('fiat-500', 'brand-fiat', '500', 2),
  ('fiat-doblo', 'brand-fiat', 'Doblo', 3),
  ('ford-focus', 'brand-ford', 'Focus', 1),
  ('ford-fiesta', 'brand-ford', 'Fiesta', 2),
  ('ford-explorer', 'brand-ford', 'Explorer', 3),
  ('ford-f-150', 'brand-ford', 'F-150', 4),
  ('forthing-t5-evo', 'brand-forthing', 'T5 EVO', 1),
  ('forthing-u-tour', 'brand-forthing', 'U-Tour', 2),
  ('geely-emgrand', 'brand-geely', 'Emgrand', 1),
  ('geely-coolray', 'brand-geely', 'Coolray', 2),
  ('geely-azkarra', 'brand-geely', 'Azkarra', 3),
  ('haval-h6', 'brand-haval', 'H6', 1),
  ('haval-jolion', 'brand-haval', 'Jolion', 2),
  ('haval-dargo', 'brand-haval', 'Dargo', 3),
  ('hyundai-elantra', 'brand-hyundai', 'Elantra', 1),
  ('hyundai-tucson', 'brand-hyundai', 'Tucson', 2),
  ('hyundai-accent', 'brand-hyundai', 'Accent', 3),
  ('hyundai-santa-fe', 'brand-hyundai', 'Santa Fe', 4),
  ('hyundai-i10', 'brand-hyundai', 'i10', 5),
  ('jeep-grand-cherokee', 'brand-jeep', 'Grand Cherokee', 1),
  ('jeep-wrangler', 'brand-jeep', 'Wrangler', 2),
  ('jeep-renegade', 'brand-jeep', 'Renegade', 3),
  ('jeep-compass', 'brand-jeep', 'Compass', 4),
  ('jetour-x70', 'brand-jetour', 'X70', 1),
  ('jetour-x90', 'brand-jetour', 'X90', 2),
  ('jetour-dashing', 'brand-jetour', 'Dashing', 3),
  ('kia-cerato', 'brand-kia', 'Cerato', 1),
  ('kia-sportage', 'brand-kia', 'Sportage', 2),
  ('kia-sorento', 'brand-kia', 'Sorento', 3),
  ('kia-rio', 'brand-kia', 'Rio', 4),
  ('kia-k5', 'brand-kia', 'K5', 5),
  ('mercedes-benz-c180', 'brand-mercedes-benz', 'C180', 1),
  ('mercedes-benz-c200', 'brand-mercedes-benz', 'C200', 2),
  ('mercedes-benz-e200', 'brand-mercedes-benz', 'E200', 3),
  ('mercedes-benz-glc', 'brand-mercedes-benz', 'GLC', 4),
  ('mercedes-benz-gle', 'brand-mercedes-benz', 'GLE', 5),
  ('mercedes-benz-a200', 'brand-mercedes-benz', 'A200', 6),
  ('mg-mg5', 'brand-mg', 'MG5', 1),
  ('mg-mg6', 'brand-mg', 'MG6', 2),
  ('mg-zs', 'brand-mg', 'ZS', 3),
  ('mg-hs', 'brand-mg', 'HS', 4),
  ('mg-rx5', 'brand-mg', 'RX5', 5),
  ('mitsubishi-lancer', 'brand-mitsubishi', 'Lancer', 1),
  ('mitsubishi-outlander', 'brand-mitsubishi', 'Outlander', 2),
  ('mitsubishi-pajero', 'brand-mitsubishi', 'Pajero', 3),
  ('mitsubishi-asx', 'brand-mitsubishi', 'ASX', 4),
  ('nissan-sunny', 'brand-nissan', 'Sunny', 1),
  ('nissan-qashqai', 'brand-nissan', 'Qashqai', 2),
  ('nissan-patrol', 'brand-nissan', 'Patrol', 3),
  ('nissan-altima', 'brand-nissan', 'Altima', 4),
  ('opel-astra', 'brand-opel', 'Astra', 1),
  ('opel-insignia', 'brand-opel', 'Insignia', 2),
  ('opel-crossland', 'brand-opel', 'Crossland', 3),
  ('opel-corsa', 'brand-opel', 'Corsa', 4),
  ('peugeot-301', 'brand-peugeot', '301', 1),
  ('peugeot-308', 'brand-peugeot', '308', 2),
  ('peugeot-3008', 'brand-peugeot', '3008', 3),
  ('peugeot-5008', 'brand-peugeot', '5008', 4),
  ('porsche-911', 'brand-porsche', '911', 1),
  ('porsche-cayenne', 'brand-porsche', 'Cayenne', 2),
  ('porsche-macan', 'brand-porsche', 'Macan', 3),
  ('porsche-panamera', 'brand-porsche', 'Panamera', 4),
  ('porsche-taycan', 'brand-porsche', 'Taycan', 5),
  ('range-rover-evoque', 'brand-range-rover', 'Evoque', 1),
  ('range-rover-sport', 'brand-range-rover', 'Sport', 2),
  ('range-rover-velar', 'brand-range-rover', 'Velar', 3),
  ('range-rover-vogue', 'brand-range-rover', 'Vogue', 4),
  ('renault-megane', 'brand-renault', 'Megane', 1),
  ('renault-duster', 'brand-renault', 'Duster', 2),
  ('renault-logan', 'brand-renault', 'Logan', 3),
  ('renault-kadjar', 'brand-renault', 'Kadjar', 4),
  ('seat-leon', 'brand-seat', 'Leon', 1),
  ('seat-ibiza', 'brand-seat', 'Ibiza', 2),
  ('seat-ateca', 'brand-seat', 'Ateca', 3),
  ('seat-arona', 'brand-seat', 'Arona', 4),
  ('skoda-octavia', 'brand-skoda', 'Octavia', 1),
  ('skoda-superb', 'brand-skoda', 'Superb', 2),
  ('skoda-kodiaq', 'brand-skoda', 'Kodiaq', 3),
  ('skoda-fabia', 'brand-skoda', 'Fabia', 4),
  ('soueast-dx7', 'brand-soueast', 'DX7', 1),
  ('soueast-dx3', 'brand-soueast', 'DX3', 2),
  ('soueast-s07', 'brand-soueast', 'S07', 3),
  ('suzuki-swift', 'brand-suzuki', 'Swift', 1),
  ('suzuki-vitara', 'brand-suzuki', 'Vitara', 2),
  ('suzuki-ciaz', 'brand-suzuki', 'Ciaz', 3),
  ('suzuki-jimny', 'brand-suzuki', 'Jimny', 4),
  ('toyota-corolla', 'brand-toyota', 'Corolla', 1),
  ('toyota-camry', 'brand-toyota', 'Camry', 2),
  ('toyota-rav4', 'brand-toyota', 'RAV4', 3),
  ('toyota-land-cruiser', 'brand-toyota', 'Land Cruiser', 4),
  ('toyota-yaris', 'brand-toyota', 'Yaris', 5),
  ('volkswagen-golf', 'brand-volkswagen', 'Golf', 1),
  ('volkswagen-passat', 'brand-volkswagen', 'Passat', 2),
  ('volkswagen-tiguan', 'brand-volkswagen', 'Tiguan', 3),
  ('volkswagen-polo', 'brand-volkswagen', 'Polo', 4),
  ('volkswagen-touareg', 'brand-volkswagen', 'Touareg', 5)
on conflict (brand_id, name) do update set sort_order=excluded.sort_order;

insert into public.products (id, slug, category_id, name_en, name_ar, price, compare_at, stock,
  best_seller, featured, is_hidden, sort_order, options, desc_en, desc_ar, specs) values
  ('p1', 'precision-tpe-floor-mat-set', 'cat-floor-mats', 'Precision TPE Floor Mat Set', 'طقم دواسات TPE دقيق', 2450, 3100, 24, true, true, false, 1, '["Black","Graphite"]'::jsonb, 'Precision TPE Floor Mat Set — premium quality, precise fit, cash on delivery.', 'طقم دواسات TPE مقصوص بالليزر على مقاس عربيتك بالظبط، حواف عالية تحجز المية والتراب، وسطح مانع للانزلاق.', '[{"kAr":"الخامة","vAr":"TPE صديق للبيئة","kEn":"الخامة","vEn":"TPE صديق للبيئة"},{"kAr":"القطع","vAr":"5 قطع","kEn":"القطع","vEn":"5 قطع"},{"kAr":"التنضيف","vAr":"يتغسل بالماء","kEn":"التنضيف","vEn":"يتغسل بالماء"},{"kAr":"الضمان","vAr":"سنة","kEn":"الضمان","vEn":"سنة"}]'::jsonb),
  ('p2', 'leather-floor-mat-set', 'cat-floor-mats', 'Luxury Leather Floor Mat Set', 'طقم دواسات جلد فاخر', 3890, 4600, 12, true, true, false, 2, '["Black / Red stitch","Black / Silver stitch"]'::jsonb, 'Luxury Leather Floor Mat Set — premium quality, precise fit, cash on delivery.', 'دواسات جلد فاخرة بخياطة يدوية وتغطية كاملة لأرضية العربية، شكل رياضي وحماية كاملة.', '[{"kAr":"الخامة","vAr":"جلد صناعي فاخر","kEn":"الخامة","vEn":"جلد صناعي فاخر"},{"kAr":"القطع","vAr":"5 قطع","kEn":"القطع","vEn":"5 قطع"},{"kAr":"الضمان","vAr":"سنتين","kEn":"الضمان","vEn":"سنتين"}]'::jsonb),
  ('p3', 'all-weather-rubber-mats', 'cat-floor-mats', 'All-Weather Rubber Mats', 'دواسات مطاط لكل الفصول', 1290, 0, 40, false, false, false, 3, '["Black","Grey"]'::jsonb, 'All-Weather Rubber Mats — premium quality, precise fit, cash on delivery.', 'دواسات مطاط تقيلة لكل الفصول، مجاري عميقة للمية والطين وثبات كامل تحت رجلك.', '[{"kAr":"الخامة","vAr":"مطاط طبيعي","kEn":"الخامة","vEn":"مطاط طبيعي"},{"kAr":"القطع","vAr":"4 قطع","kEn":"القطع","vEn":"4 قطع"}]'::jsonb),
  ('p4', 'custom-trunk-mat', 'cat-trunk-mats', 'Custom Trunk Mat', 'دواسة شنطة على المقاس', 1650, 1990, 18, true, true, false, 4, '["Black"]'::jsonb, 'Custom Trunk Mat — premium quality, precise fit, cash on delivery.', 'دواسة شنطة مقصوصة على المقاس، تحمي فرش الشنطة من المية والخدوش وسهلة التنضيف.', '[{"kAr":"الخامة","vAr":"TPE","kEn":"الخامة","vEn":"TPE"},{"kAr":"الحواف","vAr":"عالية 3 سم","kEn":"الحواف","vEn":"عالية 3 سم"}]'::jsonb),
  ('p5', 'cargo-liner-pro', 'cat-trunk-mats', 'Cargo Liner Pro', 'بطانة شنطة برو', 2100, 0, 9, false, false, false, 5, '["Black","Beige"]'::jsonb, 'Cargo Liner Pro — premium quality, precise fit, cash on delivery.', 'بطانة شنطة كاملة بحواف جانبية، مثالية للرحلات ونقل الحاجات التقيلة.', '[{"kAr":"الخامة","vAr":"PVC مقوى","kEn":"الخامة","vEn":"PVC مقوى"},{"kAr":"مقاومة الماء","vAr":"كاملة","kEn":"مقاومة الماء","vEn":"كاملة"}]'::jsonb),
  ('p6', 'dashboard-mat-suede', 'cat-dashboard-mats', 'Suede Dashboard Mat', 'دواسة تابلوه شامواه', 690, 890, 35, false, false, false, 6, '["Black","Dark Grey"]'::jsonb, 'Suede Dashboard Mat — premium quality, precise fit, cash on delivery.', 'دواسة تابلوه شامواه تقلل انعكاس الشمس وتحمي التابلوه من التشقق والحرارة.', '[{"kAr":"الخامة","vAr":"شامواه","kEn":"الخامة","vEn":"شامواه"},{"kAr":"التثبيت","vAr":"بدون لاصق","kEn":"التثبيت","vEn":"بدون لاصق"}]'::jsonb),
  ('p7', 'carbon-dashboard-cover', 'cat-dashboard-mats', 'Carbon Look Dashboard Cover', 'غطاء تابلوه كاربون', 980, 0, 0, false, false, false, 7, '["Carbon Black"]'::jsonb, 'Carbon Look Dashboard Cover — premium quality, precise fit, cash on delivery.', 'غطاء تابلوه بمظهر كاربون فايبر رياضي، قص دقيق لفتحات التكييف والسماعات.', '[{"kAr":"الخامة","vAr":"ألياف صناعية","kEn":"الخامة","vEn":"ألياف صناعية"},{"kAr":"الشكل","vAr":"Carbon","kEn":"الشكل","vEn":"Carbon"}]'::jsonb),
  ('p8', 'thermal-shield-sunshade', 'cat-sunshades', 'Thermal Shield Sunshade', 'شماسة عاكسة للحرارة', 590, 750, 60, true, true, false, 8, '["Silver","Black"]'::jsonb, 'Thermal Shield Sunshade — premium quality, precise fit, cash on delivery.', 'شماسة عاكسة للحرارة تخفض حرارة العربية من جوه بشكل ملحوظ، تتطوى في ثواني.', '[{"kAr":"العزل","vAr":"طبقة ألومنيوم","kEn":"العزل","vEn":"طبقة ألومنيوم"},{"kAr":"المقاس","vAr":"قابل للتعديل","kEn":"المقاس","vEn":"قابل للتعديل"}]'::jsonb),
  ('p9', 'magnetic-window-shades', 'cat-sunshades', 'Magnetic Window Shades — Set of 4', 'ستائر شبابيك مغناطيسية', 1150, 1400, 22, false, false, false, 9, '["Black Mesh"]'::jsonb, 'Magnetic Window Shades — Set of 4 — premium quality, precise fit, cash on delivery.', 'ستائر شبك مغناطيسية للشبابيك، خصوصية وحماية من الشمس ولسه تقدر تفتح الشباك.', '[{"kAr":"القطع","vAr":"4","kEn":"القطع","vEn":"4"},{"kAr":"التثبيت","vAr":"مغناطيس","kEn":"التثبيت","vEn":"مغناطيس"}]'::jsonb),
  ('p10', 'premium-car-cover', 'cat-car-covers', 'Premium All-Weather Car Cover', 'غطاء سيارة لكل الفصول', 3200, 3950, 14, true, true, false, 10, '["Sedan","SUV"]'::jsonb, 'Premium All-Weather Car Cover — premium quality, precise fit, cash on delivery.', 'غطاء عربية كامل ضد الشمس والمطر والتراب، بطانة ناعمة من جوه متخدش الدهان.', '[{"kAr":"الطبقات","vAr":"5 طبقات","kEn":"الطبقات","vEn":"5 طبقات"},{"kAr":"مقاومة الماء","vAr":"عالية","kEn":"مقاومة الماء","vEn":"عالية"},{"kAr":"الضمان","vAr":"سنة","kEn":"الضمان","vEn":"سنة"}]'::jsonb),
  ('p11', 'indoor-show-cover', 'cat-car-covers', 'Indoor Show Cover', 'غطاء داخلي فاخر', 4500, 0, 6, false, false, false, 11, '["Black","Silver"]'::jsonb, 'Indoor Show Cover — premium quality, precise fit, cash on delivery.', 'غطاء داخلي فاخر للجراج والعرض، قماش مطاطي ياخد شكل العربية بالظبط.', '[{"kAr":"الخامة","vAr":"قماش مطاطي","kEn":"الخامة","vEn":"قماش مطاطي"},{"kAr":"الاستخدام","vAr":"داخلي","kEn":"الاستخدام","vEn":"داخلي"}]'::jsonb),
  ('p12', 'alcantara-steering-cover', 'cat-steering-wheel-covers', 'Alcantara Steering Wheel Cover', 'غطاء دركسيون ألكانتارا', 850, 1100, 28, true, true, false, 12, '["Black","Black / Red"]'::jsonb, 'Alcantara Steering Wheel Cover — premium quality, precise fit, cash on delivery.', 'غطاء دركسيون ألكانتارا بقبضة رياضية، إحساس فاخر وثبات في الإيد.', '[{"kAr":"الخامة","vAr":"ألكانتارا","kEn":"الخامة","vEn":"ألكانتارا"},{"kAr":"القطر","vAr":"38 سم","kEn":"القطر","vEn":"38 سم"}]'::jsonb),
  ('p13', 'leather-steering-cover', 'cat-steering-wheel-covers', 'Hand-Stitched Leather Steering Cover', 'غطاء دركسيون جلد طبيعي', 720, 0, 3, false, false, false, 13, '["Black","Brown"]'::jsonb, 'Hand-Stitched Leather Steering Cover — premium quality, precise fit, cash on delivery.', 'غطاء دركسيون جلد طبيعي بخياطة يدوية، بيتركب بإحكام من غير ما يزحلق.', '[{"kAr":"الخامة","vAr":"جلد طبيعي","kEn":"الخامة","vEn":"جلد طبيعي"},{"kAr":"الخياطة","vAr":"يدوية","kEn":"الخياطة","vEn":"يدوية"}]'::jsonb),
  ('p14', 'forged-carbon-key-shell', 'cat-key-covers', 'Forged Carbon Key Shell', 'جراب مفتاح كاربون', 640, 820, 45, true, true, false, 14, '["Carbon Black","Carbon Red"]'::jsonb, 'Forged Carbon Key Shell — premium quality, precise fit, cash on delivery.', 'جراب مفتاح كاربون فايبر حقيقي، خفيف وقوي وبيحمي الريموت من الخبطات.', '[{"kAr":"الخامة","vAr":"كاربون فايبر","kEn":"الخامة","vEn":"كاربون فايبر"},{"kAr":"الوزن","vAr":"18 جرام","kEn":"الوزن","vEn":"18 جرام"}]'::jsonb),
  ('p15', 'leather-key-case', 'cat-key-covers', 'Leather Key Case', 'جراب مفتاح جلد', 380, 0, 70, false, false, false, 15, '["Black","Tan"]'::jsonb, 'Leather Key Case — premium quality, precise fit, cash on delivery.', 'جراب مفتاح جلد أنيق بسلسلة معدن، حماية وشكل شيك في جيبك.', '[{"kAr":"الخامة","vAr":"جلد","kEn":"الخامة","vEn":"جلد"},{"kAr":"الإغلاق","vAr":"سوستة","kEn":"الإغلاق","vEn":"سوستة"}]'::jsonb),
  ('p16', 'wireless-carplay-box', 'cat-accessories', 'Wireless CarPlay AI Box Pro', 'جهاز CarPlay وايرلس برو', 6850, 7900, 11, true, true, false, 16, '["4GB / 64GB","8GB / 128GB"]'::jsonb, 'Wireless CarPlay AI Box Pro — premium quality, precise fit, cash on delivery.', 'حوّل شاشة عربيتك لسمارت: CarPlay وAndroid Auto وايرلس وتطبيقات على الشاشة الأصلية.', '[{"kAr":"النظام","vAr":"Android 13","kEn":"النظام","vEn":"Android 13"},{"kAr":"التوصيل","vAr":"USB / Type-C","kEn":"التوصيل","vEn":"USB / Type-C"},{"kAr":"الضمان","vAr":"سنة","kEn":"الضمان","vEn":"سنة"}]'::jsonb),
  ('p17', 'magnetic-vent-mount', 'cat-accessories', 'CNC Magnetic Vent Mount', 'حامل موبايل مغناطيسي', 450, 590, 80, false, false, false, 17, '["Black","Silver"]'::jsonb, 'CNC Magnetic Vent Mount — premium quality, precise fit, cash on delivery.', 'حامل موبايل مغناطيسي ألومنيوم، ثبات قوي حتى في المطبات وتركيب في ثانية.', '[{"kAr":"الخامة","vAr":"ألومنيوم CNC","kEn":"الخامة","vEn":"ألومنيوم CNC"},{"kAr":"المغناطيس","vAr":"N52","kEn":"المغناطيس","vEn":"N52"}]'::jsonb),
  ('p18', 'cabin-diffuser', 'cat-accessories', 'Anodized Cabin Diffuser', 'فواحة صالون معدنية', 520, 0, 38, false, false, false, 18, '["Oud","Ocean","Leather"]'::jsonb, 'Anodized Cabin Diffuser — premium quality, precise fit, cash on delivery.', 'فواحة عربية معدنية بروائح فاخرة تدوم أسابيع، تصميم بسيط يليق بأي صالون.', '[{"kAr":"الخامة","vAr":"ألومنيوم","kEn":"الخامة","vEn":"ألومنيوم"},{"kAr":"الدوام","vAr":"حتى 45 يوم","kEn":"الدوام","vEn":"حتى 45 يوم"}]'::jsonb),
  ('p19', 'led-interior-light-kit', 'cat-accessories', 'LED Interior Light Kit', 'طقم إضاءة داخلية LED', 990, 1250, 26, false, false, false, 19, '["Ice Blue","Warm White","RGB"]'::jsonb, 'LED Interior Light Kit — premium quality, precise fit, cash on delivery.', 'طقم إضاءة داخلية LED بألوان قابلة للتغيير، تركيب سهل من غير قص أسلاك.', '[{"kAr":"التحكم","vAr":"ريموت + تطبيق","kEn":"التحكم","vEn":"ريموت + تطبيق"},{"kAr":"القطع","vAr":"4 شرائط","kEn":"القطع","vEn":"4 شرائط"}]'::jsonb),
  ('p20', 'seat-back-organizer', 'cat-accessories', 'Seat Back Organizer', 'منظم ظهر كرسي', 780, 950, 19, false, false, false, 20, '["Black"]'::jsonb, 'Seat Back Organizer — premium quality, precise fit, cash on delivery.', 'منظم ظهر كرسي بجيوب متعددة وحامل تابلت، يخلي العربية مرتبة في السفر.', '[{"kAr":"الخامة","vAr":"جلد صناعي","kEn":"الخامة","vEn":"جلد صناعي"},{"kAr":"الجيوب","vAr":"8 جيوب","kEn":"الجيوب","vEn":"8 جيوب"}]'::jsonb)
on conflict (id) do update set slug=excluded.slug, category_id=excluded.category_id,
  name_en=excluded.name_en, name_ar=excluded.name_ar, price=excluded.price,
  compare_at=excluded.compare_at, stock=excluded.stock, best_seller=excluded.best_seller,
  featured=excluded.featured, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order,
  options=excluded.options, desc_en=excluded.desc_en, desc_ar=excluded.desc_ar, specs=excluded.specs;

-- صور المنتجات (استبدال كامل للمنتجات المزروعة)
delete from public.product_images where product_id in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15', 'p16', 'p17', 'p18', 'p19', 'p20');
insert into public.product_images (product_id, url, sort_order) values
  ('p1', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=80', 1),
  ('p1', 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=900&q=80', 2),
  ('p1', 'https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=900&q=80', 3),
  ('p2', 'https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=900&q=80', 1),
  ('p2', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=80', 2),
  ('p2', 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80', 3),
  ('p3', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80', 1),
  ('p3', 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80', 2),
  ('p3', 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=80', 3),
  ('p4', 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80', 1),
  ('p4', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80', 2),
  ('p4', 'https://images.unsplash.com/photo-1471479917193-f00955256257?auto=format&fit=crop&w=900&q=80', 3),
  ('p5', 'https://images.unsplash.com/photo-1471479917193-f00955256257?auto=format&fit=crop&w=900&q=80', 1),
  ('p5', 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80', 2),
  ('p5', 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=900&q=80', 3),
  ('p6', 'https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=900&q=80', 1),
  ('p6', 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80', 2),
  ('p6', 'https://images.unsplash.com/photo-1600661653561-629509216228?auto=format&fit=crop&w=900&q=80', 3),
  ('p7', 'https://images.unsplash.com/photo-1600661653561-629509216228?auto=format&fit=crop&w=900&q=80', 1),
  ('p7', 'https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=900&q=80', 2),
  ('p7', 'https://images.unsplash.com/photo-1617531653332-bd46c24f2068?auto=format&fit=crop&w=900&q=80', 3),
  ('p8', 'https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=900&q=80', 1),
  ('p8', 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=900&q=80', 2),
  ('p8', 'https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=900&q=80', 3),
  ('p9', 'https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=900&q=80', 1),
  ('p9', 'https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=900&q=80', 2),
  ('p9', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80', 3),
  ('p10', 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=900&q=80', 1),
  ('p10', 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80', 2),
  ('p10', 'https://images.unsplash.com/photo-1525609004556-c46c7d6cf023?auto=format&fit=crop&w=900&q=80', 3),
  ('p11', 'https://images.unsplash.com/photo-1525609004556-c46c7d6cf023?auto=format&fit=crop&w=900&q=80', 1),
  ('p11', 'https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?auto=format&fit=crop&w=900&q=80', 2),
  ('p11', 'https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=900&q=80', 3),
  ('p12', 'https://images.unsplash.com/photo-1617531653332-bd46c24f2068?auto=format&fit=crop&w=900&q=80', 1),
  ('p12', 'https://images.unsplash.com/photo-1600661653561-629509216228?auto=format&fit=crop&w=900&q=80', 2),
  ('p12', 'https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=900&q=80', 3),
  ('p13', 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80', 1),
  ('p13', 'https://images.unsplash.com/photo-1617531653332-bd46c24f2068?auto=format&fit=crop&w=900&q=80', 2),
  ('p13', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=80', 3),
  ('p14', 'https://images.unsplash.com/photo-1621135802920-133df287f89c?auto=format&fit=crop&w=900&q=80', 1),
  ('p14', 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=900&q=80', 2),
  ('p14', 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=900&q=80', 3),
  ('p15', 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=900&q=80', 1),
  ('p15', 'https://images.unsplash.com/photo-1621135802920-133df287f89c?auto=format&fit=crop&w=900&q=80', 2),
  ('p15', 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=900&q=80', 3),
  ('p16', 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?auto=format&fit=crop&w=900&q=80', 1),
  ('p16', 'https://images.unsplash.com/photo-1600661653561-629509216228?auto=format&fit=crop&w=900&q=80', 2),
  ('p16', 'https://images.unsplash.com/photo-1489824904134-891ab64532f1?auto=format&fit=crop&w=900&q=80', 3),
  ('p17', 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=80', 1),
  ('p17', 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?auto=format&fit=crop&w=900&q=80', 2),
  ('p17', 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80', 3),
  ('p18', 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=900&q=80', 1),
  ('p18', 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=80', 2),
  ('p18', 'https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=900&q=80', 3),
  ('p19', 'https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?auto=format&fit=crop&w=900&q=80', 1),
  ('p19', 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?auto=format&fit=crop&w=900&q=80', 2),
  ('p19', 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80', 3),
  ('p20', 'https://images.unsplash.com/photo-1471479917193-f00955256257?auto=format&fit=crop&w=900&q=80', 1),
  ('p20', 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=80', 2),
  ('p20', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=80', 3);

-- توافق المنتجات مع الماركات والسنوات
delete from public.product_fitments where product_id in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15', 'p16', 'p17', 'p18', 'p19', 'p20');
insert into public.product_fitments (product_id, brand_id, model_id, year_from, year_to) values
  ('p1', 'brand-bmw', null, 2015, 2026),
  ('p1', 'brand-mercedes-benz', null, 2015, 2026),
  ('p1', 'brand-audi', null, 2015, 2026),
  ('p1', 'brand-volkswagen', null, 2015, 2026),
  ('p2', 'brand-porsche', null, 2015, 2026),
  ('p2', 'brand-range-rover', null, 2015, 2026),
  ('p2', 'brand-mercedes-benz', null, 2015, 2026),
  ('p4', 'brand-toyota', null, 2015, 2026),
  ('p4', 'brand-kia', null, 2015, 2026),
  ('p4', 'brand-hyundai', null, 2015, 2026),
  ('p4', 'brand-byd', null, 2015, 2026),
  ('p5', 'brand-jeep', null, 2015, 2026),
  ('p5', 'brand-range-rover', null, 2015, 2026),
  ('p5', 'brand-ford', null, 2015, 2026),
  ('p7', 'brand-bmw', null, 2015, 2026),
  ('p7', 'brand-audi', null, 2015, 2026),
  ('p7', 'brand-cupra', null, 2015, 2026),
  ('p9', 'brand-kia', null, 2015, 2026),
  ('p9', 'brand-hyundai', null, 2015, 2026),
  ('p9', 'brand-toyota', null, 2015, 2026),
  ('p9', 'brand-nissan', null, 2015, 2026),
  ('p9', 'brand-mg', null, 2015, 2026),
  ('p11', 'brand-porsche', null, 2015, 2026),
  ('p11', 'brand-bmw', null, 2015, 2026),
  ('p11', 'brand-mercedes-benz', null, 2015, 2026),
  ('p11', 'brand-audi', null, 2015, 2026),
  ('p13', 'brand-volkswagen', null, 2015, 2026),
  ('p13', 'brand-skoda', null, 2015, 2026),
  ('p13', 'brand-seat', null, 2015, 2026),
  ('p13', 'brand-opel', null, 2015, 2026),
  ('p13', 'brand-peugeot', null, 2015, 2026),
  ('p14', 'brand-bmw', null, 2015, 2026),
  ('p14', 'brand-mercedes-benz', null, 2015, 2026),
  ('p14', 'brand-audi', null, 2015, 2026),
  ('p14', 'brand-porsche', null, 2015, 2026),
  ('p20', 'brand-toyota', null, 2015, 2026),
  ('p20', 'brand-kia', null, 2015, 2026),
  ('p20', 'brand-hyundai', null, 2015, 2026),
  ('p20', 'brand-jeep', null, 2015, 2026),
  ('p20', 'brand-chery', null, 2015, 2026),
  ('p20', 'brand-mg', null, 2015, 2026);

insert into public.reviews (id, name_en, name_ar, product_en, product_ar, image_url, is_hidden, sort_order) values
  ('rev-1', 'أحمد م.', 'أحمد م.', 'Precision TPE Floor Mat Set', 'طقم دواسات TPE', 'assets/reviews/review-1.svg', false, 1),
  ('rev-2', 'سارة خ.', 'سارة خ.', 'Premium Car Cover', 'غطاء سيارة فاخر', 'assets/reviews/review-2.svg', false, 2),
  ('rev-3', 'كريم ع.', 'كريم ع.', 'Fitment advice on WhatsApp', 'مساعدة اختيار المقاس واتساب', 'assets/reviews/review-3.svg', false, 3),
  ('rev-4', 'محمود س.', 'محمود س.', 'Forged Carbon Key Shell', 'جراب مفتاح كاربون', 'assets/reviews/review-4.svg', false, 4),
  ('rev-5', 'نورهان أ.', 'نورهان أ.', 'Thermal Shield Sunshade', 'شماسة عاكسة للحرارة', 'assets/reviews/review-5.svg', false, 5),
  ('rev-6', 'عمر ف.', 'عمر ف.', 'Repeat customer', 'عميل متكرر', 'assets/reviews/review-6.svg', false, 6)
on conflict (id) do update set name_en=excluded.name_en, name_ar=excluded.name_ar,
  product_en=excluded.product_en, product_ar=excluded.product_ar, image_url=excluded.image_url,
  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;

insert into public.banners (id, image_url, eyebrow_en, eyebrow_ar, title_en, title_ar, cta_en, cta_ar, link, is_hidden, sort_order) values
  ('banner-1', 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1600&q=80', 'Limited Offers', 'عروض لفترة محدودة', 'Up to 25% off selected accessories', 'خصم حتى 25% على إكسسوارات مختارة', 'Shop Offers', 'تسوق العروض', '#/offers', false, 1),
  ('banner-2', 'https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?auto=format&fit=crop&w=1600&q=80', 'Need Help Choosing?', 'محتاج مساعدة في الاختيار؟', 'Talk to us on WhatsApp', 'كلمنا واتساب', 'Chat on WhatsApp', 'محادثة واتساب', 'whatsapp', false, 2)
on conflict (id) do update set image_url=excluded.image_url, eyebrow_en=excluded.eyebrow_en,
  eyebrow_ar=excluded.eyebrow_ar, title_en=excluded.title_en, title_ar=excluded.title_ar,
  cta_en=excluded.cta_en, cta_ar=excluded.cta_ar, link=excluded.link,
  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;

insert into public.faqs (id, question_en, question_ar, answer_en, answer_ar, is_hidden, sort_order) values
  ('faq-1', 'How do I order?', 'إزاي أطلب؟', 'Add products to cart, then checkout or send the order on WhatsApp. Payment is cash on delivery.', 'ضيف المنتجات للسلة وبعدين كمّل من صفحة إتمام الطلب أو ابعته واتساب. الدفع عند الاستلام.', false, 1),
  ('faq-2', 'How long is shipping?', 'الشحن بياخد قد إيه؟', '2–5 business days depending on governorate. Free over EGP 3,000.', 'من 2 إلى 5 أيام عمل حسب المحافظة، ومجاني للطلبات فوق 3,000 جنيه.', false, 2),
  ('faq-3', 'Will it fit my car?', 'المنتج هيناسب عربيتي؟', 'Every product lists compatible brands and years. Unsure? Message us your car model on WhatsApp.', 'كل منتج مكتوب عليه الماركات والسنوات المتوافقة. لو مش متأكد ابعتلنا موديل عربيتك واتساب.', false, 3),
  ('faq-4', 'Can I return or exchange?', 'أقدر أرجع أو أبدل؟', 'Yes, within 14 days if the product is in its original condition.', 'أيوه، خلال 14 يوم لو المنتج بحالته الأصلية.', false, 4),
  ('faq-5', 'Is there a warranty?', 'فيه ضمان؟', 'Selected products carry a warranty against manufacturing defects, stated in each product specs.', 'منتجات مختارة عليها ضمان ضد عيوب الصناعة، ومدته مكتوبة في مواصفات كل منتج.', false, 5),
  ('faq-6', 'Which governorates do you ship to?', 'بتشحنوا لمحافظات إيه؟', 'All Egyptian governorates.', 'كل محافظات مصر.', false, 6)
on conflict (id) do update set question_en=excluded.question_en, question_ar=excluded.question_ar,
  answer_en=excluded.answer_en, answer_ar=excluded.answer_ar,
  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;


-- ============================================================
-- 20261222000700_realtime.sql
-- ============================================================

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


-- ============================================================
-- 20261222000800_compatibility_fix.sql
-- ============================================================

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
