import { Suspense } from "react";
import type { Metadata } from "next";
import { OffersPage } from "@/components/home-shop";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "Offers — AUTO ZONE",
  description:
    "Discounted car accessories matched to your model and year. Cash on delivery across Egypt.",
  path: "/offers",
});

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap" style={{ padding: "40px 24px" }}>
          <div className="skeleton" />
        </div>
      }
    >
      <OffersPage />
    </Suspense>
  );
}
