import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PageAnalytics } from "./PageAnalytics";
import { flightPreview } from "./practice/flight/preview";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sector",
  description:
    "Live ATC, traffic, and weather on one map. Hear a controller, see who they're talking to.",
};

// The scope fills the viewport exactly; the page itself never scrolls.
export const viewport: Viewport = {
  themeColor: "#070a0e",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full overflow-hidden">
        {children}
        {/* The root layout persists across navigation. Keep the tracking
            script out of the entire isolated rehearsal build. */}
        {!flightPreview && process.env.VERCEL_ENV === "production" && <PageAnalytics />}
      </body>
    </html>
  );
}
