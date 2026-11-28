import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * Alamat IPv4 lokal mesin ini (mis. 192.168.1.10).
 *
 * allowedDevOrigins hanya menerima string persis, tanpa wildcard, jadi IP
 * LAN dideteksi saat konfigurasi dimuat. Gunanya: dev server bisa dibuka
 * dari HP di wifi yang sama untuk menguji PWA dan kamera. Tanpa ini Next 16
 * memblokir asset dev dari origin tersebut dan halaman tampil tanpa
 * interaktivitas.
 */
function localAddresses(): string[] {
  const found = new Set<string>(["127.0.0.1"]);
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) found.add(entry.address);
    }
  }
  return [...found];
}

const nextConfig: NextConfig = {
  allowedDevOrigins: localAddresses(),
};

export default nextConfig;
