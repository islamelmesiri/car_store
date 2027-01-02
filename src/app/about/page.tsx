import type { Metadata } from "next";
import { AboutPage } from "@/components/static-pages";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = pageMetadata({
  title: "About — AUTO ZONE",
  description:
    "AUTO ZONE: car accessories engineered for your exact car, delivered anywhere in Egypt with cash on delivery.",
  path: "/about",
});

export default function Page() {
  return <AboutPage />;
}
