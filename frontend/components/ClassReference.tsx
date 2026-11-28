import type { ClassInfo } from "@/lib/api";
import { CLASS_COLOR, classNames } from "@/lib/ui";

interface Props {
  classes: ClassInfo[];
  /** Dipakai saat daftar gagal dimuat, supaya bagian ini tidak hilang diam-diam. */
  onRetry?: () => void;
}

/**
 * Referensi keempat varietas. Fungsinya bukan dekorasi: pengguna perlu tahu
 * batas kemampuan sistem, karena foto di luar empat kelas ini tetap akan
 * dipetakan ke salah satunya.
 */
export default function ClassReference({ classes, onRetry }: Props) {
  if (classes.length === 0) {
    // Jangan return null: bagian ini satu-satunya yang menjelaskan batas
    // kemampuan sistem, jadi kalau gagal dimuat pengguna harus diberi tahu
    // berikut satu tindakan (antislop R-27).
    return (
      <section aria-labelledby="varietas" className="card p-6 sm:p-7">
        <h2 id="varietas" className="text-[13px] font-semibold text-ink">
          Empat varietas yang dikenali
        </h2>
        <p className="mt-3 text-[11.5px] leading-relaxed text-ink-2">
          Daftar varietas tidak bisa dimuat dari server, jadi deskripsinya belum
          bisa ditampilkan.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="btn btn-line mt-4 hover:border-ink"
          >
            Muat ulang dari server
          </button>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="varietas" className="card p-6 sm:p-7">
      <h2 id="varietas" className="text-[13px] font-semibold text-ink">
        Empat varietas yang dikenali
      </h2>

      <dl className="mt-5 grid gap-x-8 sm:grid-cols-2">
        {classes.map((item) => {
          const color = CLASS_COLOR[item.class_name];
          return (
            <div key={item.class_name} className="border-t border-line py-4">
              <dt className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={classNames("h-1.5 w-1.5 rounded-full", color.dot)}
                />
                <span className="text-[12.5px] font-semibold text-ink">
                  {item.display}
                </span>
              </dt>
              <dd className="mt-2 text-[11.5px] leading-relaxed text-ink-2">
                {item.description}
              </dd>
            </div>
          );
        })}
      </dl>

      <p className="mt-2 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-3">
        Sistem ini closed-set: foto di luar empat varietas tersebut tetap akan
        dipetakan ke salah satunya. Perhatikan tingkat keyakinan dan heatmap
        sebelum mempercayai hasil.
      </p>
    </section>
  );
}
