import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kurban Yönetim Paneli",
  description: "Kurbanlık satış yerleri ve işletmeler için Next.js + Supabase yönetim sistemi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
