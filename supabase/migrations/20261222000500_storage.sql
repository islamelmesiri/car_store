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
