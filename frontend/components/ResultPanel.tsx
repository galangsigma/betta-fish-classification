"use client";

import type { CompareResponse, PredictResponse } from "@/lib/api";
import { CLASS_COLOR, classNames, ms, percent } from "@/lib/ui";
import HeatmapViewer from "./HeatmapViewer";
import ModelComparison from "./ModelComparison";
import ResultExport from "./ResultExport";

interface Props {
  result: PredictResponse;
  compareResult: CompareResponse | null;
  comparing: boolean;
  compareError: string | null;
  onCompare: () => void;
  onAdjustCrop: () => void;
}

export default function ResultPanel({
  result,
  compareResult,
  comparing,
  compareError,
  onCompare,
  onAdjustCrop,
}: Props) {
  const { prediction, probabilities, flags, timing, model, warnings } = result;
  const color = CLASS_COLOR[prediction.class_name];

  const meta = [
    ["Model", model.label],
    ["Inferensi", ms(timing.inference_ms)],
    ["Grad-CAM", ms(timing.gradcam_ms)],
    ["Total respons", ms(timing.total_ms)],
  ];

  return (
    <div className="animate-[var(--animate-rise)] space-y-5">
      {/* ---- kartu hasil utama ---- */}
      <section className="card p-6 sm:p-7">
        <p className="eyebrow">Hasil klasifikasi</p>

        {/* Grid dua kolom, bukan flex-wrap: nama varietas dan angka keyakinan
            tetap sejajar, dan label angka tetap menempel di bawah angkanya
            alih-alih melompat ke kiri saat deskripsinya panjang. */}
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6">
          <h2 className="display flex min-w-0 items-baseline gap-3 text-[clamp(2.1rem,5.5vw,3.25rem)] text-ink">
            <span
              aria-hidden
              className={classNames(
                "h-2.5 w-2.5 shrink-0 translate-y-[-0.35em] rounded-full",
                color.dot,
              )}
            />
            <span className="truncate">{prediction.display}</span>
          </h2>
          <p className="num text-[clamp(1.75rem,4.5vw,2.5rem)] leading-none font-medium text-ink">
            {percent(prediction.confidence)}
          </p>

          <p className="mt-3 max-w-prose text-[13px] leading-relaxed text-ink-2">
            {prediction.description}
          </p>
          <p className="mt-2 self-start justify-self-end text-[11px] whitespace-nowrap text-ink-3">
            tingkat keyakinan
          </p>
        </div>

        {/* baris metadata, disusun seperti label ukuran pada papan tipografi */}
        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-4">
          {meta.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10.5px] tracking-wide text-ink-3">{label}</dt>
              <dd className="num mt-1 text-[13px] text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        {/* ---- tindakan lanjutan ---- */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <button
            type="button"
            onClick={onAdjustCrop}
            className={classNames(
              "btn active:scale-[0.99]",
              flags.edge_trimmed
                ? "border border-accent bg-accent-soft text-accent-2 hover:bg-accent/15"
                : "btn-line hover:border-ink",
            )}
          >
            Sesuaikan area
          </button>
          <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-ink-3">
            Kartu ini menampilkan arsitektur yang dipilih. Perbandingan keempat
            arsitektur ada di bawah.
          </p>
        </div>
      </section>

      {/* ---- peringatan ---- */}
      {warnings.length > 0 && (
        <ul className="space-y-2">
          {warnings.map((warning, index) => (
            <li
              key={index}
              className={classNames(
                "flex gap-3 rounded-xl border px-4 py-3 text-[11.5px] leading-relaxed",
                flags.low_confidence && index === 0
                  ? "border-clay/25 bg-clay/[0.06] text-ink"
                  : "border-line bg-paper-2/60 text-ink-2",
              )}
            >
              <span
                aria-hidden
                className={classNames(
                  "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                  flags.low_confidence && index === 0 ? "bg-clay" : "bg-ink-3",
                )}
              />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      )}

      {/* ---- perbandingan lintas arsitektur ----
          Diletakkan sebelum panel model tunggal karena perbandingan antar
          arsitektur adalah luaran utama penelitian ini, bukan pelengkap. */}
      {compareError && (
        <div className="rounded-xl border border-clay/25 bg-clay/[0.06] px-4 py-3 text-[11.5px] leading-relaxed text-ink">
          <p>Gagal menjalankan perbandingan: {compareError}</p>
          <button
            type="button"
            onClick={onCompare}
            className="btn btn-line mt-3 hover:border-ink"
          >
            Coba lagi
          </button>
        </div>
      )}
      {comparing && !compareResult && (
        <section className="card p-6 sm:p-7">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="h-3.5 w-3.5 animate-spin rounded-full border border-line-2 border-t-ink"
            />
            <p className="text-[12.5px] text-ink-2">
              Menjalankan keempat arsitektur pada foto yang sama...
            </p>
          </div>
        </section>
      )}
      {compareResult && <ModelComparison result={compareResult} />}

      {/* ---- distribusi probabilitas ---- */}
      <section aria-labelledby="distribusi" className="card p-6 sm:p-7">
        <h3 id="distribusi" className="text-[13px] font-semibold text-ink">
          Distribusi probabilitas · {model.label}
        </h3>
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-3">
          Model hanya mengenal empat varietas ini, jadi keempat angka selalu
          berjumlah 100%.
        </p>

        <ul className="mt-6 space-y-4">
          {probabilities.map((item) => {
            const itemColor = CLASS_COLOR[item.class_name];
            const isTop = item.class_name === prediction.class_name;
            return (
              <li key={item.class_name}>
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    className={classNames(
                      "text-[12px]",
                      isTop ? "font-semibold text-ink" : "text-ink-2",
                    )}
                  >
                    {item.display}
                  </span>
                  <span
                    className={classNames(
                      "num text-[12px]",
                      isTop ? "text-ink" : "text-ink-3",
                    )}
                  >
                    {percent(item.probability, 2)}
                  </span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-2">
                  <div
                    className={classNames(
                      "h-full rounded-full transition-[width] duration-700 ease-out",
                      itemColor.bar,
                      !isTop && "opacity-35",
                    )}
                    style={{ width: `${Math.max(item.probability * 100, 0.6)}%` }}
                    role="meter"
                    aria-valuenow={Number((item.probability * 100).toFixed(2))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Probabilitas ${item.display}`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ---- penjelasan visual ---- */}
      <section className="card p-6 sm:p-7">
        <h3 className="text-[13px] font-semibold text-ink">
          Penjelasan visual (Grad-CAM)
        </h3>
        <div className="mt-5">
          {/* key: paksa remount saat gambar/heatmap berganti supaya mode
              tampilan dan posisi pembatas kembali ke awal */}
          <HeatmapViewer
            key={`${result.images.gradcam ?? "none"}-${result.images.analyzed.length}`}
            analyzed={result.images.analyzed}
            gradcam={result.images.gradcam}
            original={result.images.original}
            label={prediction.display}
            targetLayer={model.target_layer}
            crop={result.crop}
          />
        </div>
      </section>

      {/* ---- ekspor angka untuk error analysis ---- */}
      <ResultExport result={result} compareResult={compareResult} />
    </div>
  );
}
