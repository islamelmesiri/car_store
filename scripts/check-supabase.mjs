import { readFileSync, existsSync } from "node:fs";

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key || url.includes("your-project-ref") || key.includes("your-key")) {
  console.error("Supabase is not configured. Copy .env.example to .env.local and fill in the project URL + publishable key.");
  process.exit(1);
}

const response = await fetch(`${url}/rest/v1/rpc/get_storefront`, {
  method: "POST",
  headers: { apikey: key, "Content-Type": "application/json" },
  body: "{}",
});

if (!response.ok) {
  console.error(`Supabase check failed (${response.status}): ${await response.text()}`);
  console.error("Run supabase/setup.sql in the SQL Editor (or migrations 01-07 in order), then try again.");
  process.exit(1);
}

const store = await response.json();
console.log(
  `Supabase OK: get_storefront returned ${store.brands?.length ?? 0} brands, ` +
    `${store.categories?.length ?? 0} categories, ${store.products?.length ?? 0} products.`,
);
