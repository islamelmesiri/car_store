import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectionPage } from "@/components/home-shop";
import {
  categoryMetadata,
  findVisibleCategory,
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
  const category = findVisibleCategory(store, slug);
  return category ? categoryMetadata(store, category) : notFoundMetadata();
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { store } = await getServerStore();
  if (!findVisibleCategory(store, slug)) notFound();
  return (
    <Suspense
      fallback={
        <div className="wrap" style={{ padding: "40px 24px" }}>
          <div className="skeleton" />
        </div>
      }
    >
      <CollectionPage slug={slug} />
    </Suspense>
  );
}
