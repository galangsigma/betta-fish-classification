"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classNames, fileSize, validateFile } from "@/lib/ui";

interface Props {
  onFile: (file: File) => void;
  busy: boolean;
  currentName?: string | null;
  currentSize?: number | null;
}

/**
 * Area unggah dengan tiga jalur masuk:
 *  - pilih file / drag & drop (desktop)
 *  - kamera langsung lewat atribut capture (mobile)
 *  - tempel dari clipboard (Ctrl/Cmd+V)
 *
 * Jalur clipboard itu yang paling cocok dengan alur nyata pengguna: mereka
 * screenshot listing di Facebook, lalu tempel langsung tanpa simpan file.
 */
export default function UploadZone({ onFile, busy, currentName, currentSize }: Props) {
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pasted, setPasted] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  const accept = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      const problem = validateFile(file);
      if (problem) {
        setLocalError(problem);
        return;
      }
      setLocalError(null);
      onFile(file);
    },
    [onFile],
  );

  // Tempel gambar dari clipboard di mana pun fokus berada.
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      if (busy) return;
      const item = Array.from(event.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/"),
      );
      if (!item) return;
      const file = item.getAsFile();
      if (!file) return;
      event.preventDefault();
      accept(file);
      setPasted(true);
      window.setTimeout(() => setPasted(false), 1800);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [accept, busy]);

  return (
    <div className="min-w-0">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (busy) return;
          accept(event.dataTransfer.files?.[0]);
        }}
        className={classNames(
          "rounded-2xl border border-dashed px-6 py-9 text-center transition",
          dragging
            ? "border-accent bg-accent-soft"
            : "border-line-2 bg-paper/40 hover:border-ink-3",
          busy && "pointer-events-none opacity-55",
        )}
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="mx-auto h-7 w-7 text-ink-3"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 16.5V6m0 0L8.25 9.75M12 6l3.75 3.75M4.5 15v2.25A2.25 2.25 0 0 0 6.75 19.5h10.5a2.25 2.25 0 0 0 2.25-2.25V15"
          />
        </svg>

        <p className="mt-4 text-[13px] leading-relaxed font-medium text-ink">
          Tarik foto ke sini, tempel dengan Ctrl+V,
          <br className="hidden sm:block" /> atau pilih file
        </p>
        <p className="mt-1.5 text-[11px] text-ink-3">
          JPG, PNG, atau WebP. Maksimal 10 MB.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="btn btn-solid hover:bg-black active:scale-[0.99]"
          >
            Pilih foto
          </button>
          <button
            type="button"
            onClick={() => cameraInput.current?.click()}
            className="btn btn-line hover:border-ink active:scale-[0.99]"
          >
            Ambil dari kamera
          </button>
        </div>

        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(event) => {
            accept(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {/* capture=environment: buka kamera belakang di perangkat mobile */}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(event) => {
            accept(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      <div aria-live="polite" className="mt-3 min-h-5 text-[11px]">
        {localError ? (
          <span className="text-clay">{localError}</span>
        ) : pasted ? (
          <span className="text-accent-2">Gambar dari clipboard diterima.</span>
        ) : currentName ? (
          <span className="num text-ink-3">
            {currentName}
            {currentSize ? ` · ${fileSize(currentSize)}` : ""}
          </span>
        ) : null}
      </div>

      <p className="text-[11px] leading-relaxed text-ink-3">
        Setelah foto dipilih, kamu menentukan dulu area yang dianalisis. Hasil
        paling akurat kalau ikan terlihat dari samping dengan ekor terbuka dan
        sirip tidak terpotong bingkai.
      </p>
    </div>
  );
}
