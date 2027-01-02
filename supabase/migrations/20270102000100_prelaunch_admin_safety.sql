-- ============================================================
-- AUTO ZONE — إصلاحات ما قبل الإطلاق: أدمن/حماية/بيانات (2027-01-02)
-- شغّل الملف مرة واحدة في Supabase SQL Editor.
-- آمن عند إعادة التشغيل: الدوال create or replace، والسياسات
-- drop/create، وتعديلات النصوص استبدال دقيق لعبارات معروفة فقط
-- (لو النص اتغير عن المتوقع، الاستبدال مش هيطابق ومش هيعدّل غلط).
-- لا يغيّر طريقة تسجيل دخول الأدمن ولا الأدوار ولا كلمات المرور.
-- ترتيب التركيب: شغّل SQL الأول، وبعدين انشر الكود، ومتعملش
-- «حفظ ونشر» من الأدمن بين الخطوتين.
-- خطوات لوحة Supabase (مش SQL، يعملها إسلام بنفسه):
--   1) تفعيل MFA على حساب Supabase نفسه.
--   2) إغلاق التسجيل العام: Authentication > Providers > Email >
--      إيقاف "Allow new users to sign up" (المتجر مش محتاج حسابات عملاء).
--   3) مراجعة Authentication > Users: أي حساب مش أدمن معروف يتحذف.
-- ============================================================

begin;

-- أعمدة أضافتها ملفات سابقة؛ التأكيد هنا يخلي الملف قابلًا لإعادة
-- التشغيل لوحده من غير ما يفترض ترتيبًا معينًا.
alter table public.brand_models
  add column if not exists is_hidden boolean not null default false;
alter table public.product_fitments
  add column if not exists is_hidden boolean not null default false;
alter table public.products
  add column if not exists fits_all boolean not null default false;
alter table public.products
  add column if not exists subcategory_slug text not null default '';
alter table public.categories
  add column if not exists parent_slug text not null default '';

-- ============================================================
-- ح2 (بيانات): شيل وعد الدفع بالكارت من موضعي Supabase فقط:
-- بطاقة ثقة Cash on Delivery ونص سياسة الشحن، عربي وإنجليزي.
-- الموقع دفع كاش عند الاستلام فقط.
-- ============================================================
update public.store_settings
   set trust = replace(
         replace(trust::text,
           'Pay cash or card when your order arrives.',
           'Pay cash when your order arrives.'),
         'ادفع كاش أو بالكارت لما طلبك يوصلك.',
         'ادفع كاش لما طلبك يوصلك.')::jsonb
 where id = 1
   and (trust::text like '%Pay cash or card when your order arrives.%'
        or trust::text like '%ادفع كاش أو بالكارت لما طلبك يوصلك.%');

update public.store_settings
   set policies = replace(
         replace(policies::text,
           'Cash or card on delivery.',
           'Cash on delivery.'),
         'الدفع كاش أو بالكارت عند الاستلام',
         'الدفع كاش عند الاستلام')::jsonb
 where id = 1
   and (policies::text like '%Cash or card on delivery.%'
        or policies::text like '%الدفع كاش أو بالكارت عند الاستلام%');

-- ============================================================
-- ح3: إعادة صياغة وصف المنتجات لصيغة عميل طبيعية.
-- الملحوظة الداخلية «needs client confirmation» تتشال، ويبقى
-- طلب تأكيد الموديل والسنة على واتساب قبل الطلب.
-- ============================================================
update public.products
   set desc_en = replace(
         replace(desc_en,
           'confirm model and year with us before ordering because year fitment needs client confirmation.',
           'confirm your model and year with us on WhatsApp before ordering.'),
         'Confirm model and year with us before ordering.',
         'Please confirm your model and year with us on WhatsApp before ordering.'),
       desc_ar = replace(
         replace(desc_ar,
           'تأكد من الموديل وسنة الصنع معنا قبل الطلب لأن التوافق بالسنة يحتاج تأكيد العميل.',
           'أكّد الموديل وسنة الصنع معنا على واتساب قبل الطلب.'),
         'تأكد من الموديل وسنة الصنع معنا قبل الطلب.',
         'أكّد الموديل وسنة الصنع معنا على واتساب قبل الطلب.')
 where desc_en like '%confirm model%'
    or desc_en like '%Confirm model%'
    or desc_ar like '%تأكد من الموديل%';

