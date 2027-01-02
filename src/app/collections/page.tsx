import type { Metadata } from "next";
import { CollectionsIndexPage } from "@/components/home-shop";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "Collections — AUTO ZONE",
  description:
    "Floor mats, trunk mats, car covers and key covers matched to your car. Cash on delivery across Egypt.",
  path: "/collections",
});

export default function Page() {
  return <CollectionsIndexPage />;
}
