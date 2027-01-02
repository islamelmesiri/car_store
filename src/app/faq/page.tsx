import type { Metadata } from "next";
import { FaqPage } from "@/components/static-pages";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "FAQ — AUTO ZONE",
  description:
    "Answers about fitment, cash on delivery, shipping and returns at AUTO ZONE.",
  path: "/faq",
});

export default function Page() {
  return <FaqPage />;
}