-- ============================================================
-- بناء JSON المتجر: نفس آخر نسخة (20261230002000) مع قاعدة م12
-- بس — تصنيف مخفي يخفي منتجاته وفرعياته من النسخة العامة.
-- نسخة الأدمن (p_include_hidden) بتشوف كل حاجة زي ما هي.
-- ============================================================
create or replace function public.build_storefront(p_include_hidden boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'version', coalesce((select version from public.store_settings where id = 1), 4),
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
          from public.brand_models m
          where m.brand_id = b.id and not m.is_hidden
        ), '[]'::jsonb),
        'hiddenModels', case when p_include_hidden then coalesce((
          select jsonb_agg(m.name order by m.sort_order, m.name)
          from public.brand_models m
          where m.brand_id = b.id and m.is_hidden
        ), '[]'::jsonb) else '[]'::jsonb end,
        'descEn', b.desc_en, 'descAr', b.desc_ar
      ) order by b.sort_order, b.id)
      from public.car_brands b
      where p_include_hidden or not b.is_hidden
    ), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name_en, 'nameAr', c.name_ar, 'slug', c.slug,
        'image', c.image_url, 'hidden', c.is_hidden, 'order', c.sort_order,
        'parentSlug', coalesce(c.parent_slug, '')
      ) order by c.sort_order, c.id)
      from public.categories c
      -- م12: تصنيف فرعي أبوه مخفي يختفي من المتجر هو كمان.
      where p_include_hidden or (
        not c.is_hidden
        and (
          coalesce(c.parent_slug, '') = ''
          or exists (
            select 1 from public.categories parent
             where parent.slug = c.parent_slug and not parent.is_hidden
          )
        )
      )
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'name', p.name_en, 'nameAr', p.name_ar,
        'category', (select c.slug from public.categories c where c.id = p.category_id),
        'subcategory', coalesce(p.subcategory_slug, ''),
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
          'brands', case when coalesce(p.fits_all, false) then '["all"]'::jsonb else coalesce((
            select jsonb_agg(distinct b.slug)
            from public.product_fitments f
            join public.car_brands b on b.id = f.brand_id and not b.is_hidden
            left join public.brand_models m on m.id = f.model_id
            where f.product_id = p.id
              and not f.is_hidden
              and (f.model_id is null or not coalesce(m.is_hidden, true))
          ), '[]'::jsonb) end,
          'models', coalesce((
            select jsonb_agg(distinct m.name)
            from public.product_fitments f
            join public.car_brands b on b.id = f.brand_id and not b.is_hidden
            join public.brand_models m on m.id = f.model_id and not m.is_hidden
            where f.product_id = p.id and not f.is_hidden
          ), '[]'::jsonb),
          'yearFrom', coalesce((
            select min(f.year_from)
            from public.product_fitments f
            join public.car_brands b on b.id = f.brand_id and not b.is_hidden
            left join public.brand_models m on m.id = f.model_id
            where f.product_id = p.id
              and not f.is_hidden
              and (f.model_id is null or not coalesce(m.is_hidden, true))
          ), 2015),
          'yearTo', coalesce((
            select max(f.year_to)
            from public.product_fitments f
            join public.car_brands b on b.id = f.brand_id and not b.is_hidden
            left join public.brand_models m on m.id = f.model_id
            where f.product_id = p.id
              and not f.is_hidden
              and (f.model_id is null or not coalesce(m.is_hidden, true))
          ), 2026),
          'universal', coalesce(p.fits_all, false),
          'entries', coalesce((
            select jsonb_agg(jsonb_build_object(
              'brand', g.slug, 'models', g.models,
              'yearFrom', g.year_from, 'yearTo', g.year_to))
            from (
              select b.slug,
                     coalesce(jsonb_agg(distinct m.name) filter (where m.name is not null), '[]'::jsonb) as models,
                     min(f.year_from) as year_from, max(f.year_to) as year_to
              from public.product_fitments f
              join public.car_brands b on b.id = f.brand_id and not b.is_hidden
              left join public.brand_models m on m.id = f.model_id
              where f.product_id = p.id
                and not f.is_hidden
                and (f.model_id is null or not coalesce(m.is_hidden, true))
              group by b.slug, f.year_from, f.year_to
            ) g
          ), '[]'::jsonb),
          'hiddenEntries', case when p_include_hidden then coalesce((
            select jsonb_agg(jsonb_build_object(
              'brand', g.slug, 'models', g.models,
              'yearFrom', g.year_from, 'yearTo', g.year_to))
            from (
              select b.slug,
                     coalesce(jsonb_agg(distinct m.name) filter (where m.name is not null), '[]'::jsonb) as models,
                     min(f.year_from) as year_from, max(f.year_to) as year_to
              from public.product_fitments f
              join public.car_brands b on b.id = f.brand_id
              left join public.brand_models m on m.id = f.model_id
              where f.product_id = p.id
                and (
                  f.is_hidden
                  or b.is_hidden
                  or (f.model_id is not null and coalesce(m.is_hidden, true))
                )
              group by b.slug, f.year_from, f.year_to
            ) g
          ), '[]'::jsonb) else '[]'::jsonb end
        )
      ) order by p.sort_order, p.id)
      from public.products p
      -- م12: إخفاء التصنيف (الرئيسي أو الفرعي) يخفي منتجاته.
      where p_include_hidden or (
        not p.is_hidden
        and exists (
          select 1 from public.categories c
           where c.id = p.category_id and not c.is_hidden
        )
        and (
          coalesce(p.subcategory_slug, '') = ''
          or exists (
            select 1 from public.categories sc
             where sc.slug = p.subcategory_slug
               and not sc.is_hidden
               and sc.parent_slug = (
                 select c2.slug from public.categories c2
                  where c2.id = p.category_id
               )
          )
        )
      )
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

