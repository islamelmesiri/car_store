import type { Metadata } from "next";
import { HomePage } from "@/components/home-shop";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "AUTO ZONE — Premium Car Accessories",
  description:
    "Premium car accessories by brand and collection, matched to your exact car. Cash on delivery across Egypt.",
  path: "/",
});

export default function Page() {
  return <HomePage />;
}
