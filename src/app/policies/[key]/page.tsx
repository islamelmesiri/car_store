import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PolicyPage } from "@/components/static-pages";
import { getServerStore, notFoundMetadata, pageMetadata } from "@/lib/server-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string }>;
}): Promise<Metadata> {
  const { key } = await params;
  const { store } = await getServerStore();
  const policy = store.policies[key];
  if (!policy) return notFoundMetadata();
  return pageMetadata({
    title: `${policy.titleEn || key} — AUTO ZONE`,
    description: policy.bodyEn || "AUTO ZONE store policy.",
    path: `/policies/${key}`,
  });
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { store } = await getServerStore();
  if (!store.policies[key]) notFound();
  return <PolicyPage policyKey={key} />;
}
