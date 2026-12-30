"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ShopPage } from "@/components/home-shop";

function ShopWithParams() {
  const params = useSearchParams();
  return (
    <ShopPage
      key={`${params.get("q") || ""}|${params.get("brand") || ""}|${params.get("model") || ""}|${params.get("year") || ""}|${params.get("cat") || ""}`}
      initialQuery={params.get("q") || ""}
      initialBrand={params.get("brand") || ""}
      initialModel={params.get("model") || ""}
      initialYear={params.get("year") || ""}
      initialCategory={params.get("cat") || ""}
    />
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap" style={{ padding: "40px 24px" }}>
          <div className="skeleton" />
        </div>
      }
    >
      <ShopWithParams />
    </Suspense>
  );
}
