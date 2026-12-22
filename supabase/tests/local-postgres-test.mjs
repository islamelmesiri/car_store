// اختبار SQL محلياً على PostgreSQL حقيقي (PGlite = Postgres WASM)
// مع محاكاة auth/storage بتوع Supabase. مش بديل عن مشروع Supabase حقيقي.
// التشغيل:
//   mkdir /tmp/pgtest && cd /tmp/pgtest && npm init -y && npm i @electric-sql/pglite
//   PGLITE=/tmp/pgtest/node_modules/@electric-sql/pglite/dist/index.js \
//     node supabase/tests/local-postgres-test.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { PGlite } = await import(process.env.PGLITE || "@electric-sql/pglite");
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const db = new PGlite();
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ✓", name); }
  else { fail++; console.log("  ✗", name, extra); }
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];

// محاكاة Supabase: auth.users + auth.uid() + أدوار + storage
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (
    id text primary key, name text, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets(id), name text, owner uuid);
  alter table storage.objects enable row level security;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage on schema public, auth, storage to anon, authenticated;
  create publication supabase_realtime;
`);

const files = readdirSync(join(root, "supabase/migrations")).sort();
for (const f of files) {
  await db.exec(readFileSync(join(root, "supabase/migrations", f), "utf8"));
  console.log("applied", f);
}

const as = async (role, uid) => {
  await db.exec(`reset role; select set_config('test.uid', '${uid || ""}', false); set role ${role};`);
};
const reset = () => db.exec("reset role; select set_config('test.uid','',false);");

// --- Seed + get_storefront ---
await as("anon");
let sf = (await one("select public.get_storefront() as s")).s;
check("get_storefront: 33 brands", sf.brands.length === 33, sf.brands.length);
check("get_storefront: 8 categories", sf.categories.length === 8);
check("get_storefront: 20 products", sf.products.length === 20);
check("get_storefront: settings/whatsapp", sf.settings.whatsapp === "201000000000");
check("get_storefront: product shape", sf.products[0].category === "floor-mats"
  && sf.products[0].images.length === 3 && sf.products[0].fitment.brands.includes("bmw"));
check("anon cannot read orders", await q("select * from public.orders").then(() => false, () => true));
check("anon cannot read profiles", await q("select * from public.profiles").then(() => false, () => true));

// --- place_order as guest: totals from DB, stock decremented ---
const before = (await one("select stock, price from public.products where id='p1'")).stock;
const order = (await one(
  `select public.place_order('أحمد محمد','01012345678','القاهرة','شارع التحرير عمارة 5','',
     'BMW','X5',2022,'[{"id":"p1","qty":2,"option":"Black"}]'::jsonb) as o`)).o;
check("place_order: order number", /^AZ-\d+$/.test(order.order_number), order.order_number);
check("place_order: subtotal from DB price", Number(order.subtotal) === 4900, order.subtotal);
check("place_order: free shipping over 3000", Number(order.shipping_fee) === 0);
check("place_order: total", Number(order.total) === 4900);
await reset();
const after = (await one("select stock from public.products where id='p1'")).stock;
check("place_order: stock decremented", after === before - 2, `${before}->${after}`);
check("order_items saved", (await one("select count(*)::int c from public.order_items")).c === 1);

// shipping fee under threshold + failures
await as("anon");
const small = (await one(
  `select public.place_order('سارة علي','01112345678','الجيزة','شارع الهرم عمارة 9','','','',null,
     '[{"id":"p19","qty":1,"option":""}]'::jsonb) as o`)).o;
check("place_order: shipping fee under threshold", Number(small.shipping_fee) === 120, small.shipping_fee);
check("place_order: bad phone rejected", await q(
  `select public.place_order('أحمد محمد','123','القاهرة','شارع التحرير عمارة 5','','','',null,'[{"id":"p1","qty":1}]'::jsonb)`)
  .then(() => false, () => true));
check("place_order: sold out rejected", await q(
  `select public.place_order('أحمد محمد','01012345678','القاهرة','شارع التحرير عمارة 5','','','',null,'[{"id":"p7","qty":1}]'::jsonb)`)
  .then(() => false, () => true));
check("place_order: over-stock rejected", await q(
  `select public.place_order('أحمد محمد','01012345678','القاهرة','شارع التحرير عمارة 5','','','',null,'[{"id":"p13","qty":99}]'::jsonb)`)
  .then(() => false, () => true));
check("place_order: fake product rejected", await q(
  `select public.place_order('أحمد محمد','01012345678','القاهرة','شارع التحرير عمارة 5','','','',null,'[{"id":"nope","qty":1}]'::jsonb)`)
  .then(() => false, () => true));

// --- Auth trigger + roles ---
await reset();
const userId = "11111111-1111-1111-1111-111111111111";
const adminId = "22222222-2222-2222-2222-222222222222";
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data)
  values ('${userId}','user@test.com','{"full_name":"مستخدم","role":"admin"}'::jsonb),
         ('${adminId}','admin@test.com','{"full_name":"أدمن"}'::jsonb);`);
