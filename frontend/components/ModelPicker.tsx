"use client";

import type { ModelCatalogItem } from "@/lib/api";
import { classNames, idNumber } from "@/lib/ui";

interface Props {
  models: ModelCatalogItem[];
  value: string;
  onChange: (key: string) => void;
  disabled?: boolean;
}

/**
 * Pemilih arsitektur, disusun sebagai daftar bergaris alih-alih kartu.
 * Macro-F1 dan latensi CPU ditampilkan berdampingan supaya trade-off
 * akurasi vs kecepatan terlihat langsung, bukan tersembunyi di balik nama
 * model.
 */
export default function ModelPicker({ models, value, onChange, disabled }: Props) {
  if (models.length === 0) return null;

  const fastest = Math.min(...models.map((m) => m.cpu_ms));
  const best = Math.max(...models.map((m) => m.macro_f1));

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="eyebrow mb-4">Arsitektur</legend>

      <ul className="-mt-px">
        {models.map((model) => {
          const selected = model.key === value;
          const unavailable = !model.available;
          return (
            <li key={model.key} className="border-t border-line">
              <button
                type="button"
                onClick={() => onChange(model.key)}
                disabled={unavailable || disabled}
                aria-pressed={selected}
                className={classNames(
                  "group flex w-full items-center gap-3 py-3 text-left transition",
                  "disabled:cursor-not-allowed disabled:opacity-40",
                  selected ? "text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                {/* penanda pilihan: cincin tipis, terisi saat aktif */}
                <span
                  aria-hidden
                  className={classNames(
                    "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border transition",
                    selected ? "border-ink" : "border-line-2",
                  )}
                >
                  {selected && (
                    <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span
                    className={classNames(
                      "block text-[13px] leading-tight",
                      selected ? "font-semibold" : "font-medium",
                    )}
                  >
                    {model.label}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-ink-3">
                    <span className="num">{idNumber(model.macro_f1.toFixed(1))}% F1</span>
                    <span className="num">{model.cpu_ms.toFixed(0)} ms</span>
                    <span className="num">{model.size_mb.toFixed(0)} MB</span>
                    {model.macro_f1 === best && (
                      /* accent-2, bukan accent: aksen merek hanya 3.68:1 di
                         kartu putih dan label ini teks kecil (antislop R-25). */
                      <span className="tracking-[0.12em] text-accent-2 uppercase">
                        akurat
                      </span>
                    )}
                    {model.cpu_ms === fastest && (
                      <span className="tracking-[0.12em] text-ink-2 uppercase">
                        cepat
                      </span>
                    )}
                    {unavailable && (
                      <span className="text-clay">checkpoint tidak ada</span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-3">
        Angka macro-F1 dan latensi berasal dari evaluasi 3 seed x 5-fold
        cross-validation pada 1.278 foto marketplace. Latensi diukur pada satu
        thread CPU, batch 1.
      </p>
    </fieldset>
  );
}
