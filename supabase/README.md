# Supabase — AUTO ZONE

المخطط الرسمي الحالي هو ملفات `migrations/` من 01 إلى 07.
أسهل تشغيل: انسخ `setup.sql` كله في Supabase SQL Editor واضغط Run.
لو شغّلت 01–06 قبل كده، شغّل `migrations/20261222000700_realtime.sql` بس.

بعد SQL:

1. اعمل حساب الأدمن من Authentication → Users وفعّل Auto Confirm User.
2. رقّيه من SQL Editor:

```sql
update public.profiles set role = 'admin'
where email = 'admin@example.com';
```

3. حط Project URL والـ Publishable key في `.env.local`.
4. شغّل `npm install` ثم `npm run check:supabase` ثم `npm run dev`.

الشرح الكامل والتحذيرات في `../BACKEND.md`.
