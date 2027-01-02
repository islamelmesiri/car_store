import type { Metadata } from "next";
import { FavoritesPage } from "@/components/home-shop";
import { pageMetadata } from "@/lib/server-store";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Favorites — AUTO ZONE",
    description: "Your saved AUTO ZONE products.",
    path: "/favorites",
  }),
  robots: { index: false, follow: false },
};

export default function Page() {
  return <FavoritesPage />;
}