-- ============================================================
-- نشر الأدمن: نفس آخر نسخة (20261230002000) مع حماية ح1 بس —
-- حذف المراجعات/البنرات/FAQs يشترط not is_hidden (زي المنتجات
-- والماركات والتصنيفات أصلًا)، وصور منتج غائب من الحمولة لا تتمسح.
-- ============================================================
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
    coalesce((p_store ->> 'version')::integer, 4),
    coalesce(p_store -> 'settings', '{}'::jsonb),
    coalesce(p_store -> 'hero', '{}'::jsonb),
    coalesce(p_store -> 'homeTexts', '{}'::jsonb),
    coalesce(p_store -> 'trust', '[]'::jsonb),
    coalesce(p_store -> 'policies', '{}'::jsonb))
  on conflict (id) do update set
    version = excluded.version, settings = excluded.settings,
    hero = excluded.hero, home_texts = excluded.home_texts,
    trust = excluded.trust, policies = excluded.policies;

  insert into public.categories (id, slug, name_en, name_ar, image_url, is_hidden, sort_order, parent_slug)
  select x.id, x.slug, coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.image, ''), coalesce(x.hidden, false), coalesce(x."order", 0), coalesce(x."parentSlug", '')
    from jsonb_to_recordset(coalesce(p_store -> 'categories', '[]'::jsonb))
      as x(id text, slug text, name text, "nameAr" text, image text, hidden boolean, "order" integer, "parentSlug" text)
  on conflict (id) do update set
    slug = excluded.slug, name_en = excluded.name_en, name_ar = excluded.name_ar,
    image_url = excluded.image_url, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order, parent_slug = excluded.parent_slug;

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

  -- موديلات ظاهرة
  insert into public.brand_models (id, brand_id, name, sort_order, is_hidden)
  select (b ->> 'slug') || '-' || substr(md5((b ->> 'slug') || '|' || mo.name), 1, 16),
         b ->> 'id', mo.name, mo.ord::integer, false
    from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
    cross join lateral jsonb_array_elements_text(coalesce(b -> 'models', '[]'::jsonb))
      with ordinality as mo(name, ord)
  on conflict (brand_id, name) do update
     set sort_order = excluded.sort_order, is_hidden = false;

  -- موديلات مخفية مؤقتًا
  insert into public.brand_models (id, brand_id, name, sort_order, is_hidden)
  select (b ->> 'slug') || '-' || substr(md5((b ->> 'slug') || '|' || mo.name), 1, 16),
         b ->> 'id', mo.name, 1000 + mo.ord::integer, true
    from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
    cross join lateral jsonb_array_elements_text(coalesce(b -> 'hiddenModels', '[]'::jsonb))
      with ordinality as mo(name, ord)
   where not exists (
     select 1
       from jsonb_array_elements_text(coalesce(b -> 'models', '[]'::jsonb)) visible_model(name)
      where visible_model.name = mo.name
   )
  on conflict (brand_id, name) do update
     set sort_order = excluded.sort_order, is_hidden = true;

  -- موديل اتشال من القائمتين في الأدمن: يفضل مخفيًا بدل ما يتمسح.
  update public.brand_models m
     set is_hidden = true,
         sort_order = case when m.sort_order < 2000 then m.sort_order + 2000 else m.sort_order end
   where exists (
     select 1
       from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
      where b ->> 'id' = m.brand_id
   )
     and not exists (
     select 1
       from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) b
       cross join lateral jsonb_array_elements_text(
         coalesce(b -> 'models', '[]'::jsonb) || coalesce(b -> 'hiddenModels', '[]'::jsonb)
       ) mo(name)
      where m.brand_id = b ->> 'id' and m.name = mo.name
   );

  -- منتج مخفي مؤقتًا لا يتمسح لو غاب من حمولة النشر بالغلط.
  delete from public.products p
   where not p.is_hidden
     and not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) x
      where x ->> 'id' = p.id);

  insert into public.products
    (id, slug, category_id, subcategory_slug, name_en, name_ar, price, compare_at, stock,
     best_seller, featured, is_hidden, sort_order, options, desc_en, desc_ar, specs, fits_all)
  select x.id, x.slug, c.id, coalesce(x.subcategory, ''), coalesce(x.name, ''), coalesce(x."nameAr", ''),
         coalesce(x.price, 0), x."compareAt", coalesce(x.stock, 0),
         coalesce(x."bestSeller", false), coalesce(x.featured, false),
         coalesce(x.hidden, false), coalesce(x."order", 0),
         coalesce(x.options, '[]'::jsonb), coalesce(x."descEn", ''),
         coalesce(x."descAr", ''), coalesce(x.specs, '[]'::jsonb),
         coalesce((x.fitment ->> 'universal')::boolean, false)
           or coalesce(x.fitment -> 'brands', '[]'::jsonb) ? 'all'
    from jsonb_to_recordset(coalesce(p_store -> 'products', '[]'::jsonb))
      as x(id text, slug text, name text, "nameAr" text, category text, subcategory text,
           price numeric, "compareAt" numeric, stock integer,
           "bestSeller" boolean, featured boolean, hidden boolean, "order" integer,
           options jsonb, "descEn" text, "descAr" text, specs jsonb, fitment jsonb)
    join public.categories c on c.slug = x.category
  on conflict (id) do update set
    slug = excluded.slug, category_id = excluded.category_id,
    subcategory_slug = excluded.subcategory_slug,
    name_en = excluded.name_en, name_ar = excluded.name_ar,
    price = excluded.price, compare_at = excluded.compare_at,
    stock = excluded.stock, best_seller = excluded.best_seller,
    featured = excluded.featured, is_hidden = excluded.is_hidden,
    sort_order = excluded.sort_order, options = excluded.options,
    desc_en = excluded.desc_en, desc_ar = excluded.desc_ar, specs = excluded.specs,
    fits_all = excluded.fits_all;

  -- صور منتجات مش موجودة في حمولة النشر (مخفية غالبًا) لا تتمسح.
  delete from public.product_images pi
   where exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) x
      where x ->> 'id' = pi.product_id);
  insert into public.product_images (product_id, url, sort_order)
  select p ->> 'id', img.url, img.ord::integer
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(coalesce(p -> 'images', '[]'::jsonb))
      with ordinality as img(url, ord)
   where exists (select 1 from public.products pr where pr.id = p ->> 'id');

  -- كل سطور التوافق الحالية تبدأ مخفية، وبعدين الظاهر في الأدمن يظهر.
  -- اللي مش موجود في الظاهر أو المخفي يفضل مخفيًا بدل ما يتمسح.
  update public.product_fitments f
     set is_hidden = true
   where exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
      where p ->> 'id' = f.product_id
   );

  -- إظهار سطور موجودة أصلًا بموديلات محددة
  update public.product_fitments f
     set is_hidden = false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
    cross join lateral jsonb_array_elements_text(coalesce(e -> 'models', '[]'::jsonb)) ms(name)
    join public.brand_models m on m.brand_id = b.id and m.name = ms.name
   where f.product_id = p ->> 'id'
     and f.brand_id = b.id
     and f.model_id = m.id
     and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
     and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer;

  -- إضافة سطور ظاهرة جديدة بموديلات محددة
  insert into public.product_fitments
    (product_id, brand_id, model_id, year_from, year_to, is_hidden)
  select p ->> 'id', b.id, m.id,
         nullif(e ->> 'yearFrom', '')::integer,
         nullif(e ->> 'yearTo', '')::integer,
         false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
    cross join lateral jsonb_array_elements_text(coalesce(e -> 'models', '[]'::jsonb)) ms(name)
    join public.brand_models m on m.brand_id = b.id and m.name = ms.name
   where exists (select 1 from public.products pr where pr.id = p ->> 'id')
     and not exists (
       select 1 from public.product_fitments f
        where f.product_id = p ->> 'id'
          and f.brand_id = b.id
          and f.model_id = m.id
          and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
          and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer
     );

  -- إظهار/إضافة سطور ماركة كاملة من غير موديلات محددة
  update public.product_fitments f
     set is_hidden = false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
   where coalesce(jsonb_array_length(coalesce(e -> 'models', '[]'::jsonb)), 0) = 0
     and f.product_id = p ->> 'id'
     and f.brand_id = b.id
     and f.model_id is null
     and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
     and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer;

  insert into public.product_fitments
    (product_id, brand_id, model_id, year_from, year_to, is_hidden)
  select p ->> 'id', b.id, null,
         nullif(e ->> 'yearFrom', '')::integer,
         nullif(e ->> 'yearTo', '')::integer,
         false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
   where coalesce(jsonb_array_length(coalesce(e -> 'models', '[]'::jsonb)), 0) = 0
     and exists (select 1 from public.products pr where pr.id = p ->> 'id')
     and not exists (
       select 1 from public.product_fitments f
        where f.product_id = p ->> 'id'
          and f.brand_id = b.id
          and f.model_id is null
          and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
          and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer
     );

  -- توافق قديم من غير entries: ماركات ظاهرة فقط
  update public.product_fitments f
     set is_hidden = false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(
      coalesce(p -> 'fitment' -> 'brands', '[]'::jsonb)) bs(slug)
    join public.car_brands b on b.slug = bs.slug
   where coalesce(jsonb_array_length(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)), 0) = 0
     and f.product_id = p ->> 'id'
     and f.brand_id = b.id
     and f.model_id is null
     and f.year_from is not distinct from nullif(p -> 'fitment' ->> 'yearFrom', '')::integer
     and f.year_to is not distinct from nullif(p -> 'fitment' ->> 'yearTo', '')::integer;

  insert into public.product_fitments
    (product_id, brand_id, model_id, year_from, year_to, is_hidden)
  select p ->> 'id', b.id, null,
         nullif(p -> 'fitment' ->> 'yearFrom', '')::integer,
         nullif(p -> 'fitment' ->> 'yearTo', '')::integer,
         false
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements_text(
      coalesce(p -> 'fitment' -> 'brands', '[]'::jsonb)) bs(slug)
    join public.car_brands b on b.slug = bs.slug
   where coalesce(jsonb_array_length(coalesce(p -> 'fitment' -> 'entries', '[]'::jsonb)), 0) = 0
     and exists (select 1 from public.products pr where pr.id = p ->> 'id')
     and not exists (
       select 1 from public.product_fitments f
        where f.product_id = p ->> 'id'
          and f.brand_id = b.id
          and f.model_id is null
          and f.year_from is not distinct from nullif(p -> 'fitment' ->> 'yearFrom', '')::integer
          and f.year_to is not distinct from nullif(p -> 'fitment' ->> 'yearTo', '')::integer
     );

  -- إضافة سطور مخفية جديدة من الأدمن إن لم تكن موجودة
  insert into public.product_fitments
    (product_id, brand_id, model_id, year_from, year_to, is_hidden)
  select p ->> 'id', b.id, m.id,
         nullif(e ->> 'yearFrom', '')::integer,
         nullif(e ->> 'yearTo', '')::integer,
         true
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'hiddenEntries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
    cross join lateral jsonb_array_elements_text(coalesce(e -> 'models', '[]'::jsonb)) ms(name)
    join public.brand_models m on m.brand_id = b.id and m.name = ms.name
   where exists (select 1 from public.products pr where pr.id = p ->> 'id')
     and not exists (
       select 1 from public.product_fitments f
        where f.product_id = p ->> 'id'
          and f.brand_id = b.id
          and f.model_id = m.id
          and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
          and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer
     );

  insert into public.product_fitments
    (product_id, brand_id, model_id, year_from, year_to, is_hidden)
  select p ->> 'id', b.id, null,
         nullif(e ->> 'yearFrom', '')::integer,
         nullif(e ->> 'yearTo', '')::integer,
         true
    from jsonb_array_elements(coalesce(p_store -> 'products', '[]'::jsonb)) p
    cross join lateral jsonb_array_elements(coalesce(p -> 'fitment' -> 'hiddenEntries', '[]'::jsonb)) e
    join public.car_brands b on b.slug = e ->> 'brand'
   where coalesce(jsonb_array_length(coalesce(e -> 'models', '[]'::jsonb)), 0) = 0
     and exists (select 1 from public.products pr where pr.id = p ->> 'id')
     and not exists (
       select 1 from public.product_fitments f
        where f.product_id = p ->> 'id'
          and f.brand_id = b.id
          and f.model_id is null
          and f.year_from is not distinct from nullif(e ->> 'yearFrom', '')::integer
          and f.year_to is not distinct from nullif(e ->> 'yearTo', '')::integer
     );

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
  -- ح1: عنصر مخفي غاب من حمولة النشر بالغلط لا يتمسح.
  delete from public.reviews r
   where not r.is_hidden
     and not exists (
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
  -- ح1: عنصر مخفي غاب من حمولة النشر بالغلط لا يتمسح.
  delete from public.banners b
   where not b.is_hidden
     and not exists (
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
  -- ح1: عنصر مخفي غاب من حمولة النشر بالغلط لا يتمسح.
  delete from public.faqs f
   where not f.is_hidden
     and not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'faqs', '[]'::jsonb)) x
      where x ->> 'id' = f.id);

  -- براند مخفي مؤقتًا لا يتمسح لو غاب من حمولة النشر بالغلط.
  delete from public.car_brands b
   where not b.is_hidden
     and not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'brands', '[]'::jsonb)) x
      where x ->> 'id' = b.id);
  delete from public.categories c
   where not c.is_hidden
     and not exists (
     select 1 from jsonb_array_elements(coalesce(p_store -> 'categories', '[]'::jsonb)) x
      where x ->> 'id' = c.id)
     and not exists (select 1 from public.products p where p.category_id = c.id);

  return jsonb_build_object('ok', true, 'published_at', now());
