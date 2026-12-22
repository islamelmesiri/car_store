# ربط AUTO ZONE بـ Supabase

الكود مربوط برمجيًا بمخطط Supabase المرفق في `supabase/migrations`.
عند تفعيل متغيرات البيئة:

- المتجر بيقرأ البيانات من دالة `get_storefront()`، ولوحة الإدارة من
  `admin_get_storefront()` عشان تشوف العناصر المخفية كمان.
- النشر من اللوحة بيروح لدالة `publish_storefront()` وبيتوزع على جداول
  الماركات والموديلات والتصنيفات والمنتجات والصور والتوافق والآراء
  والبنرات والأسئلة والإعدادات.
- دخول الأدمن بـ Supabase Auth، والصلاحية من `public.profiles.role = 'admin'`.
- الطلب بيتنشئ بدالة `place_order()`؛ الأسعار والشحن والمخزون بيتحسبوا
  ويتخصموا من قاعدة البيانات، وبعدين الطلب بيتبعت واتساب برقمه الحقيقي.
- الطلبات وحالاتها بتظهر في لوحة الإدارة.
- صور اللوحة بتترفع على Storage bucket اسمه `product-images`.
- اشتراكات النشرة بتتسجل بدالة `subscribe_newsletter()`.
- تغييرات الكتالوج والإعدادات بتوصل للمتاجر المفتوحة بـ Realtime.
- لو متغيرات Supabase مش موجودة، الموقع بيرجع للوضع المحلي
  (`localStorage` + PIN) للتجربة.

## 1) إنشاء المشروع

1. اعمل مشروع جديد من https://supabase.com/dashboard
2. سمّيه `auto-zone`، وولّد كلمة مرور قوية لقاعدة البيانات واحفظها عندك.
3. اختر أقرب Region وخطة Free للبداية.
4. من **Connect** أو **Project Settings → API Keys** انسخ Project URL
   والـ Publishable key اللي بيبدأ بـ `sb_publishable_`.
5. ما تحطش الـ Secret/Service Role key في الموقع أو في أي متغير
   بيبدأ بـ `NEXT_PUBLIC_`، وما تبعتهوش في الشات.

## 2) تشغيل SQL

من **SQL Editor** شغّل محتوى `supabase/setup.sql` كله مرة واحدة.
هو بيجمع migrations من 01 إلى 07 بالترتيب:

1. الجداول والعلاقات
2. Auth profiles ومنع ترقية النفس
3. سياسات RLS
4. دوال RPC للمتجر والطلبات والنشر
5. Storage buckets وسياساتها
6. بيانات المتجر الحالية
7. Realtime

أو شغّل ملفات `supabase/migrations/*.sql` واحد واحد بالترتيب الرقمي.
لو كنت شغّلت 01–06 قبل كده، شغّل ملف 07 بس.

> لو كنت شغّلت مخططًا مختلفًا فيه جدول `store_documents` أو `admin_users`،
> ما تشغّلش الملف ده فوقه قبل ما تراجع التعارض، خصوصًا جدول `orders`
> ودالة `is_admin()`. الأسلم تبدأ بمشروع Supabase جديد أو تراجع الجداول
> الموجودة الأول.

## 3) إنشاء حساب الأدمن

1. من **Authentication → Users → Add user** اعمل حساب الأدمن.
2. فعّل **Auto Confirm User** لو ظهر.
3. من **SQL Editor** رقّي الحساب بعد تبديل الإيميل:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@example.com';
```

4. اتأكد:

```sql
select email, role from public.profiles;
```

5. اقفل **Allow new users to sign up** من إعدادات Authentication لو
   المتجر مش محتاج تسجيل عملاء.

## 4) متغيرات البيئة

انسخ `.env.example` إلى `.env.local`:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
```

على ويندوز PowerShell:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

بعدين:

```bash
npm install
npm run check:supabase
npm run dev
```

> خطأ `'next' is not recognized...` على ويندوز معناه غالبًا إن
> `node_modules` مش موجودة أو إنك مش واقف جوه فولدر المشروع.
> ادخل الفولدر اللي فيه `package.json` وشغّل `npm install` الأول،
> وبعدين `npm run dev`. ما تشغّلش `next` لوحده من غير تثبيت.

## 5) النشر

ضيف نفس المتغيرين في منصة النشر، مثلًا Vercel، واعمل Redeploy لأن
متغيرات `NEXT_PUBLIC_` بتتقرأ وقت البناء.

## 6) اختبار سريع

1. `npm run check:supabase` لازم يطبع أعداد الماركات والتصنيفات والمنتجات.
2. سجّل دخول `/admin` بحساب الأدمن وعدّل سعر منتج واضغط **حفظ ونشر**.
3. افتح المتجر في متصفح تاني؛ التعديل لازم يظهر.
4. ارفع صورة منتج؛ رابطها لازم يبقى من Supabase Storage.
5. اعمل طلب تجريبي؛ لازم يظهر في تبويب الطلبات برقم `AZ-...`،
   والمخزون ينقص، ورسالة الواتساب تستخدم نفس رقم الطلب والإجمالي.

## ملحوظات أمان

- الـ Publishable key آمن في المتصفح؛ الحماية من RLS وفحص الأدمن في RPC.
- الـ Secret/Service Role key بيعدّي RLS؛ لو اتبعت في شات أو اتسرب،
  اعمله Rotate/Revoke فورًا من إعدادات API Keys واعمل واحد جديد.
- الزائر يقدر يقرأ الكتالوج العام وينشئ طلبًا واشتراك نشرة، لكنه ما يقدرش
  يقرأ الطلبات أو يعدّل الكتالوج.
- أي حساب جديد دوره `user` تلقائيًا ومش يقدر يرقّي نفسه.
