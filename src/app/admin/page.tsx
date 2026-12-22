import type { Metadata } from "next";
import { AdminApp } from "@/components/admin-app";

export const metadata: Metadata = {
  title: "لوحة تحكم AUTO ZONE",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminApp />;
}
