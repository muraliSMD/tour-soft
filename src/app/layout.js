import { Inter } from "next/font/google";
import "./globals.css";
import GlobalPopup from "@/components/ui/GlobalPopup";
import PresenceTracker from "@/components/PresenceTracker";
import PwaInstallButton from "@/components/PwaInstallButton";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: 'swap',
});

export const metadata = {
  title: "Play Nexa | Premium Tournament Management",
  description: "The ultimate platform for organizing and managing multi-sport tournaments with ease and style.",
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

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#171717",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="bg-background text-text-main antialiased min-h-screen overflow-x-hidden"
      >
        {children}
        <PresenceTracker />
        <PwaInstallButton />
        <GlobalPopup />
      </body>
    </html>
  );
}
