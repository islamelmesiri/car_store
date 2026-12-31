import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { AnalyticsTracker } from "@/components/analytics-tracker";
import { StoreChrome } from "@/components/chrome";
import { StoreProvider } from "@/components/store-provider";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});
const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AUTO ZONE — إكسسوارات سيارات فاخرة",
  description: "إكسسوارات سيارات فاخرة حسب ماركة عربيتك والتصنيف. دفع عند الاستلام في كل مصر.",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "AUTO ZONE",
    title: "AUTO ZONE — إكسسوارات سيارات فاخرة",
    description: "إكسسوارات سيارات فاخرة حسب ماركة عربيتك والتصنيف. دفع عند الاستلام في كل مصر.",
    images: [{ url: "/assets/logo/cover-og.jpg", width: 1200, height: 630, alt: "AUTO ZONE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AUTO ZONE — إكسسوارات سيارات فاخرة",
    description: "إكسسوارات سيارات فاخرة حسب ماركة عربيتك والتصنيف. دفع عند الاستلام في كل مصر.",
    images: ["/assets/logo/cover-og.jpg"],
  },
  icons: {
    icon: [
      { url: "/assets/logo/favicon-v2.ico", sizes: "any" },
      { url: "/assets/logo/favicon-v2-64.png", sizes: "64x64", type: "image/png" },
    ],
    apple: "/assets/logo/apple-touch-icon-v2.png",
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0B0D10",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${inter.variable} ${spaceGrotesk.variable} ${ibmPlexSansArabic.variable}`}
    >
      <body>
        <StoreProvider>
          <AnalyticsTracker />
          <StoreChrome>{children}</StoreChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
