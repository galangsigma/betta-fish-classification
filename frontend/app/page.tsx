import Image from "next/image";
import Classifier from "@/components/Classifier";
import { getBootstrap } from "@/lib/bootstrap";

// Status server dan katalog model harus segar setiap kunjungan, jadi halaman
// dirender per-request alih-alih di-prerender saat build.
export const dynamic = "force-dynamic";

/** Angka kunci penelitian, ditulis seperti baris label pada papan tipografi. */
const FACTS = [
  ["1.278", "foto marketplace"],
  ["4", "varietas"],
  ["5-fold", "cross-validation"],
  ["97,06%", "macro-F1 tertinggi"],
  ["Grad-CAM", "penjelasan visual"],
];

export default async function Home() {
  const bootstrap = await getBootstrap();

  return (
    <>
      <header className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        {/* ---- baris identitas ---- */}
        <div className="flex items-start justify-between gap-6 pt-8 pb-14 sm:pt-10">
          <div className="flex items-center gap-3">
            <Image
              src="/logo-mark-192.png"
              alt="Logo SiCupang"
              width={192}
              height={192}
              priority
              sizes="44px"
              className="h-11 w-11 shrink-0 rounded-full ring-1 ring-line"
            />
            <div className="min-w-0 leading-tight">
              {/* Nama merek, bukan heading halaman: yang jadi h1 adalah judul
                  di bawah, sesuai hierarki visual. Sebelumnya terbalik. */}
              <p className="text-[15px] font-semibold tracking-tight text-ink">
                SiCupang
              </p>
              <p className="text-[11px] tracking-wide text-ink-3">
                Sistem Identifikasi Cupang
              </p>
            </div>
          </div>

          {/* Blok keterangan kecil di kanan atas, sejajar dengan identitas. */}
          <p className="hidden max-w-[19rem] text-[11px] leading-relaxed text-ink-2 sm:block">
            Empat arsitektur CNN dibandingkan pada foto cupang dari kondisi
            nyata. Setiap hasil disertai tingkat keyakinan dan peta area yang
            menjadi dasar keputusan model.
          </p>
        </div>

        {/* ---- judul: h1, satu-satunya heading tingkat pertama ---- */}
        <h1 className="display max-w-[54rem] text-[clamp(2.4rem,7vw,4.5rem)]">
          <span className="text-accent">Identifikasi varietas</span>
          <br />
          ikan cupang dari satu foto
        </h1>

        {/* ---- baris angka, meniru label ukuran pada papan tipografi ---- */}
        <dl className="hairline-t mt-12 grid grid-cols-2 gap-x-6 gap-y-5 py-5 sm:grid-cols-5">
          {FACTS.map(([value, label]) => (
            <div key={label}>
              <dt className="num text-[15px] text-ink">{value}</dt>
              <dd className="mt-1 text-[11px] leading-snug text-ink-3">
                {label}
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <main className="flex-1 pt-6">
        <Classifier bootstrap={bootstrap} />
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="hairline-t flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 py-8">
          <p className="max-w-[34rem] text-[11px] leading-relaxed text-ink-3">
            Hasil klasifikasi bersifat indikasi otomatis berbasis morfologi
            sirip dan ekor, bukan sertifikasi varietas. Foto yang diunggah
            diproses di memori server dan tidak disimpan.
          </p>
          <p className="num text-[11px] text-ink-3">SiCupang v1.0</p>
        </div>
      </footer>
    </>
  );
}
