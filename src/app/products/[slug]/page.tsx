import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductPage } from "@/components/product-checkout";
import {
  findVisibleProduct,
  getServerStore,
  notFoundMetadata,
  productMetadata,
} from "@/lib/server-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { store } = await getServerStore();
  const product = findVisibleProduct(store, slug);
  return product ? productMetadata(store, product) : notFoundMetadata();
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { store } = await getServerStore();
  // Missing or hidden products are a real 404, not a soft-200 page.
  if (!findVisibleProduct(store, slug)) notFound();
  return <ProductPage slug={slug} />;
}
