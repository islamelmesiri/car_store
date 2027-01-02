import type { Metadata } from "next";
import { ContactPage } from "@/components/static-pages";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "Contact Us — AUTO ZONE",
  description: "Contact AUTO ZONE on WhatsApp for help choosing accessories for your car.",
  path: "/contact",
});

export default function Page() {
  return <ContactPage />;
}
