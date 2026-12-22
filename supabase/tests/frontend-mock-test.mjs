// اختبار ربط الواجهة بـ Supabase بمحاكاة fetch (من غير مشروع حقيقي)
// التشغيل: node supabase/tests/frontend-mock-test.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ✓", name); }
  else { fail++; console.log("  ✗", name, extra); }
};

function makeEnv(config, fetchImpl) {
  const storage = new Map();
  const ctx = {
    console, URLSearchParams, structuredClone, Date, JSON, Promise,
    location: { search: "" },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    fetch: fetchImpl,
  };
  ctx.window = ctx;
  ctx.window.STORE_BACKEND = config;
  vm.createContext(ctx);
  for (const f of ["data.js", "supabase-client.js", "store.js"]) {
    vm.runInContext(readFileSync(join(root, f), "utf8"), ctx, { filename: f });
  }
  ctx.DEFAULT_STORE = vm.runInContext("DEFAULT_STORE", ctx);
  return ctx;
}

// 1) إعدادات فاضية = وضع محلي، مفيش أي طلب شبكة
let calls = 0;
let env = makeEnv({ provider: "supabase", url: "", anonKey: "" },
  async () => { calls++; throw new Error("network"); });
check("empty config: backend disabled", env.backendEnabled() === false);
check("empty config: loadStoreFromBackend null, no network",
  (await env.loadStoreFromBackend()) === null && calls === 0);
check("empty config: local store loads", env.loadStore().products.length === 20);

// 2) وضع Backend وهمي: get_storefront + place_order + auth + publish
const seen = [];
const mockFetch = async (url, opts = {}) => {
  seen.push({ url, opts });
  const json = (body, ok = true, status = 200) => ({
    ok, status, text: async () => JSON.stringify(body),
    json: async () => body,
  });
  if (url.endsWith("/rest/v1/rpc/get_storefront")) {
    const s = structuredClone(env.DEFAULT_STORE);
    s.settings.whatsapp = "201111111111";
    return json(s);
  }
  if (url.endsWith("/rest/v1/rpc/place_order")) {
    const body = JSON.parse(opts.body);
    if (body.p_items[0].id === "p7") return json({ message: "المخزون لا يكفي" }, false, 400);
    return json({ order_number: "AZ-100001", subtotal: 4900, shipping_fee: 0, total: 4900 });
  }
  if (url.includes("/auth/v1/token?grant_type=password")) {
    return json({ access_token: "tok", refresh_token: "ref", expires_in: 3600,
      user: { id: "u1", email: "admin@test.com" } });
  }
  if (url.includes("/rest/v1/profiles")) {
    return json([{ id: "u1", email: "admin@test.com", role: "admin" }]);
  }
  if (url.endsWith("/rest/v1/rpc/publish_storefront")) return json({ ok: true });
  if (url.includes("/storage/v1/object/product-images/")) return json({ Key: "x" });
  return json({ message: "unexpected " + url }, false, 404);
};
env = makeEnv({ provider: "supabase", url: "https://demo.supabase.co/", anonKey: "anon-key" }, mockFetch);
check("mock config: backend enabled", env.backendEnabled() === true);
const remote = await env.loadStoreFromBackend();
check("mock: storefront from RPC", remote.settings.whatsapp === "201111111111"
  && remote.products.length === 20 && remote.brands.length === 33);
const order = await env.sbRpc("place_order", { p_items: [{ id: "p1", qty: 2, option: "Black" }] });
check("mock: place_order returns server totals", order.order_number === "AZ-100001" && order.total === 4900);
check("mock: place_order error surfaces Arabic message",
  await env.sbRpc("place_order", { p_items: [{ id: "p7", qty: 1 }] })
    .then(() => false, e => e.message.includes("المخزون")));
await env.sbSignIn("admin@test.com", "secret");
const profile = await env.sbMyProfile();
check("mock: sign in + admin profile", profile.role === "admin");
const authCall = seen.find(c => c.url.includes("/rest/v1/profiles"));
check("mock: session token sent", authCall.opts.headers.Authorization === "Bearer tok");
check("mock: anon key header sent", authCall.opts.headers.apikey === "anon-key");
await env.sbRpc("publish_storefront", { p_store: remote });
check("mock: publish RPC called", seen.some(c => c.url.endsWith("/rpc/publish_storefront")));

// رفع صورة data URL على Storage (fetch الداخلي للـ data URL يرجع blob)
const env2 = makeEnv({ provider: "supabase", url: "https://demo.supabase.co", anonKey: "k" },
  async (url, opts) => {
    if (String(url).startsWith("data:")) {
      return { blob: async () => ({ type: "image/webp" }) };
    }
    return { ok: true, status: 200, json: async () => ({}), text: async () => "{}" };
  });
const pub = await env2.sbUploadImage("product-images", "data:image/webp;base64,AAAA", "p1-1");
check("mock: upload returns public URL",
  pub.startsWith("https://demo.supabase.co/storage/v1/object/public/product-images/p1-1-")
  && pub.endsWith(".webp"), pub);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
