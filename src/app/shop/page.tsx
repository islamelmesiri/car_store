import { Suspense } from "react";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "Shop All — AUTO ZONE",
  description:
    "Car accessories matched to your brand, model and year. Cash on delivery across Egypt.",
  path: "/shop",
});
import { ShopPage } from "@/components/home-shop";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap" style={{ padding: "40px 24px" }}>
          <div className="skeleton" />
        </div>
      }
    >
      <ShopPage />
    </Suspense>
  );
}
