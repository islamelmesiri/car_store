// Local white brand logos for marques not available on Simple Icons.
// Used automatically when a brand has no logo set in admin/database.
export const LOCAL_BRAND_LOGOS: Record<string, string> = {
  baic: "assets/brands/baic.png",
  byd: "assets/brands/byd.svg",
  changan: "assets/brands/changan.svg",
  chery: "assets/brands/chery.svg",
  cupra: "assets/brands/cupra.svg",
  forthing: "assets/brands/forthing.png",
  geely: "assets/brands/geely.svg",
  haval: "assets/brands/haval.svg",
  jetour: "assets/brands/jetour.svg",
  soueast: "assets/brands/soueast.png",
};

export function brandLogo(brand: { slug: string; logo?: string }): string {
  return brand.logo || LOCAL_BRAND_LOGOS[brand.slug] || "";
}
