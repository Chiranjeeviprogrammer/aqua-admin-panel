import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "AquaPure Admin Panel | Water Purifier E-Commerce",
  description:
    "Real-time administration dashboard for AquaPure Water Purifier Store (Orders, Dealers, Service Desk, Products, Notifications).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
