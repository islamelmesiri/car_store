// توليد seed.sql من بيانات الموقع الحالية (data.js)
// التشغيل: node supabase/generate-seed.mjs
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(readFileSync(join(root, "data.js"), "utf8") + ";this.S=DEFAULT_STORE", ctx);
const s = ctx.S;

const q = v => v === null || v === undefined ? "null"
  : typeof v === "number" || typeof v === "boolean" ? String(v)
  : "'" + String(v).replace(/'/g, "''") + "'";
const jb = v => q(JSON.stringify(v)) + "::jsonb";
const slugify = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const brandIdBySlug = Object.fromEntries(s.brands.map(b => [b.slug, b.id]));
const catIdBySlug = Object.fromEntries(s.categories.map(c => [c.slug, c.id]));

let out = `-- ============================================================
-- AUTO ZONE — 06) Seed: بيانات الموقع الحالية (مولّدة من data.js)
-- ${s.brands.length} ماركة، ${s.categories.length} تصنيفات، ${s.products.length} منتج.
-- آمن للتشغيل أكتر من مرة (on conflict do update).
-- لإعادة التوليد بعد تعديل data.js: node supabase/generate-seed.mjs
-- ============================================================

insert into public.store_settings (id, version, settings, hero, home_texts, trust, policies)
values (1, ${s.version}, ${jb(s.settings)}, ${jb(s.hero)}, ${jb(s.homeTexts)}, ${jb(s.trust)}, ${jb(s.policies)})
on conflict (id) do update set version=excluded.version, settings=excluded.settings,
  hero=excluded.hero, home_texts=excluded.home_texts, trust=excluded.trust, policies=excluded.policies;

`;

out += "insert into public.categories (id, slug, name_en, name_ar, image_url, is_hidden, sort_order) values\n"
  + s.categories.map(c => `  (${q(c.id)}, ${q(c.slug)}, ${q(c.name)}, ${q(c.nameAr)}, ${q(c.image)}, ${!!c.hidden}, ${c.order})`).join(",\n")
  + "\non conflict (id) do update set slug=excluded.slug, name_en=excluded.name_en, name_ar=excluded.name_ar,\n  image_url=excluded.image_url, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;\n\n";

out += "insert into public.car_brands (id, slug, name_en, name_ar, logo_url, desc_en, desc_ar, featured, is_hidden, sort_order) values\n"
  + s.brands.map(b => `  (${q(b.id)}, ${q(b.slug)}, ${q(b.name)}, ${q(b.nameAr)}, ${q(b.logo)}, ${q(b.descEn)}, ${q(b.descAr)}, ${!!b.featured}, ${!!b.hidden}, ${b.order})`).join(",\n")
  + "\non conflict (id) do update set slug=excluded.slug, name_en=excluded.name_en, name_ar=excluded.name_ar,\n  logo_url=excluded.logo_url, desc_en=excluded.desc_en, desc_ar=excluded.desc_ar,\n  featured=excluded.featured, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;\n\n";

const models = s.brands.flatMap(b => (b.models || []).map((m, i) =>
  `  (${q(b.slug + "-" + slugify(m))}, ${q(b.id)}, ${q(m)}, ${i + 1})`));
out += "insert into public.brand_models (id, brand_id, name, sort_order) values\n"
  + models.join(",\n")
  + "\non conflict (brand_id, name) do update set sort_order=excluded.sort_order;\n\n";

out += "insert into public.products (id, slug, category_id, name_en, name_ar, price, compare_at, stock,\n  best_seller, featured, is_hidden, sort_order, options, desc_en, desc_ar, specs) values\n"
  + s.products.map(p => `  (${q(p.id)}, ${q(p.slug)}, ${q(catIdBySlug[p.category])}, ${q(p.name)}, ${q(p.nameAr)}, ${p.price}, ${p.compareAt ?? "null"}, ${p.stock}, ${!!p.bestSeller}, ${!!p.featured}, ${!!p.hidden}, ${p.order}, ${jb(p.options || [])}, ${q(p.descEn)}, ${q(p.descAr)}, ${jb(p.specs || [])})`).join(",\n")
  + "\non conflict (id) do update set slug=excluded.slug, category_id=excluded.category_id,\n  name_en=excluded.name_en, name_ar=excluded.name_ar, price=excluded.price,\n  compare_at=excluded.compare_at, stock=excluded.stock, best_seller=excluded.best_seller,\n  featured=excluded.featured, is_hidden=excluded.is_hidden, sort_order=excluded.sort_order,\n  options=excluded.options, desc_en=excluded.desc_en, desc_ar=excluded.desc_ar, specs=excluded.specs;\n\n";

const images = s.products.flatMap(p => (p.images || []).map((url, i) =>
  `  (${q(p.id)}, ${q(url)}, ${i + 1})`));
out += "-- صور المنتجات (استبدال كامل للمنتجات المزروعة)\n"
  + `delete from public.product_images where product_id in (${s.products.map(p => q(p.id)).join(", ")});\n`
  + "insert into public.product_images (product_id, url, sort_order) values\n"
  + images.join(",\n") + ";\n\n";

const fitments = s.products.flatMap(p => (p.fitment?.brands || [])
  .filter(slug => brandIdBySlug[slug])
  .map(slug => `  (${q(p.id)}, ${q(brandIdBySlug[slug])}, null, ${p.fitment.yearFrom ?? "null"}, ${p.fitment.yearTo ?? "null"})`));
out += "-- توافق المنتجات مع الماركات والسنوات\n"
  + `delete from public.product_fitments where product_id in (${s.products.map(p => q(p.id)).join(", ")});\n`
  + "insert into public.product_fitments (product_id, brand_id, model_id, year_from, year_to) values\n"
  + fitments.join(",\n") + ";\n\n";

out += "insert into public.reviews (id, name_en, name_ar, product_en, product_ar, image_url, is_hidden, sort_order) values\n"
  + s.reviews.map(r => `  (${q(r.id)}, ${q(r.name)}, ${q(r.nameAr)}, ${q(r.product)}, ${q(r.productAr)}, ${q(r.image)}, ${!!r.hidden}, ${r.order})`).join(",\n")
  + "\non conflict (id) do update set name_en=excluded.name_en, name_ar=excluded.name_ar,\n  product_en=excluded.product_en, product_ar=excluded.product_ar, image_url=excluded.image_url,\n  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;\n\n";

out += "insert into public.banners (id, image_url, eyebrow_en, eyebrow_ar, title_en, title_ar, cta_en, cta_ar, link, is_hidden, sort_order) values\n"
  + s.banners.map(b => `  (${q(b.id)}, ${q(b.image)}, ${q(b.eyebrowEn)}, ${q(b.eyebrowAr)}, ${q(b.titleEn)}, ${q(b.titleAr)}, ${q(b.ctaEn)}, ${q(b.ctaAr)}, ${q(b.link)}, ${!!b.hidden}, ${b.order})`).join(",\n")
  + "\non conflict (id) do update set image_url=excluded.image_url, eyebrow_en=excluded.eyebrow_en,\n  eyebrow_ar=excluded.eyebrow_ar, title_en=excluded.title_en, title_ar=excluded.title_ar,\n  cta_en=excluded.cta_en, cta_ar=excluded.cta_ar, link=excluded.link,\n  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;\n\n";

out += "insert into public.faqs (id, question_en, question_ar, answer_en, answer_ar, is_hidden, sort_order) values\n"
  + s.faqs.map(f => `  (${q(f.id)}, ${q(f.qEn)}, ${q(f.qAr)}, ${q(f.aEn)}, ${q(f.aAr)}, ${!!f.hidden}, ${f.order})`).join(",\n")
  + "\non conflict (id) do update set question_en=excluded.question_en, question_ar=excluded.question_ar,\n  answer_en=excluded.answer_en, answer_ar=excluded.answer_ar,\n  is_hidden=excluded.is_hidden, sort_order=excluded.sort_order;\n";

writeFileSync(join(root, "supabase/migrations/20261222000600_seed.sql"), out);
console.log("seed written:", out.length, "bytes,",
  s.brands.length, "brands,", s.categories.length, "categories,",
  s.products.length, "products,", images.length, "images,", fitments.length, "fitments");
