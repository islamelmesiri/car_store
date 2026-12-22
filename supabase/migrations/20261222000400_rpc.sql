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
