import type { Metadata } from "next";
import { FavoritesPage } from "@/components/home-shop";

export const metadata: Metadata = { title: "المفضلة — AUTO ZONE" };

export default function Page() {
  return <FavoritesPage />;
}
