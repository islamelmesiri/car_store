import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandPage } from "@/components/home-shop";
import {
  brandMetadata,
  findVisibleBrand,
  getServerStore,
  notFoundMetadata,
} from "@/lib/server-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { store } = await getServerStore();
  const brand = findVisibleBrand(store, slug);
  return brand ? brandMetadata(store, brand) : notFoundMetadata();
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { store } = await getServerStore();
  if (!findVisibleBrand(store, slug)) notFound();
  return (
    <Suspense
      fallback={
        <div className="wrap" style={{ padding: "40px 24px" }}>
          <div className="skeleton" />
        </div>
      }
    >
      <BrandPage slug={slug} />
    </Suspense>
  );
}
