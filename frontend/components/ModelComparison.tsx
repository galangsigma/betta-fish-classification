"use client";

import type { CompareResponse } from "@/lib/api";
import { CLASS_COLOR, classNames, ms, percent } from "@/lib/ui";

interface Props {
  result: CompareResponse;
}

/**
 * Panel perbandingan lintas arsitektur.
 *
 * Paper menunjukkan tiga model teratas setara secara statistik (McNemar,
 * p_holm >= 0.774). Konsekuensi praktisnya: pada spesimen di batas antar
 * varietas mereka bisa memberi jawaban berbeda. Panel ini menampilkan
 * ketidaksepakatan itu sebagai informasi, bukan menyembunyikannya di balik
 * satu angka keyakinan yang terlihat tinggi.
 */
export default function ModelComparison({ result }: Props) {
  const { models, consensus, warnings } = result;
  const consensusColor = CLASS_COLOR[consensus.class_name];

  const voteEntries = Object.entries(consensus.votes).sort(
    (a, b) => b[1] - a[1],
  );

  const tone = consensus.unanimous
    ? { text: "text-accent-2", label: "Sepakat penuh" }
    : consensus.split
      ? { text: "text-clay", label: "Model terbagi" }
      : { text: "text-ink-2", label: "Sebagian besar sepakat" };

  return (
    <section aria-labelledby="perbandingan-model" className="card p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3
            id="perbandingan-model"
            className="text-[13px] font-semibold text-ink"
          >
            Perbandingan {consensus.n_models} arsitektur
          </h3>
          <p className="mt-1.5 max-w-prose text-[11px] leading-relaxed text-ink-3">
            Foto yang sama dijalankan pada semua model. Konsensus dihitung dari
            rata-rata softmax, bukan hitung suara, supaya model yang ragu tidak
            dihitung sama dengan model yang yakin.
          </p>
        </div>
        <span
          className={classNames(
            "shrink-0 text-[10.5px] font-semibold tracking-[0.12em] uppercase",
            tone.text,
          )}
        >
          {tone.label}
        </span>
      </div>

      {/* ---- hasil per model ---- */}
      <ul className="mt-6">
        {models.map((item) => {
          const color = CLASS_COLOR[item.prediction.class_name];
          const agrees = item.prediction.class_name === consensus.class_name;
          return (
            <li
              key={item.key}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-3"
            >
              <span
                aria-hidden
                className={classNames("h-1.5 w-1.5 shrink-0 rounded-full", color.dot)}
              />
              <span className="min-w-0 flex-1 text-[12px] text-ink-2">
                {item.label}
              </span>
              <span
                className={classNames(
                  "text-[12px]",
                  agrees ? "font-semibold text-ink" : "text-ink-2",
                )}
              >
                {item.prediction.display}
              </span>
              <span className="num w-14 text-right text-[12px] text-ink-2">
                {percent(item.prediction.confidence)}
              </span>
              <span className="num w-16 text-right text-[11px] text-ink-3">
                {ms(item.inference_ms)}
              </span>
            </li>
          );
        })}
      </ul>

      {/* ---- konsensus ---- */}
      <div className="mt-6 border-t border-line pt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="eyebrow">Konsensus</p>
            <p
              className={classNames(
                "display mt-2 text-[clamp(1.6rem,4vw,2.25rem)]",
                consensusColor.text,
              )}
            >
              {consensus.display}
            </p>
            <p className="num mt-2 text-[11px] text-ink-3">
              {voteEntries.map(([name, count]) => `${count} ${name}`).join("  ·  ")}{" "}
              dari {consensus.n_models} model
            </p>
          </div>
          <p className="num text-[clamp(1.5rem,4vw,2rem)] leading-none font-medium text-ink">
            {percent(consensus.confidence)}
          </p>
        </div>

        <ul className="mt-5 space-y-3">
          {consensus.mean_probabilities.map((item) => {
            const color = CLASS_COLOR[item.class_name];
            const isTop = item.class_name === consensus.class_name;
            return (
              <li key={item.class_name}>
                <div className="flex items-baseline justify-between gap-3 text-[11.5px]">
                  <span className={isTop ? "text-ink" : "text-ink-3"}>
                    {item.display}
                  </span>
                  <span
                    className={classNames("num", isTop ? "text-ink" : "text-ink-3")}
                  >
                    {percent(item.probability, 2)}
                  </span>
                </div>
                <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-paper-2">
                  <div
                    className={classNames(
                      "h-full rounded-full",
                      color.bar,
                      !isTop && "opacity-35",
                    )}
                    style={{ width: `${Math.max(item.probability * 100, 0.6)}%` }}
                    role="meter"
                    aria-valuenow={Number((item.probability * 100).toFixed(2))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Rata-rata probabilitas ${item.display}`}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {warnings.length > 0 && (
        <ul className="mt-6 space-y-2">
          {warnings.map((warning, index) => (
            <li
              key={index}
              className="rounded-xl border border-line bg-paper/70 px-4 py-3 text-[11.5px] leading-relaxed text-ink-2"
            >
              {warning}
            </li>
          ))}
        </ul>
      )}

      <p className="num mt-5 text-[11px] text-ink-3">
        Total {ms(result.timing.total_ms)} untuk seluruh arsitektur.
      </p>
    </section>
  );
}
