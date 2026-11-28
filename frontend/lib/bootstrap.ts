/**
 * Pengambilan metadata awal di sisi server (Server Component).
 *
 * Katalog model, definisi kelas, dan status server diambil saat halaman
 * dirender, bukan setelah komponen klien mount. Efeknya: tidak ada kedipan
 * skeleton, satu round-trip lebih sedikit dari browser, dan komponen klien
 * tidak perlu effect fetch-on-mount.
 *
 * SICUPANG_API_URL dipakai kalau server Next punya jalur berbeda ke backend
 * (mis. jaringan internal), kalau tidak ada jatuh ke alamat publik yang sama
 * dengan yang dipakai browser.
 */

import type { ClassInfo, HealthResponse, ModelCatalogItem } from "./api";
import { API_BASE } from "./api";

export interface Bootstrap {
  models: ModelCatalogItem[];
  classes: ClassInfo[];
  health: HealthResponse | null;
  error: string | null;
}

const SERVER_API_BASE =
  process.env.SICUPANG_API_URL?.replace(/\/$/, "") ?? API_BASE;

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${SERVER_API_BASE}${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} pada ${path}`);
  return response.json() as Promise<T>;
}

export async function getBootstrap(): Promise<Bootstrap> {
  try {
    const [models, classes, health] = await Promise.all([
      fetchJson<ModelCatalogItem[]>("/api/models"),
      fetchJson<ClassInfo[]>("/api/classes"),
      fetchJson<HealthResponse>("/api/health"),
    ]);
    return { models, classes, health, error: null };
  } catch (error) {
    // Backend mati bukan alasan halaman gagal dirender: kirim pesannya ke
    // klien supaya bisa ditampilkan beserta tombol coba lagi.
    const detail = error instanceof Error ? error.message : "penyebab tidak diketahui";
    return {
      models: [],
      classes: [],
      health: null,
      error: `Tidak bisa menghubungi server SiCupang (${detail}).`,
    };
  }
}