end;
$$;

-- قراءة المتجر للزوار (الظاهر بس)
create or replace function public.get_storefront()
returns jsonb
language sql stable security definer set search_path = ''
as $$ select public.build_storefront(false) $$;

-- ح4: قراءة الأدمن الكاملة (شاملة المخفي) للأدمن فقط.
-- آخر Migration كان استبدل الدالة دي من غير فحص صلاحية، فأي حساب
-- مسجّل كان يقدر يقرأ الكتالوج المخفي. الفحص رجع جوه الدالة نفسها.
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

-- ============================================================
-- م12: إخفاء التصنيف يخفي منتجاته في القراءة المباشرة من API
-- (build_storefront وplace_order تحت بنفس القاعدة).
-- ============================================================
-- دالة مساعدة security definer: سياسة categories لا يمكن تستعلم عن
-- categories نفسها (تكرار لا نهائي في RLS)، ففحص الأب بيعدي من هنا.
-- بتكشف بس هل slug تصنيف ظاهر ولا لأ، ودي معلومة عامة أصلًا.
create or replace function public.category_slug_is_visible(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.categories c
     where c.slug = p_slug and not c.is_hidden
  );
$$;

drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories
  for select to anon, authenticated
  using (
    public.is_admin()
    or (
      not is_hidden
      and (
        coalesce(parent_slug, '') = ''
        or public.category_slug_is_visible(parent_slug)
      )
    )
  );

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select to anon, authenticated
  using (
    public.is_admin()
    or (
      not is_hidden
      and exists (
        select 1 from public.categories c
         where c.id = products.category_id
           and not c.is_hidden
      )
      and (
        coalesce(subcategory_slug, '') = ''
        or exists (
          select 1 from public.categories sc
           where sc.slug = products.subcategory_slug
             and not sc.is_hidden
             and sc.parent_slug = (
               select c2.slug from public.categories c2
                where c2.id = products.category_id
             )
        )
      )
    )
  );

