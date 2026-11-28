/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CropInfo } from "@/lib/api";
import { classNames, percent } from "@/lib/ui";

type Mode = "compare" | "heatmap" | "crop" | "original";

interface Props {
  /** Potongan persegi yang benar-benar masuk ke model. */
  analyzed: string;
  /** Overlay heatmap, geometri identik dengan `analyzed`. */
  gradcam: string | null;
  /** Foto asli dengan area analisis ditandai. Rasio aspeknya berbeda. */
  original: string;
  label: string;
  targetLayer: string;
  crop: CropInfo;
}

/**
 * Penampil hasil Grad-CAM.
 *
 * Catatan geometri yang penting: heatmap dihitung pada potongan persegi
 * berukuran 224x224, jadi basis overlay-nya HARUS potongan itu (`analyzed`),
 * bukan foto asli. Menggambar heatmap di atas foto asli yang rasio aspeknya
 * berbeda membuat posisi panas bergeser, persis bug yang membuat model
 * terlihat seolah memperhatikan latar belakang.
 *
 * Tab "Area analisis" menampilkan foto asli dengan kotak penanda, supaya
 * pengguna bisa melihat bagian mana yang terbuang.
 *
 * Reset state saat gambar berganti ditangani lewat prop key dari induk,
 * bukan effect.
 */
export default function HeatmapViewer({
  analyzed,
  gradcam,
  original,
  label,
  targetLayer,
  crop,
}: Props) {
  const [mode, setMode] = useState<Mode>(gradcam ? "compare" : "crop");
  const [split, setSplit] = useState(50);
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  const moveTo = useCallback((clientX: number) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const ratio = ((clientX - box.left) / box.width) * 100;
    setSplit(Math.min(100, Math.max(0, ratio)));
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (event: PointerEvent) => moveTo(event.clientX);
    const onUp = () => setDragging(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, moveTo]);

  const modes: Array<{ key: Mode; label: string; enabled: boolean }> = [
    { key: "compare", label: "Bandingkan", enabled: Boolean(gradcam) },
    { key: "heatmap", label: "Heatmap", enabled: Boolean(gradcam) },
    { key: "crop", label: "Yang dilihat model", enabled: true },
    { key: "original", label: "Area analisis", enabled: true },
  ];

  const showCompare = mode === "compare" && Boolean(gradcam);
  const showHeatmapFull = mode === "heatmap" && Boolean(gradcam);
  const showOriginal = mode === "original";

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tampilan gambar"
          className="flex flex-wrap gap-1"
        >
          {modes.map((item) => (
            <button
              key={item.key}
              role="tab"
              type="button"
              aria-selected={mode === item.key}
              disabled={!item.enabled}
              onClick={() => setMode(item.key)}
              className={classNames(
                // min-h-11: tab juga sasaran sentuh, ikut aturan 44px (R-03).
                "min-h-11 rounded-full border px-3 text-[11.5px] font-medium transition disabled:opacity-35",
                mode === item.key
                  ? "border-ink bg-ink text-paper"
                  : "border-line text-ink-2 hover:border-ink-3 hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {showCompare && (
          <span className="num text-[11px] text-ink-3">
            {Math.round(split)}% heatmap
          </span>
        )}
      </div>

      {showOriginal ? (
        <div className="overflow-hidden rounded-xl border border-line bg-paper-2">
          <img
            src={original}
            alt="Foto asli dengan kotak menandai area yang dianalisis model"
            className="block w-full"
            draggable={false}
          />
        </div>
      ) : (
        <div
          ref={frame}
          className={classNames(
            "relative overflow-hidden rounded-xl border border-line bg-paper-2 select-none",
            showCompare && "cursor-ew-resize",
          )}
          onPointerDown={(event) => {
            if (!showCompare) return;
            moveTo(event.clientX);
            setDragging(true);
          }}
        >
          <img
            src={analyzed}
            alt={`Potongan foto yang dianalisis model, diprediksi sebagai ${label}`}
            className="block w-full"
            draggable={false}
          />

          {gradcam && (showCompare || showHeatmapFull) && (
            <img
              src={gradcam}
              alt={`Peta panas Grad-CAM menyoroti area yang dipakai model untuk memutuskan ${label}`}
              className="absolute inset-0 block h-full w-full"
              draggable={false}
              style={
                showCompare ? { clipPath: `inset(0 ${100 - split}% 0 0)` } : undefined
              }
            />
          )}

          {showCompare && (
            <>
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 w-px bg-white"
                style={{ left: `${split}%` }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-ink/70"
                style={{ left: `${split}%` }}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 text-white"
                  fill="currentColor"
                >
                  <path d="M8.5 7 5 12l3.5 5V7Zm7 0v10l3.5-5-3.5-5Z" />
                </svg>
              </div>
            </>
          )}
        </div>
      )}

      {/* Kontrol setara untuk pengguna keyboard: geser pembatas tanpa mouse. */}
      {showCompare && (
        <label className="mt-4 block">
          <span className="sr-only">Posisi pembatas perbandingan heatmap</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(split)}
            onChange={(event) => setSplit(Number(event.target.value))}
            className="mt-4 min-h-11 w-full accent-[var(--color-ink)]"
          />
        </label>
      )}

      <p className="mt-4 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-3">
        {showOriginal ? (
          <>
            Kotak menandai bagian yang benar-benar dianalisis, yaitu{" "}
            <span className="num text-ink-2">{percent(crop.coverage, 0)}</span>{" "}
            luas foto. Dua hal memangkasnya: model hanya memakai potongan
            persegi di tengah, lalu tepi potongan itu ikut dibuang oleh
            center-crop. Batas terbaik yang mungkin adalah{" "}
            <span className="num text-ink-2">
              {percent(crop.max_coverage, 0)}
            </span>
            , tercapai kalau fotonya persegi
            {crop.relative_coverage < 0.99 && (
              <>
                {" "}
                (saat ini {percent(crop.relative_coverage, 0)} dari batas itu,
                jadi masih ada yang bisa diselamatkan lewat &quot;Sesuaikan
                area&quot;)
              </>
            )}
            . Area yang diredupkan tidak pernah dilihat model.
          </>
        ) : (
          <>
            Warna merah menandakan area yang paling menentukan keputusan model.
            Heatmap diambil dari layer konvolusi terakhir{" "}
            <code className="num text-ink-2">{targetLayer}</code> dan digambar
            pada potongan persegi yang persis dilihat model. Kalau panas
            terkonsentrasi di sirip dan ekor, model membaca ciri morfologi.
            Kalau panas justru di latar belakang, hasilnya patut dicurigai.
          </>
        )}
      </p>
    </div>
  );
}
