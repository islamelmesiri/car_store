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
  title: "AUTO ZONE — Premium Car Accessories",
  description: "Premium car accessories by brand and collection. Cash on delivery across Egypt.",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "AUTO ZONE",
    title: "AUTO ZONE — Premium Car Accessories",
    description: "Premium car accessories by brand and collection. Cash on delivery across Egypt.",
    images: [{ url: "/assets/logo/cover-og.jpg", width: 1200, height: 630, alt: "AUTO ZONE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AUTO ZONE — Premium Car Accessories",
    description: "Premium car accessories by brand and collection. Cash on delivery across Egypt.",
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
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${inter.variable} ${spaceGrotesk.variable} ${ibmPlexSansArabic.variable}`}
    >
      <body>
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{localStorage.removeItem("za_lang");var raw=sessionStorage.getItem("za_lang_session");var saved=raw?JSON.parse(raw):null;var valid=saved&&(saved.lang==="ar"||saved.lang==="en")&&saved.expiresAt>Date.now();var lang=valid?saved.lang:"en";if(!valid)sessionStorage.removeItem("za_lang_session");var root=document.documentElement;root.lang=lang;root.dir=lang==="ar"?"rtl":"ltr";root.dataset.sessionLang=lang;if(lang==="ar"){root.dataset.langPending="1";setTimeout(function(){delete root.dataset.langPending},2500)}}catch(e){}})();`,
          }}
        />
        <StoreProvider>
          <AnalyticsTracker />
          <StoreChrome>{children}</StoreChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