drop policy if exists product_images_public_read on public.product_images;
create policy product_images_public_read on public.product_images
  for select to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
       where p.id = product_id
         and not p.is_hidden
         and exists (
           select 1 from public.categories c
            where c.id = p.category_id and not c.is_hidden
         )
    )
  );

drop policy if exists product_fitments_public_read on public.product_fitments;
create policy product_fitments_public_read on public.product_fitments
  for select to anon, authenticated
  using (
    public.is_admin()
    or (
      not is_hidden
      and exists (
        select 1 from public.products p
         where p.id = product_id
           and not p.is_hidden
           and exists (
             select 1 from public.categories c
              where c.id = p.category_id and not c.is_hidden
           )
      )
      and exists (
        select 1 from public.car_brands b
         where b.id = brand_id and not b.is_hidden
      )
      and (
        model_id is null
        or exists (
          select 1 from public.brand_models m
           where m.id = model_id and not m.is_hidden
        )
      )
    )
  );

-- ============================================================
-- م13 + توصية 11: حدود طول وحد معدل عملي للطلبات من غير كابتشا.
-- حدود الحل بصراحة: الحد مربوط برقم الموبايل وبسقف عام للطلبات،
-- فمهاجم بيبدّل أرقام موبايل يقدر يعدي حد الرقم الواحد، والسقف
-- العام (120 طلب/ساعة) بيوقف النزيف لكنه ممكن يأخر طلبات حقيقية
-- لو حصل إغراق فعلي. ده تخفيف قبل الإطلاق، مش بديل كامل عن
-- كابتشا/حد معدل على مستوى الشبكة لو الإساءة ظهرت فعلًا.
-- ============================================================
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
  v_total_qty   integer := 0;
