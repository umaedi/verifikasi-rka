import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Verifikasi RKA", template: "%s · Verifikasi RKA" },
  description: "Verifikasi DPPA/RKA-SKPD terhadap master Kepmendagri 050-5889/2021 dan perubahannya.",
  // aplikasi internal: jangan diindeks mesin pencari (juga header X-Robots-Tag di next.config.ts).
  // Ikon dari app/favicon.ico, icon.png, apple-icon.png (sama dengan portal SIAPTUBA).
  robots: {
    index: false, follow: false, nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${publicSans.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
