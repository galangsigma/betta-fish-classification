"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SAFE_FRACTION } from "@/lib/ui";

/** Sisi kotak keluaran. Cukup di atas 224 supaya tidak ada kehilangan detail. */
const OUT = 640;

/** Warna bantalan. Abu-abu netral, bukan hitam, agar tidak menciptakan tepi kontras palsu. */
const PAD_COLOR = "#808080";

/** Elemen yang bisa difokus, dipakai untuk menjebak Tab di dalam dialog (antislop R-32). */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Props {
  image: HTMLImageElement;
  fileName: string;
  /**
   * "initial" saat dialog terbuka otomatis setelah foto diunggah, sehingga
   * tombol sekunder berarti "lanjut tanpa menyesuaikan". "adjust" saat dibuka
   * dari hasil yang sudah ada, di mana tombol sekunder berarti batal.
   */
  mode: "initial" | "adjust";
  onDismiss: () => void;
  onConfirm: (file: File) => void;
}

/**
 * Pemilih area analisis (geser dan zoom pada kotak persegi).
 *
 * Kenapa ini ada. Model selalu memakai potongan PERSEGI di tengah foto:
 * pada foto 4:3 hanya ~58% luasnya yang dianalisis, pada 16:9 hanya ~43%.
 * Kalau ujung ekor atau sirip jatuh di luar potongan itu, pembeda utama
 * antar varietas hilang dan model bisa menebak Halfmoon untuk Plakat, atau
 * sebaliknya. Di sini pengguna menentukan sendiri area yang dikirim.
 *
 * Zoom di bawah "isi kotak" diizinkan supaya ikan yang sangat lebar tetap
 * bisa dimasukkan seluruhnya, dengan konsekuensi munculnya bantalan abu-abu
 * yang diberi tahu ke pengguna.
 */
