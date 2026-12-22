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
