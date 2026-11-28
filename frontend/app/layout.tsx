import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Outfit } from "next/font/google";
import "./globals.css";

/**
 * Outfit: geometric sans dengan proporsi lebar dan terminal bersih, paling
 * dekat dengan tipografi papan referensi (Lufga) di antara font gratis.
 * Dipakai untuk judul display sekaligus antarmuka.
 */
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
});

/** Angka teknis (persentase, latensi, nama layer) supaya kolomnya rata. */
const mono = JetBrains_Mono({
  variable: "--font-mono-ui",
  subsets: ["latin"],
  display: "swap",
});

const DESCRIPTION =
  "Identifikasi varietas ikan cupang (Crowntail, Halfmoon, Plakat, Veiltail) " +
  "dari foto, lengkap dengan tingkat keyakinan dan penjelasan visual Grad-CAM.";

export const metadata: Metadata = {
  // Dibutuhkan agar URL gambar Open Graph absolut. Set NEXT_PUBLIC_SITE_URL
  // ke domain produksi saat deploy.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: "SiCupang: Sistem Identifikasi Cupang",
  description: DESCRIPTION,
  applicationName: "SiCupang",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "SiCupang",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  // Pratinjau saat link dibagikan di WhatsApp / grup Facebook, jalur utama
  // penyebaran aplikasi ini ke pengguna.
  openGraph: {
    type: "website",
    siteName: "SiCupang",
    title: "SiCupang: Sistem Identifikasi Cupang",
    description: DESCRIPTION,
    locale: "id_ID",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SiCupang: Sistem Identifikasi Cupang",
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f2ed",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${outfit.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
