import { Inter } from "next/font/google";
import "./globals.css";
import GlobalPopup from "@/components/ui/GlobalPopup";
import PresenceTracker from "@/components/PresenceTracker";
import PwaInstallButton from "@/components/PwaInstallButton";
import SeoScripts from "@/components/SeoScripts";
import { getSeoSettings } from "@/lib/seoSettings";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: 'swap',
});

export async function generateMetadata() {
  const seo = await getSeoSettings();

  const verification = {};
  if (seo.googleSearchConsoleCode) {
    verification.google = seo.googleSearchConsoleCode;
  }
  if (seo.bingVerificationCode) {
    verification.other = {
      'msvalidate.01': seo.bingVerificationCode,
    };
  }

  let metadataBase;
  if (seo.canonicalBaseUrl) {
    try {
      metadataBase = new URL(seo.canonicalBaseUrl);
    } catch {
      metadataBase = undefined;
    }
  }

  const keywords = seo.siteKeywords
    ? seo.siteKeywords.split(',').map((k) => k.trim()).filter(Boolean)
    : undefined;

  return {
    ...(metadataBase ? { metadataBase } : {}),
    title: seo.siteTitle || "Play Nexa | Premium Tournament Management",
    description:
      seo.siteDescription ||
      "The ultimate platform for organizing and managing multi-sport tournaments with ease and style.",
    ...(keywords?.length ? { keywords } : {}),
    openGraph: {
      title: seo.siteTitle || "Play Nexa | Premium Tournament Management",
      description:
        seo.siteDescription ||
        "The ultimate platform for organizing and managing multi-sport tournaments with ease and style.",
      type: "website",
      ...(seo.canonicalBaseUrl ? { url: seo.canonicalBaseUrl } : {}),
      ...(seo.ogImageUrl ? { images: [{ url: seo.ogImageUrl }] } : {}),
    },
    robots: seo.robotsAllowIndexing === false
      ? { index: false, follow: false }
      : { index: true, follow: true },
    ...(Object.keys(verification).length > 0 ? { verification } : {}),
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "Play Nexa",
    },
    icons: {
      icon: [
        { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: "/icons/icon-192x192.png",
      apple: "/icons/icon-192x192.png",
    },
  };
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#171717",
};

export default async function RootLayout({ children }) {
  const seo = await getSeoSettings();

  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="bg-background text-text-main antialiased min-h-screen overflow-x-hidden"
      >
        <SeoScripts settings={seo} />
        {children}
        <PresenceTracker />
        <PwaInstallButton />
        <GlobalPopup />
      </body>
    </html>
  );
}