export default function CropDialog({
  image,
  fileName,
  mode,
  onDismiss,
  onConfirm,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const iw = image.naturalWidth;
  const ih = image.naturalHeight;
  const coverScale = Math.max(OUT / iw, OUT / ih);   // isi kotak, tanpa bantalan
  const fitScale = Math.min(OUT / iw, OUT / ih);     // seluruh foto masuk
  const maxScale = coverScale * 4;

  const [scale, setScale] = useState(coverScale);
  const [offset, setOffset] = useState({
    x: (OUT - iw * coverScale) / 2,
    y: (OUT - ih * coverScale) / 2,
  });

  const usesPadding = scale < coverScale - 1e-6;

  /** Jaga gambar tetap menutupi kotak selama zoom masih >= coverScale. */
  const clamp = useCallback(
    (next: { x: number; y: number }, atScale: number) => {
      const w = iw * atScale;
      const h = ih * atScale;
      if (atScale >= coverScale - 1e-6) {
        return {
          x: Math.min(0, Math.max(OUT - w, next.x)),
          y: Math.min(0, Math.max(OUT - h, next.y)),
        };
      }
      // Mode bantalan: cukup pastikan gambar tidak digeser keluar kotak.
      const slackX = OUT - w;
      const slackY = OUT - h;
      return {
        x: Math.min(Math.max(next.x, -w * 0.25), slackX + w * 0.25),
        y: Math.min(Math.max(next.y, -h * 0.25), slackY + h * 0.25),
      };
    },
    [coverScale, ih, iw],
  );

  // Menggambar ke canvas = sinkronisasi ke sistem eksternal, bukan setState.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = PAD_COLOR;
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, offset.x, offset.y, iw * scale, ih * scale);
  }, [image, ih, iw, offset, scale]);

  /**
   * Fokus keyboard saat dialog terbuka.
   *
   * Dialog ini terbuka otomatis begitu foto dipilih, jadi sebelumnya fokus
   * tertinggal di BODY dan Tab pertama berjalan melewati sebelas kontrol di
   * belakang lapisan modal: pengguna keyboard berinteraksi dengan konten yang
   * tidak terlihat (antislop R-32). Di sini fokus dipindahkan ke kontrol
   * pertama di dalam dialog, dijaga tetap di dalam selama dialog terbuka, dan
   * dikembalikan ke elemen pemanggil saat ditutup.
   */
  useEffect(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();
    return () => {
      const previous = returnFocusRef.current;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  // Tutup dengan Escape, dan jaga Tab tetap di dalam dialog.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onDismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !panel.contains(active);
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  const cssToCanvas = useCallback((deltaPx: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return deltaPx;
    return deltaPx * (OUT / canvas.getBoundingClientRect().width);
  }, []);

  const applyScale = useCallback(
    (nextScale: number) => {
      const bounded = Math.min(maxScale, Math.max(fitScale, nextScale));
      // zoom terhadap titik tengah kotak supaya objek yang dibidik tidak lari
      const centerImgX = (OUT / 2 - offset.x) / scale;
      const centerImgY = (OUT / 2 - offset.y) / scale;
      const next = {
        x: OUT / 2 - centerImgX * bounded,
        y: OUT / 2 - centerImgY * bounded,
      };
      setScale(bounded);
      setOffset(clamp(next, bounded));
    },
    [clamp, fitScale, maxScale, offset.x, offset.y, scale],
  );

  const reset = useCallback(
    (target: number) => {
      setScale(target);
      setOffset({ x: (OUT - iw * target) / 2, y: (OUT - ih * target) / 2 });
    },
    [ih, iw],
  );

  function confirm() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const base = fileName.replace(/\.[^.]+$/, "") || "foto";
        onConfirm(new File([blob], `${base}-area.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-4 backdrop-blur-[2px]"
    >
      {/*
        Tinggi dibatasi ke viewport dan isinya dibuat bisa digulir, sementara
        baris tombol dipatok di bawah. Tanpa ini, pada layar pendek kartu
        melampaui jendela: judul terpotong di atas dan tombol "Analisis area
        ini" berada di luar area yang bisa dijangkau.
      */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="card flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden outline-none"
      >
        <div className="shrink-0 px-6 pt-6">
          {mode === "initial" && <p className="eyebrow mb-2">Sebelum dianalisis</p>}
          <h2 id="crop-title" className="text-[15px] font-semibold text-ink">
            Sesuaikan area analisis
          </h2>
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-2">
            Geser dan atur zoom sampai seluruh ikan masuk{" "}
            <span className="font-medium text-accent-2">garis putus-putus</span>,
            terutama ujung ekor dan sirip.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
        <div
          className="relative mx-auto mt-4 aspect-square w-full max-w-[min(100%,46dvh)] touch-none overflow-hidden rounded-xl border border-line bg-paper-2"
          onPointerDown={(event) => {
            (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
            dragRef.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const start = dragRef.current;
            if (!start) return;
            const dx = cssToCanvas(event.clientX - start.x);
            const dy = cssToCanvas(event.clientY - start.y);
            dragRef.current = { x: event.clientX, y: event.clientY };
            setOffset((current) =>
              clamp({ x: current.x + dx, y: current.y + dy }, scale),
            );
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onWheel={(event) => {
            event.preventDefault();
            applyScale(scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1));
          }}
        >
          <canvas
            ref={canvasRef}
            width={OUT}
            height={OUT}
            className="block h-full w-full cursor-move"
            aria-label="Pratinjau area yang akan dianalisis"
          />
          {/* garis bantu rule-of-thirds, membantu menempatkan ikan di tengah */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
          </div>

          {/* Batas yang benar-benar dianalisis: CenterCrop membuang tepi
              selebar 1 - 1/1.14 di setiap sisi, bahkan pada gambar persegi. */}
          <div
            aria-hidden
            className="pointer-events-none absolute border border-dashed border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
            style={{ inset: `${((1 - SAFE_FRACTION) / 2) * 100}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => reset(coverScale)}
            className="btn btn-line hover:border-ink"
          >
            Isi kotak
          </button>
          <button
            type="button"
            onClick={() => reset(fitScale)}
            className="btn btn-line hover:border-ink"
          >
            Seluruh foto masuk
          </button>
        </div>

        <label className="mt-4 block">
          <span className="eyebrow">Zoom</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(((scale - fitScale) / (maxScale - fitScale)) * 1000)}
            onChange={(event) =>
              applyScale(
                fitScale + (Number(event.target.value) / 1000) * (maxScale - fitScale),
              )
            }
            className="mt-2 min-h-11 w-full accent-[var(--color-ink)]"
          />
        </label>

        <p aria-live="polite" className="mt-3 text-[11px] leading-relaxed">
          {usesPadding ? (
            <span className="text-ink-2">
              Sisi kosong diisi bantalan abu-abu. Kondisi ini tidak ada di data
              latih, jadi hasilnya bisa sedikit bergeser.
            </span>
          ) : (
            <span className="text-ink-3">
              Tidak ada bantalan: seluruh kotak terisi foto.
            </span>
          )}
        </p>
        </div>

        {/* Baris tombol dipatok di bawah supaya selalu terjangkau. */}
        <div className="shrink-0 flex flex-wrap justify-end gap-2 border-t border-line bg-card px-6 py-4">
          <button
            type="button"
            onClick={onDismiss}
            className="btn text-ink-2 hover:text-ink"
          >
            {mode === "initial" ? "Pakai foto apa adanya" : "Batal"}
          </button>
          <button
            type="button"
            onClick={confirm}
            className="btn btn-solid hover:bg-black active:scale-[0.99]"
          >
            Analisis area ini
          </button>
        </div>
      </div>
    </div>
  );
}
