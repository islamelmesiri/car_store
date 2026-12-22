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
