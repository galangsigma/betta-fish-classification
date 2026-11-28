/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  API_BASE,
  ApiError,
  compare,
  getClasses,
  getHealth,
  getModels,
  predict,
  type ClassInfo,
  type CompareResponse,
  type HealthResponse,
  type ModelCatalogItem,
  type PredictResponse,
} from "@/lib/api";
import type { Bootstrap } from "@/lib/bootstrap";
import { classNames, percent } from "@/lib/ui";
import ClassReference from "./ClassReference";
import CropDialog from "./CropDialog";
import ModelPicker from "./ModelPicker";
import ResultPanel from "./ResultPanel";
import UploadZone from "./UploadZone";

interface HistoryItem {
  id: string;
  thumb: string;
  result: PredictResponse;
}

const HISTORY_LIMIT = 6;

/** Status dari backend ("ok") diterjemahkan supaya kalimatnya utuh berbahasa Indonesia. */
const STATUS_LABEL: Record<string, string> = { ok: "siap" };

/** Model default: yang ditandai default oleh server, jatuh ke mana pun yang siap. */
function pickModel(models: ModelCatalogItem[], fallback: string): string {
  const preferred =
    models.find((m) => m.is_default && m.available) ??
    models.find((m) => m.available);
  return preferred?.key ?? fallback;
}

