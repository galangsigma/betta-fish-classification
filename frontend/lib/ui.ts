/** Helper tampilan yang dipakai beberapa komponen. */

import type { ClassName } from "./api";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Rasio Resize sebelum CenterCrop pada protokol evaluasi.
 * HARUS sama dengan RESIZE_RATIO di backend/app/config.py.
 */
export const EVAL_RESIZE_RATIO = 1.14;

/**
 * Fraksi sisi yang lolos dari CenterCrop. Bagian di luar fraksi ini (dihitung
 * dari tengah) selalu dibuang, bahkan pada foto persegi. Dipakai untuk
 * menggambar panduan di dialog pemilihan area.
 */
export const SAFE_FRACTION = 1 / EVAL_RESIZE_RATIO;

/**
 * Urutan kelas seperti pada config training. Dipakai saat menyusun kolom
 * tabel ekspor agar konsisten antar baris dan antar sesi.
 */
export const CLASSES_ORDER: ClassName[] = [
  "crowntail",
  "halfmoon",
  "plakat",
  "veiltail",
];

export const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

/**
 * Warna per kelas. Sengaja redup dan berbasis warna tanah: cukup berbeda
 * untuk membedakan empat kelas, tanpa membuat halaman terlihat ramai.
 * Hijau aksen tidak dipakai di sini karena dicadangkan untuk elemen merek.
 */
export const CLASS_COLOR: Record<
  ClassName,
  { bar: string; text: string; dot: string }
> = {
  crowntail: { bar: "bg-clay", text: "text-clay", dot: "bg-clay" },
  halfmoon: { bar: "bg-teal", text: "text-teal", dot: "bg-teal" },
  plakat: { bar: "bg-ochre", text: "text-ochre", dot: "bg-ochre" },
  veiltail: { bar: "bg-plum", text: "text-plum", dot: "bg-plum" },
};

/**
 * Pemisah desimal ditulis koma mengikuti kebiasaan Indonesia, supaya sejalan
 * dengan "1.278" dan "97,06%" yang sudah dipakai di halaman ini. Dikerjakan
 * dengan penggantian karakter, bukan `toLocaleString`, karena tabel ICU di
 * server dan di browser bisa berbeda dan itu memicu hydration mismatch.
 */
export function idNumber(value: string): string {
  return value.replace(".", ",");
}

export function percent(value: number, digits = 1): string {
  return `${idNumber((value * 100).toFixed(digits))}%`;
}

export function ms(value: number | null | undefined): string {
  if (value == null) return "-";
  return value >= 1000
    ? `${idNumber((value / 1000).toFixed(2))} s`
    : `${Math.round(value)} ms`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${idNumber((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

/** Validasi sisi klien supaya pengguna tidak menunggu round-trip untuk file jelas-jelas salah. */
export function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `Format ${file.type || "tidak dikenal"} tidak didukung. Gunakan JPG, PNG, atau WebP.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `Ukuran file ${fileSize(file.size)} melebihi batas 10 MB.`;
  }
  return null;
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
