"use client";

import { useState } from "react";
import type { CompareResponse, PredictResponse } from "@/lib/api";
import { CLASSES_ORDER } from "@/lib/ui";

interface Props {
  result: PredictResponse;
  compareResult: CompareResponse | null;
}

/**
 * Ekspor angka hasil sebagai tabel siap tempel.
 *
 * Menggantikan panel caption dagang. Alasannya: produk akhir penelitian ini
 * adalah perbandingan arsitektur, dan yang dibutuhkan saat menyusun Error
 * Analysis adalah angka mentahnya per model, bukan teks jualan. Pemisah TAB
 * dipilih karena langsung terbaca sebagai kolom di Excel maupun Google Sheets
 * tanpa dialog impor.
 *
 * Angka ekspor sengaja tetap memakai titik sebagai pemisah desimal (bukan koma
 * seperti tampilan di layar): tabel ini ditempel ke Excel/Sheets dan harus
 * terbaca sebagai angka, dan di locale Indonesia koma akan memecah kolom.
 * Ini pengecualian yang disengaja, bukan kelalaian konsistensi (R-31).
 */
function buildTable(
  result: PredictResponse,
  compareResult: CompareResponse | null,
): string {
  const header = [
    "arsitektur",
    "prediksi",
    "keyakinan",
    ...CLASSES_ORDER,
    "inferensi_ms",
  ].join("\t");

  const rows: string[] = [];

  const probsByClass = (items: { class_name: string; probability: number }[]) => {
    const map = new Map(items.map((i) => [i.class_name, i.probability]));
    return CLASSES_ORDER.map((name) => (map.get(name) ?? 0).toFixed(6));
  };

  if (compareResult) {
    for (const item of compareResult.models) {
      rows.push(
        [
          item.label,
          item.prediction.display,
          item.prediction.confidence.toFixed(6),
          ...probsByClass(item.probabilities),
          item.inference_ms.toFixed(1),
        ].join("\t"),
      );
    }
    rows.push(
      [
        "Konsensus (rata-rata softmax)",
        compareResult.consensus.display,
        compareResult.consensus.confidence.toFixed(6),
        ...probsByClass(compareResult.consensus.mean_probabilities),
        "",
      ].join("\t"),
    );
  } else {
    rows.push(
      [
        result.model.label,
        result.prediction.display,
        result.prediction.confidence.toFixed(6),
        ...probsByClass(result.probabilities),
        result.timing.inference_ms.toFixed(1),
      ].join("\t"),
    );
  }

  const meta = [
    `# area dianalisis\t${(result.crop.coverage * 100).toFixed(1)}% luas foto`,
    `# ukuran foto asli\t${result.crop.original_size.join(" x ")}`,
    `# kotak analisis\t${result.crop.box.join(", ")}`,
    `# resolusi input model\t${result.model.img_size}`,
  ].join("\n");

  return `${meta}\n\n${header}\n${rows.join("\n")}`;
}

export default function ResultExport({ result, compareResult }: Props) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const table = buildTable(result, compareResult);

  /** Jalur cadangan: Clipboard API butuh konteks aman dan dokumen ber-fokus. */
  function copyViaTextarea(text: string): boolean {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  async function copy() {
    setFailed(false);
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(table);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) ok = copyViaTextarea(table);

    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      setFailed(true);
    }
  }

  return (
    <section className="card p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-ink">Data hasil</h3>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-3">
            Angka mentah per arsitektur, dipisah TAB. Tempel langsung ke Excel
            atau Google Sheets untuk menyusun tabel error analysis.
          </p>
        </div>
        <button
          type="button"
          onClick={copy}
          className="btn btn-line shrink-0 hover:border-ink active:scale-[0.99]"
        >
          {copied ? "Tersalin" : "Salin tabel"}
        </button>
      </div>

      <pre className="num mt-5 max-h-56 overflow-auto rounded-xl border border-line bg-paper/60 p-4 text-[10.5px] leading-relaxed text-ink-2">
        {table}
      </pre>

      <p aria-live="polite" className="mt-2 min-h-4 text-[11px]">
        {failed && (
          <span className="text-clay">
            Browser menolak akses clipboard. Pilih teksnya lalu salin manual.
          </span>
        )}
      </p>
    </section>
  );
}
