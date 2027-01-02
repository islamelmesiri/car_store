import type { Metadata } from "next";
import { OrderSuccessPage } from "@/components/product-checkout";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Your order is ready — AUTO ZONE",
    description: "Your AUTO ZONE order is ready to send on WhatsApp.",
    path: "/order-success",
  }),
  robots: { index: false, follow: false },
};

export default function Page() {
  return <OrderSuccessPage />;
}