export default function Classifier({ bootstrap }: { bootstrap: Bootstrap }) {
  // Metadata sudah ikut dalam HTML dari server, jadi state-nya berangkat
  // terisi. Tidak ada fetch-on-mount dan tidak ada kedipan skeleton.
  const [models, setModels] = useState<ModelCatalogItem[]>(bootstrap.models);
  const [classes, setClasses] = useState<ClassInfo[]>(bootstrap.classes);
  const [health, setHealth] = useState<HealthResponse | null>(bootstrap.health);
  const [bootError, setBootError] = useState<string | null>(bootstrap.error);
  const [reloading, setReloading] = useState(false);

  const [modelKey, setModelKey] = useState<string>(() =>
    pickModel(bootstrap.models, "resnet50"),
  );
  const [useGradcam, setUseGradcam] = useState(true);

  // File dan URL pratinjaunya disimpan bersama supaya object URL bisa
  // dibuat/dicabut tepat saat file berganti, tanpa effect yang memicu
  // render berantai.
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  // perbandingan lintas arsitektur
  const [compareResult, setCompareResult] = useState<CompareResponse | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  // dialog pemilihan area analisis
  const [cropTarget, setCropTarget] = useState<{
    file: File;
    image: HTMLImageElement;
    mode: "initial" | "adjust";
  } | null>(null);

  const inFlight = useRef<AbortController | null>(null);
  const compareInFlight = useRef<AbortController | null>(null);
  const resultAnchor = useRef<HTMLDivElement>(null);
  const previewUrl = useRef<string | null>(null);
  // Foto yang perbandingannya sudah dihitung. Mencegah keempat model
  // dijalankan ulang hanya karena pengguna berganti arsitektur terpilih.
  const comparedFile = useRef<File | null>(null);

  const swapSource = useCallback((picked: File | null) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    if (!picked) {
      previewUrl.current = null;
      setSource(null);
      return;
    }
    const url = URL.createObjectURL(picked);
    previewUrl.current = url;
    setSource({ file: picked, url });
  }, []);

  // Cabut object URL terakhir saat komponen dilepas (tanpa setState).
  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  // ---------- muat ulang metadata (dipicu tombol, bukan effect) ----------
  const retryBoot = useCallback(async () => {
    setReloading(true);
    setBootError(null);
    try {
      const [modelList, classList, healthInfo] = await Promise.all([
        getModels(),
        getClasses(),
        getHealth(),
      ]);
      setModels(modelList);
      setClasses(classList);
      setHealth(healthInfo);
      setModelKey((current) => {
        const stillUsable = modelList.some((m) => m.key === current && m.available);
        return stillUsable ? current : pickModel(modelList, current);
      });
    } catch (err) {
      setBootError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat konfigurasi dari server.",
      );
    } finally {
      setReloading(false);
    }
  }, []);

  // ---------- perbandingan lintas arsitektur ----------
  // Dijalankan otomatis, bukan lewat tombol: luaran utama penelitian ini
  // adalah perbandingan antar arsitektur, jadi itu yang seharusnya langsung
  // tersaji.
  const runCompare = useCallback(async (target: File) => {
    compareInFlight.current?.abort();
    const controller = new AbortController();
    compareInFlight.current = controller;

    setComparing(true);
    setCompareError(null);
    try {
      const response = await compare({ file: target, signal: controller.signal });
      setCompareResult(response);
      comparedFile.current = target;
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setCompareError(
        err instanceof ApiError ? err.message : "Terjadi kesalahan tak terduga.",
      );
    } finally {
      if (compareInFlight.current === controller) {
        compareInFlight.current = null;
        setComparing(false);
      }
    }
  }, []);

  // ---------- klasifikasi ----------
  const run = useCallback(
    async (target: File, model: string, gradcam: boolean) => {
      inFlight.current?.abort();          // batalkan request sebelumnya
      const controller = new AbortController();
      inFlight.current = controller;

      setBusy(true);
      setError(null);

      // Perbandingan hanya bergantung pada fotonya, bukan pada model yang
      // dipilih. Kalau fotonya sama dan hasilnya sudah ada, jangan hitung
      // ulang keempat arsitektur.
      if (comparedFile.current !== target) {
        compareInFlight.current?.abort();
        setCompareResult(null);
        setCompareError(null);
        comparedFile.current = null;
        void runCompare(target);          // jalan paralel dengan predict
      }

      try {
        const response = await predict({
          file: target,
          model,
          gradcam,
          signal: controller.signal,
        });
        setResult(response);
        setHistory((previous) =>
          [
            {
              id: `${Date.now()}`,
              thumb: response.images.original,
              result: response,
            },
            ...previous,
          ].slice(0, HISTORY_LIMIT),
        );
        // di layar sempit, hasil berada di bawah panel unggah
        if (window.matchMedia("(max-width: 1023px)").matches) {
          resultAnchor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError(
          err instanceof ApiError ? err.message : "Terjadi kesalahan tak terduga.",
        );
      } finally {
        if (inFlight.current === controller) {
          inFlight.current = null;
          setBusy(false);
        }
      }
    },
    [runCompare],
  );

  /** Muat gambar jadi elemen HTML agar bisa digambar ke canvas dialog. */
  const loadImage = useCallback(async (url: string) => {
    const element = new Image();
    element.src = url;
    if (element.decode) {
      await element.decode();
    } else {
      await new Promise<void>((resolve, reject) => {
        element.onload = () => resolve();
        element.onerror = () => reject(new Error("gagal memuat gambar"));
      });
    }
    return element;
  }, []);

  /**
   * Foto baru langsung membuka pemilihan area, bukan langsung dianalisis.
   * Alasannya: potongan persegi di tengah bisa memotong ujung ekor, dan itu
   * justru pembeda utama antar varietas. Lebih baik pengguna menentukan area
   * sebelum melihat hasil daripada mengoreksi setelah hasilnya salah.
   */
  const onFile = useCallback(
    async (picked: File) => {
      swapSource(picked);
      setResult(null);
      setError(null);
      setCompareResult(null);
      setCompareError(null);

      const url = previewUrl.current;
      if (!url) return;
      try {
        const image = await loadImage(url);
        setCropTarget({ file: picked, image, mode: "initial" });
      } catch {
        // Gagal decode di klien bukan alasan menghentikan alur: lanjut
        // menganalisis foto apa adanya, server tetap bisa membacanya.
        void run(picked, modelKey, useGradcam);
      }
    },
    [loadImage, modelKey, run, swapSource, useGradcam],
  );

  // Ganti model dengan foto yang sama = perbandingan arsitektur langsung.
  const onModelChange = useCallback(
    (key: string) => {
      setModelKey(key);
      if (source) void run(source.file, key, useGradcam);
    },
    [run, source, useGradcam],
  );

  const onGradcamToggle = useCallback(
    (next: boolean) => {
      setUseGradcam(next);
      if (source) void run(source.file, modelKey, next);
    },
    [modelKey, run, source],
  );

  const reset = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    compareInFlight.current?.abort();
    compareInFlight.current = null;
    swapSource(null);
    setResult(null);
    setError(null);
    setBusy(false);
    setCompareResult(null);
    setCompareError(null);
    comparedFile.current = null;
  }, [swapSource]);

  // ---------- pemilihan area analisis ----------
  // Gambar dimuat di sini (dalam event handler), bukan di dalam dialog lewat
  // effect, supaya tidak ada setState di dalam effect.
  const openCropper = useCallback(async () => {
    if (!source) return;
    try {
      const image = await loadImage(source.url);
      setCropTarget({ file: source.file, image, mode: "adjust" });
    } catch {
      setError("Gambar tidak bisa dibuka untuk penyesuaian area.");
    }
  }, [loadImage, source]);

  const onCropConfirm = useCallback(
    (cropped: File) => {
      setCropTarget(null);
      swapSource(cropped);
      setResult(null);
      void run(cropped, modelKey, useGradcam);
    },
    [modelKey, run, swapSource, useGradcam],
  );

  /**
   * Tombol sekunder dialog. Saat dibuka otomatis setelah unggah, menutupnya
   * berarti "analisis apa adanya", bukan membuang fotonya. Saat dibuka dari
   * hasil yang sudah ada, menutupnya cukup membatalkan.
   */
  const onCropDismiss = useCallback(() => {
    const target = cropTarget;
    setCropTarget(null);
    if (target?.mode === "initial") {
      void run(target.file, modelKey, useGradcam);
    }
  }, [cropTarget, modelKey, run, useGradcam]);

  const serverDown = Boolean(bootError);
  const noModels = !serverDown && models.every((m) => !m.available);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-14 sm:px-8">
      {/* ---------- status server ---------- */}
      {serverDown && (
        <div className="mb-6 rounded-xl border border-clay/30 bg-clay/[0.06] px-5 py-4">
          <p className="text-[13px] font-semibold text-ink">
            Server tidak terjangkau
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-2">
            {bootError} Alamat yang dicoba:{" "}
            <code className="num">{API_BASE}</code>
          </p>
          <button
            type="button"
            onClick={() => void retryBoot()}
            disabled={reloading}
            className="btn btn-line mt-4 hover:border-ink disabled:opacity-50"
          >
            {reloading ? "Menghubungi server..." : "Coba lagi"}
          </button>
        </div>
      )}

      {noModels && (
        <div className="mb-6 rounded-xl border border-line bg-paper-2/70 px-5 py-4 text-[11.5px] leading-relaxed text-ink-2">
          Server berjalan, tapi belum ada checkpoint model yang bisa dipakai.
          Letakkan file <code className="num">.pth</code> di folder{" "}
          <code className="num">backend/models/</code>.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* ---------- kolom kiri: input ---------- */}
        <div className="space-y-5 lg:sticky lg:top-6">
          <section aria-labelledby="unggah" className="card p-6">
            <h2 id="unggah" className="sr-only">
              Unggah foto
            </h2>
            <UploadZone
              onFile={(picked) => void onFile(picked)}
              busy={busy || serverDown}
              currentName={source?.file.name ?? null}
              currentSize={source?.file.size ?? null}
            />

            {source && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
                <button
                  type="button"
                  onClick={() => void run(source.file, modelKey, useGradcam)}
                  disabled={busy || serverDown}
                  className="btn btn-line hover:border-ink disabled:opacity-40"
                >
                  Analisis ulang
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="btn text-ink-3 hover:text-ink"
                >
                  Hapus foto
                </button>
              </div>
            )}
          </section>

          <section aria-labelledby="pengaturan" className="card p-6">
            <h2 id="pengaturan" className="sr-only">
              Pengaturan model
            </h2>

            <ModelPicker
              models={models}
              value={modelKey}
              onChange={onModelChange}
              disabled={busy || serverDown || reloading}
            />

            <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-line pt-5">
              <input
                type="checkbox"
                checked={useGradcam}
                disabled={busy || serverDown}
                onChange={(event) => onGradcamToggle(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--color-ink)]"
              />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-medium text-ink">
                  Tampilkan heatmap Grad-CAM
                </span>
                <span className="mt-1 block text-[11px] leading-relaxed text-ink-3">
                  Menambah sekitar 3-4x waktu proses karena butuh backward
                  pass. Matikan kalau hanya perlu labelnya.
                </span>
              </span>
            </label>
          </section>

          {history.length > 0 && (
            <section aria-labelledby="riwayat" className="card p-6">
              <h2 id="riwayat" className="text-[13px] font-semibold text-ink">
                Riwayat sesi ini
              </h2>
              <ul className="mt-4 grid grid-cols-3 gap-2">
                {history.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setResult(item.result);
                        // perbandingan terikat ke foto tertentu, jangan
                        // dibawa ke hasil lain
                        setCompareResult(null);
                        setCompareError(null);
                      }}
                      className={classNames(
                        "group w-full overflow-hidden rounded-lg border text-left transition",
                        result === item.result
                          ? "border-ink"
                          : "border-line hover:border-ink-3",
                      )}
                    >
                      <img
                        src={item.thumb}
                        alt={`Hasil sebelumnya: ${item.result.prediction.display}`}
                        className="aspect-square w-full object-cover"
                      />
                      <span className="block px-2 py-1.5">
                        <span className="block truncate text-[10.5px] font-medium text-ink">
                          {item.result.prediction.display}
                        </span>
                        <span className="num block text-[10px] text-ink-3">
                          {percent(item.result.prediction.confidence, 0)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-3">
                Riwayat hanya tersimpan di browser selama tab ini terbuka.
                Tidak ada foto yang disimpan di server.
              </p>
            </section>
          )}
        </div>

        {/* ---------- kolom kanan: hasil ---------- */}
        <div ref={resultAnchor} className="min-w-0 space-y-5">
          {error && (
            <div className="rounded-xl border border-clay/30 bg-clay/[0.06] px-5 py-4">
              <p className="text-[13px] font-semibold text-ink">
                Gagal menganalisis
              </p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-2">
                {error}
              </p>
              {source && (
                <button
                  type="button"
                  onClick={() => void run(source.file, modelKey, useGradcam)}
                  className="btn btn-line mt-4 hover:border-ink"
                >
                  Coba lagi
                </button>
              )}
            </div>
          )}

          {busy && (
            <div className="card animate-[var(--animate-fade)] p-6">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="h-3.5 w-3.5 animate-spin rounded-full border border-line-2 border-t-ink"
                />
                <p className="text-[12.5px] text-ink-2">
                  Menganalisis morfologi sirip dan ekor
                  {useGradcam ? " serta menghitung heatmap" : ""}...
                </p>
              </div>
              {source && (
                <img
                  src={source.url}
                  alt="Pratinjau foto yang sedang dianalisis"
                  className="mt-5 w-full rounded-xl border border-line opacity-70"
                />
              )}
            </div>
          )}

          {!busy && result && (
            <ResultPanel
              result={result}
              compareResult={compareResult}
              comparing={comparing}
              compareError={compareError}
              onCompare={() => {
                if (source) void runCompare(source.file);
              }}
              onAdjustCrop={() => void openCropper()}
            />
          )}

          {!busy && !result && !error && (
            <div className="card flex min-h-[20rem] flex-col justify-center p-8 sm:p-10">
              <p className="display text-[clamp(1.5rem,3.4vw,2.1rem)] text-ink-3">
                Belum ada foto
              </p>
              <p className="mt-4 max-w-md text-[12.5px] leading-relaxed text-ink-2">
                Unggah foto ikan cupang untuk melihat prediksi varietas,
                distribusi probabilitas keempat kelas, dan area yang menjadi
                dasar keputusan model.
              </p>
            </div>
          )}

          <ClassReference classes={classes} onRetry={() => void retryBoot()} />

          {health && (
            <p className="num text-[10.5px] text-ink-3">
              Server {STATUS_LABEL[health.status] ?? health.status} · inferensi di{" "}
              {health.device.toUpperCase()} · PyTorch {health.torch_version} ·{" "}
              {health.models_available.length} model tersedia
            </p>
          )}
        </div>
      </div>

      {cropTarget && (
        <CropDialog
          image={cropTarget.image}
          fileName={cropTarget.file.name}
          mode={cropTarget.mode}
          onDismiss={onCropDismiss}
          onConfirm={onCropConfirm}
        />
      )}
    </div>
  );
}