let prof = await one("select role from public.profiles where id=$1", [userId]);
check("trigger creates profile, role forced to user", prof.role === "user", prof.role);
await db.exec(`update public.profiles set role='admin' where id='${adminId}';`);

// user sees own orders only; cannot self-promote; cannot publish
await as("authenticated", userId);
const ownOrder = (await one(
  `select public.place_order('مستخدم عادي','01212345678','القاهرة','شارع مصطفى النحاس 12','','','',null,
     '[{"id":"p2","qty":1,"option":""}]'::jsonb) as o`)).o;
const myOrders = await q("select order_number from public.orders");
check("user sees only own orders", myOrders.length === 1
  && myOrders[0].order_number === ownOrder.order_number, JSON.stringify(myOrders));
check("user cannot self-promote to admin", await q(
  "update public.profiles set role='admin' where id=$1", [userId]).then(() => false, () => true));
check("user cannot publish storefront", await q(
  "select public.publish_storefront('{\"settings\":{}}'::jsonb)").then(() => false, () => true));
check("user cannot read newsletter", (await q("select * from public.newsletter_subscribers")).length === 0);
check("user cannot update product price", await q(
  "update public.products set price=1 where id='p1' returning id")
  .then(r => r.length === 0, () => true));

// --- Admin: publish, stats, order status, hidden visibility ---
await as("authenticated", adminId);
sf = (await one("select public.admin_get_storefront() as s")).s;
sf.products[0].price = 2600;
sf.reviews.push({ id: "rev-test", name: "Test", nameAr: "اختبار", product: "X",
  productAr: "منتج", image: "", hidden: false, order: 99 });
sf.products[1].hidden = true;
await q("select public.publish_storefront($1::jsonb)", [JSON.stringify(sf)]);
await reset();
check("admin publish: price updated", Number((await one(
  "select price from public.products where id='p1'")).price) === 2600);
check("admin publish: review added", (await one(
  "select count(*)::int c from public.reviews where id='rev-test'")).c === 1);
await as("anon");
sf = (await one("select public.get_storefront() as s")).s;
check("hidden product not in public storefront", sf.products.length === 19
  && !sf.products.some(p => p.id === "p2"));
await as("authenticated", adminId);
const stats = (await one("select public.admin_stats() as s")).s;
check("admin_stats", stats.orders_total >= 3 && stats.products === 20, JSON.stringify(stats));
const oid = (await one("select id from public.orders order by created_at limit 1")).id;
const upd = (await one("select public.admin_update_order_status($1,'confirmed') as o", [oid])).o;
check("admin_update_order_status", upd.status === "confirmed");
const allOrders = await q("select id from public.orders");
check("admin sees all orders", allOrders.length >= 3);

// --- Newsletter + storage buckets ---
await as("anon");
await q("select public.subscribe_newsletter('Test@Example.com')");
await q("select public.subscribe_newsletter('test@example.com')");
await reset();
check("newsletter deduped", (await one(
  "select count(*)::int c from public.newsletter_subscribers")).c === 1);
check("storage buckets created", (await one(
  "select count(*)::int c from storage.buckets where public")).c === 3);
await as("authenticated", userId);
check("non-admin cannot upload storage", await q(
  "insert into storage.objects (bucket_id, name) values ('product-images','x.png')")
  .then(() => false, () => true));
await as("authenticated", adminId);
check("admin can upload storage", await q(
  "insert into storage.objects (bucket_id, name) values ('product-images','x.png') returning id")
  .then(r => r.length === 1, () => false));

await reset();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
