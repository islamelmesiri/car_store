# AUTO ZONE — Next.js

نسخة Next.js الكاملة من متجر AUTO ZONE لإكسسوارات السيارات، منقولة من
HTML/CSS/JavaScript مع الحفاظ على نفس التصميم والبيانات والسلوك.

## التقنيات

- Next.js 16 (App Router)
- React 19
- TypeScript 6
- Tailwind CSS 4
- ESLint
- Supabase (Database + Auth + Storage + Realtime)

> ملحوظة تصميم: Tailwind مفعّل للـ utilities والـ theme، لكن Preflight
> مش مستورد عمدًا عشان تصميم المتجر الأصلي يفضل زي ما هو بالظبط.
> كلاسات التصميم الأصلية موجودة في `src/app/globals.css`.

## التشغيل

```bash
npm install
npm run dev
```

ثم افتح http://localhost:3000

لوحة الإدارة: http://localhost:3000/admin

## أوامر مفيدة

```bash
npm run build      # بناء نسخة الإنتاج
npm run start      # تشغيل نسخة الإنتاج بعد البناء
npm run typecheck  # فحص TypeScript
npm run lint       # فحص ESLint
```

## الصفحات

- `/` الرئيسية
- `/shop` كل المنتجات مع البحث والفلاتر والترتيب
- `/cars/[slug]` صفحة ماركة سيارة
- `/collections/[slug]` صفحة تصنيف
- `/products/[slug]` صفحة منتج
- `/offers` العروض
- `/checkout` إتمام الطلب — دفع عند الاستلام وواتساب
- `/order-success` نجاح الطلب
- `/about` من نحن
- `/contact` تواصل معنا
- `/faq` الأسئلة الشائعة
- `/policies/[key]` السياسات
- `/admin` لوحة الإدارة

روابط Hash القديمة المخزنة في بيانات البنرات، زي `#/offers`،
بتتحول تلقائيًا إلى روابط Next.js حقيقية زي `/offers`.

## بنية المشروع

- `src/app/` — صفحات وروابط Next.js
- `src/components/store-provider.tsx` — حالة المتجر والسلة واللغة والـ Fitment
- `src/components/chrome.tsx` — الهيدر والفوتر وسلة الشراء والـ Lightbox
- `src/components/home-shop.tsx` — الرئيسية والمتجر والماركات والتصنيفات والعروض
- `src/components/product-checkout.tsx` — المنتج وإتمام الطلب ونجاح الطلب
- `src/components/static-pages.tsx` — من نحن والتواصل والأسئلة والسياسات
- `src/components/admin-app.tsx` — لوحة الإدارة كاملة
- `src/data/default-store.json` — البيانات الافتراضية المنقولة من `data.js`
- `src/lib/store-data.ts` — طبقة البيانات والحفظ والاستيراد والتصدير
- `src/lib/i18n.ts` — ترجمات الواجهة عربي/إنجليزي
- `src/types/store.ts` — أنواع بيانات المتجر
- `public/assets/` — اللوجوهات وصور آراء العملاء

## البيانات ولوحة الإدارة وSupabase

المشروع مربوط برمجيًا بـ Supabase:

- بيانات المتجر من دالة `get_storefront()` على جداول منظمة، وبتتحدث لحظيًا بعد النشر.
- دخول الأدمن بـ Supabase Auth ودور `admin` في `profiles`، والنشر والطلبات والصور محمية بـ RLS.
- الطلبات بتتنشئ بدالة `place_order()` بالأسعار والمخزون من قاعدة البيانات، وبتتبعت واتساب، والدفع عند الاستلام.
- الصور بتترفع على Storage bucket اسمه `product-images`.
- اشتراكات النشرة بتتسجل في جدول `newsletter_subscribers`.
- «معاينة قبل النشر» بتفتح `/?preview=1` بالمسودة.
- تقدر تصدّر وتستورد نسخة JSON كاملة.
- السلة واللغة واختيار السيارة محفوظة محليًا على جهاز العميل.

للتفعيل على مشروع Supabase حقيقي، اتبع خطوات `BACKEND.md`:
تشغيل `supabase/setup.sql` مرة واحدة، إنشاء حساب أدمن وترقيته في `profiles`،
وضبط `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
في `.env.local`. بعدها افحص الاتصال بـ `npm run check:supabase`.

لو المتغيرات مش موجودة، الموقع بيرجع تلقائيًا للوضع المحلي القديم
(`localStorage` + PIN) عشان يفضل شغال للعرض والتجربة.

## قبل التسليم للعميل

- بدّل رقم الواتساب التجريبي `201000000000` من لوحة الإدارة.
- بدّل المنتجات والأسعار والصور وآراء العملاء التجريبية ببيانات حقيقية.
- حدّث الإيميل والتليفون وروابط السوشيال من إعدادات المتجر.
- بعد ربط الدومين، حدّث روابط `public/sitemap.xml` إلى روابط كاملة.
- حماية لوحة الإدارة الحالية محلية للتجربة؛ الحماية الحقيقية لازم
  تكون Auth + قواعد حماية في الـ Backend عند الربط.
