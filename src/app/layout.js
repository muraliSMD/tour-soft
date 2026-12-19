import { Inter } from "next/font/google";
import "./globals.css";
import GlobalPopup from "@/components/ui/GlobalPopup";
import PresenceTracker from "@/components/PresenceTracker";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: 'swap',
});

export const metadata = {
  title: "Play Nexa | Premium Tournament Management",
  description: "The ultimate platform for organizing and managing multi-sport tournaments with ease and style.",
  icons: {
    icon: [
      { url: "/images/logo/play-nexa-favicon.png", type: "image/png" },
    ],
    shortcut: "/images/logo/play-nexa-favicon.png",
    apple: "/images/logo/play-nexa-favicon.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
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
        <GlobalPopup />
      </body>
    </html>
  );
}