begin
  -- تسلسل إنشاء الطلبات عشان عدّات حد المعدل تكون دقيقة تحت التزامن.
  -- حجم متجر قبل الإطلاق صغير، وكل طلب معاملة قصيرة.
  perform pg_advisory_xact_lock(hashtext('auto_zone_place_order'));

  if char_length(btrim(coalesce(p_customer_name, ''))) < 3
     or char_length(btrim(coalesce(p_customer_name, ''))) > 120 then
    raise exception 'اكتب الاسم بالكامل';
  end if;
  if coalesce(p_phone, '') !~ '^01[0125][0-9]{8}$' then
    raise exception 'رقم الموبايل مش صحيح';
  end if;
  if char_length(btrim(coalesce(p_governorate, ''))) < 1
     or char_length(btrim(coalesce(p_governorate, ''))) > 80 then
    raise exception 'اختر المحافظة';
  end if;
  if char_length(btrim(coalesce(p_address, ''))) < 8
     or char_length(btrim(coalesce(p_address, ''))) > 500 then
    raise exception 'اكتب العنوان بالتفصيل';
  end if;
  if char_length(coalesce(p_notes, '')) > 1000
     or char_length(coalesce(p_car_brand, '')) > 80
     or char_length(coalesce(p_car_model, '')) > 80 then
    raise exception 'في بيانات أطول من المسموح، اختصرها وحاول تاني';
  end if;
  if p_car_year is not null and (p_car_year < 1950 or p_car_year > 2100) then
    raise exception 'سنة السيارة مش صحيحة';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50
     or pg_column_size(p_items) > 20000 then
    raise exception 'السلة فاضية أو فيها منتجات كتير جداً';
  end if;

  -- حد معدل: 3 طلبات/ساعة و10/يوم لنفس الرقم، وسقف عام 120/ساعة.
  if (select count(*) from public.orders
       where phone = p_phone
         and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.orders
          where phone = p_phone
            and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'استلمنا طلبات كتير من الرقم ده من شوية. كلمنا واتساب لو محتاج تعديل أو طلب إضافي.';
  end if;
  if (select count(*) from public.orders
       where created_at > now() - interval '1 hour') >= 120 then
    raise exception 'في ضغط طلبات كبير دلوقتي. حاول بعد شوية أو كلمنا واتساب.';
  end if;

  select greatest(coalesce((settings ->> 'freeShippingOver')::numeric, 3000), 0),
         greatest(coalesce((settings ->> 'shippingFee')::numeric, 120), 0)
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
    if v_item.product_id is null or char_length(v_item.product_id) > 120
       or char_length(v_item.option_name) > 120
       or v_item.qty is null or v_item.qty < 1 or v_item.qty > 99 then
      raise exception 'كمية غير صحيحة في السلة';
    end if;
    v_total_qty := v_total_qty + v_item.qty;
    if v_total_qty > 99 then
      raise exception 'إجمالي كمية الطلب أكبر من المسموح. كلمنا واتساب للطلبات الكبيرة.';
    end if;

    select * into v_product
      from public.products
     where id = v_item.product_id
     for update;

    -- م12: منتج تصنيفه (أو تصنيفه الفرعي) مخفي مش قابل للطلب.
    if not found or v_product.is_hidden
       or not exists (
         select 1 from public.categories c
          where c.id = v_product.category_id and not c.is_hidden
       )
       or (
         coalesce(v_product.subcategory_slug, '') <> ''
         and not exists (
           select 1 from public.categories sc
            where sc.slug = v_product.subcategory_slug
              and not sc.is_hidden
              and sc.parent_slug = (
                select c2.slug from public.categories c2
                 where c2.id = v_product.category_id
              )
         )
       ) then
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

-- ============================================================
-- م13: النشرة — حدود طول/صيغة في الدالة والسياسة، وحد معدل
-- بتريجر بيغطي الإدخال المباشر كمان (60 مشترك جديد/ساعة).
-- ============================================================
create or replace function public.subscribe_newsletter(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if char_length(v_email) < 5 or char_length(v_email) > 254
     or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'الإيميل مش صحيح';
  end if;
  insert into public.newsletter_subscribers (email)
  values (v_email)
  on conflict (email) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.guard_newsletter_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(new.email, '')) < 5
     or char_length(coalesce(new.email, '')) > 254
     or new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'الإيميل مش صحيح';
  end if;
  -- مشترك موجود أصلًا: سيبه يعدي لمعالجة التعارض (مش اشتراك جديد).
  if exists (select 1 from public.newsletter_subscribers where email = new.email) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('auto_zone_newsletter'));
  if (select count(*) from public.newsletter_subscribers
       where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'تم استلام اشتراكات كتير من شوية. حاول بعد شوية.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_newsletter_guard on public.newsletter_subscribers;
create trigger trg_newsletter_guard
  before insert on public.newsletter_subscribers
  for each row execute function public.guard_newsletter_insert();

drop policy if exists newsletter_insert_public on public.newsletter_subscribers;
create policy newsletter_insert_public on public.newsletter_subscribers
  for insert to anon, authenticated
  with check (
    char_length(email) between 5 and 254
    and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

-- ============================================================
-- م13: إلغاء الطلب يعيد المخزون، وإرجاع طلب ملغي لحالة تانية
-- ينقصه تاني بعد فحص الكفاية. نفس الحالة = لا تغيير مخزون.
-- ============================================================
create or replace function public.admin_update_order_status(
  p_order_id uuid,
  p_status   text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item  record;
begin
  if not public.is_admin() then
    raise exception 'غير مسموح: الحساب ده مش أدمن';
  end if;
  if p_status not in ('new','confirmed','shipped','delivered','cancelled') then
    raise exception 'حالة طلب غير صحيحة';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id
   for update;
  if not found then
    raise exception 'الطلب غير موجود';
  end if;

  if v_order.status <> 'cancelled' and p_status = 'cancelled' then
    update public.products p
       set stock = p.stock + agg.qty
      from (
        select product_id, sum(quantity)::integer as qty
          from public.order_items
         where order_id = p_order_id and product_id is not null
         group by product_id
      ) agg
     where p.id = agg.product_id;
  elsif v_order.status = 'cancelled' and p_status <> 'cancelled' then
    for v_item in
      select product_id, sum(quantity)::integer as qty
        from public.order_items
       where order_id = p_order_id and product_id is not null
       group by product_id
       order by product_id
    loop
      update public.products
         set stock = stock - v_item.qty
       where id = v_item.product_id
         and stock >= v_item.qty;
      if not found then
        raise exception 'المخزون لا يكفي لإرجاع الطلب من الإلغاء';
      end if;
    end loop;
  end if;

  update public.orders set status = p_status where id = p_order_id
  returning * into v_order;

  return jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number,
    'status', v_order.status, 'total', v_order.total
  );
end;
$$;

-- ============================================================
-- م13: التحليلات — جدول analytics_events اتعمل بملف مستقل بره
-- الـmigrations، فالحارس بيتركب بس لو الجدول وأعمدته موجودين.
-- حدود طول/نوع/مسار + حد معدل لكل زائر/جلسة وسقف عام بالدقيقة.
-- فشل إدخال التحليلات بيتبتلع في الواجهة، فمش هيعطل عميل.
-- حدود الحل: visitor/session IDs من المتصفح وقابلة للتبديل،
-- فالسقف العام هو اللي بيحد الإغراق فعلًا.
-- ============================================================
create or replace function public.guard_analytics_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.event_type not in ('page_view', 'whatsapp_click')
     or new.visitor_id is null
     or new.session_id is null
     or char_length(coalesce(new.path, '')) < 1
     or char_length(coalesce(new.path, '')) > 300
     or new.path not like '/%'
     or new.path like '//%'
     or char_length(coalesce(new.referrer_host, '')) > 253 then
    raise exception 'حدث تحليلات غير صحيح';
  end if;
  if (select count(*) from public.analytics_events
       where visitor_id = new.visitor_id
         and created_at > now() - interval '1 minute') >= 60
     or (select count(*) from public.analytics_events
          where session_id = new.session_id
            and created_at > now() - interval '1 minute') >= 60
     or (select count(*) from public.analytics_events
          where created_at > now() - interval '1 minute') >= 2000 then
    raise exception 'أحداث تحليلات كتير من شوية';
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.analytics_events') is not null
     and (
       select count(*) from information_schema.columns
        where table_schema = 'public'
          and table_name = 'analytics_events'
          and column_name in
            ('event_type', 'visitor_id', 'session_id', 'path', 'referrer_host', 'created_at')
     ) = 6 then
    execute 'create index if not exists idx_analytics_visitor_time
               on public.analytics_events (visitor_id, created_at desc)';
    execute 'create index if not exists idx_analytics_session_time
               on public.analytics_events (session_id, created_at desc)';
    execute 'create index if not exists idx_analytics_created
               on public.analytics_events (created_at desc)';
    execute 'drop trigger if exists trg_analytics_guard on public.analytics_events';
    execute 'create trigger trg_analytics_guard
               before insert on public.analytics_events
               for each row execute function public.guard_analytics_event()';
  else
    raise notice 'analytics_events غير موجود أو أعمدته مختلفة: حارس التحليلات لم يتركب';
  end if;
end $$;

-- صلاحيات التنفيذ: نفس منح الملفات السابقة، متأكدة هنا.
revoke all on function public.build_storefront(boolean) from public, anon, authenticated;
revoke all on function public.get_storefront() from public;
grant execute on function public.get_storefront() to anon, authenticated;
revoke all on function public.admin_get_storefront() from public, anon;
grant execute on function public.admin_get_storefront() to authenticated;
revoke all on function public.publish_storefront(jsonb) from public, anon;
grant execute on function public.publish_storefront(jsonb) to authenticated;
revoke all on function public.place_order(text, text, text, text, text, text, text, integer, jsonb)
  from public;
grant execute on function public.place_order(text, text, text, text, text, text, text, integer, jsonb)
  to anon, authenticated;
revoke all on function public.subscribe_newsletter(text) from public;
grant execute on function public.subscribe_newsletter(text) to anon, authenticated;
revoke all on function public.admin_update_order_status(uuid, text) from public, anon;
grant execute on function public.admin_update_order_status(uuid, text) to authenticated;
revoke all on function public.category_slug_is_visible(text) from public;
grant execute on function public.category_slug_is_visible(text) to anon, authenticated;
revoke all on function public.guard_newsletter_insert() from public, anon, authenticated;
revoke all on function public.guard_analytics_event() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;

-- ============================================================
-- تحقق بعد التشغيل (اختياري، شغّل كل استعلام لوحده):
-- 1) مفيش وعد كارت في بيانات الثقة/السياسات:
--    select trust::text like '%card%' or trust::text like '%كارت%' as trust_has_card,
--           policies::text like '%card%' or policies::text like '%كارت%' as policies_has_card
--      from public.store_settings where id = 1;
-- 2) مفيش ملحوظة داخلية في وصف المنتجات:
--    select count(*) from public.products
--     where desc_en ilike '%client confirmation%'
--        or desc_ar like '%يحتاج تأكيد العميل%';
-- 3) دالة قراءة الأدمن فيها فحص صلاحية:
--    select pg_get_functiondef('public.admin_get_storefront()'::regprocedure)
--           like '%is_admin%' as admin_read_guarded;
-- ============================================================
