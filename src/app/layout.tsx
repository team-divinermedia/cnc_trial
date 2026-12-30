import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";

export const metadata: Metadata = {
  title: "CNC Commercial Laundry V3 — Frost & Editorial UI",
  description: "Concept n Contact commercial hotel laundry chalan tracking, wash floor, and editorial billing portal.",
  manifest: "/manifest.json",
  icons: { icon: "/cnc-logo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#EEF2FC",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
