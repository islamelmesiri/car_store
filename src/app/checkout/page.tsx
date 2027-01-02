import type { Metadata } from "next";
import { CheckoutPage } from "@/components/product-checkout";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Complete Your Order — AUTO ZONE",
    description: "Complete your AUTO ZONE order — cash on delivery across Egypt.",
    path: "/checkout",
  }),
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CheckoutPage />;
}
