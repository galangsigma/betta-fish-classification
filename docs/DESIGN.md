# DESIGN.md: SiCupang

Dokumen ini adalah arah desain untuk aplikasi SiCupang.

**Catatan keaslian.** Isinya bukan karangan baru. Semua butir di bawah disalin dari
arah yang sudah ada dan sudah Anda tulis sendiri di `frontend/app/globals.css` dan `README.md`, lalu disusun jadi satu dokumen supaya bisa dipakai sebagai rujukan.
Yang **ditandai tebal sebagai dugaan** adalah tiga dial dan nilainya: itu saya
simpulkan dari implementasi yang ada, bukan Anda yang menetapkannya. Perbaiki kalau
bacaannya meleset.

antislop memakai dokumen ini sebagai **sumber arah**, dan dirinya sendiri sebagai
**filter**. Filter itu tidak memilih warna, font, atau tata letak. Kalau hasilnya
terasa monoton, yang kurang adalah arah di sini, bukan filternya.

## 1. Identitas

SiCupang adalah **alat ukur penelitian** yang dipresentasikan sebagai **papan
tipografi editorial**, bukan halaman pemasaran produk.

- **Pengguna utama:** penghobi dan penjual ikan cupang di Indonesia, hampir selalu
  dari HP, dan biasanya tiba lewat tautan yang dibagikan di WhatsApp atau grup
  Facebook. Itu sebabnya `next.config.ts` sengaja mengizinkan origin LAN dan
  `layout.tsx` menyiapkan kartu Open Graph.
- **Pengguna kedua:** penguji dan pembimbing skripsi. Luaran penelitian ini adalah
  perbandingan empat arsitektur, jadi panel perbandingan ditempatkan sebelum panel
  model tunggal dan dijalankan otomatis, bukan lewat tombol.
- **Nada:** tenang, faktual, terbuka soal batas kemampuan. Tidak menjual.

Konsekuensi yang mengikat: aplikasi ini **tidak boleh** terdengar seperti iklan, dan
**tidak boleh** menyembunyikan ketidakpastian. Justru sebaliknya, ketidakpastiannya
ditampilkan (flag keyakinan rendah, ketidaksepakatan antar model, peringatan area
terpotong).

## 2. Palet

Satu prinsip: **netral hangat + tepat satu aksen**. Warna dipakai untuk membawa
informasi, bukan untuk menghias.

| Token | Nilai | Alasan (satu baris) |
|---|---|---|
| `paper` | `#f3f2ed` | Latar kertas hangat; memberi "permukaan" pada halaman yang kalau putih polos jadi steril. |
| `paper-2` | `#ebe9e2` | Satu tingkat lebih gelap untuk blok yang perlu turun, tanpa memakai bayangan. |
| `card` | `#ffffff` | Kartu harus terbaca sebagai bidang terangkat; satu-satunya tempat putih murni, supaya "terangkat" tidak perlu bayangan. |
| `ink` | `#14150f` | Hitam yang menghangat, bukan `#000`, supaya tidak menusuk di atas kertas. |
| `ink-2` | `#55564e` | Teks penjelas: tetap jelas (6.63:1) tapi tidak bersaing dengan judul. |
| `ink-3` | `#66675e` | Teks paling pudar yang masih lolos WCAG AA 4.5:1 di ketiga latar (kertas 5.11, kertas-2 4.71, kartu 5.73). |
| `line`, `line-2` | `#e2e1d9`, `#cdccc2` | Pemisah 1px menggantikan bayangan: memisahkan tanpa menumpuk lapisan. |
| `accent` | `#5a9430` | Hijau daun, satu-satunya warna merek. Hanya untuk satu momen di layar. |
| `accent-2` | `#48771f` | Versi lebih gelap untuk teks kecil di atas kertas atau kartu, tempat aksen merek tidak cukup kontras. **Jangan dipakai di atas `paper-2`**: rasionya hanya 4.39, di bawah ambang 4.5. |
| `accent-soft` | `#eef3e6` | Latar chip aktif dan pilihan, supaya aksen bisa muncul tanpa blok warna penuh. |
| `clay` `teal` `ochre` `plum` | `#a8552f` `#2f6b7a` `#8a6d20` `#6b5b86` | Satu warna per kelas. Redup dan berbasis warna tanah, supaya empat kelas bisa dibedakan tanpa membuat halaman ramai. Hijau aksen tidak dipakai di sini karena dicadangkan untuk merek. |

**R-29:** inti palet adalah netral (paper, ink, line) + satu aksen + empat warna kelas
yang fungsinya menandai kelas. empat warna itu bukan gaya, mereka membawa data.

**Aturan pewarnaan:** tidak ada gradien, tidak ada bayangan komponen, tidak ada glow.
Pemisahan antar bidang dikerjakan oleh garis 1px, jarak, dan kontras tipografi.

## 3. Tipografi

| Peran | Font | Alasan (satu baris) |
|---|---|---|
| Display + antarmuka | Outfit | Geometric sans berproporsi lebar dengan terminal bersih, paling dekat dengan tipografi papan referensi (Lufga) di antara font gratis. |
| Angka teknis | JetBrains Mono | Angka persentase, latensi, dan nama layer perlu kolom yang rata saat dibandingkan antar baris. |

- Hierarki dibawa oleh **ukuran dan berat**, bukan oleh warna.
- **R-06:** label kecil uppercase ber-tracking lebar (`.eyebrow`, 0.16em) dipakai
  dengan sengaja, untuk meniru label ukuran pada papan tipografi. Ini keputusan gaya
  yang punya alasan, bukan default: dia menandai "ini keterangan teknis" dan
  konsisten di seluruh aplikasi. Tidak boleh dipakai untuk heading isi.
- Angka ditampilkan dengan **koma** sebagai pemisah desimal, konsisten dengan
  "1.278" dan "97,06%". Pengecualian: tabel ekspor di panel "Data hasil" tetap
  memakai titik, karena tabel itu ditempel ke Excel/Sheets dan di locale Indonesia
  koma akan memecah kolom.

## 4. Bentuk dan radius

Skala radius ditetapkan, bukan diwarisi dari komponen (R-11):

| Nilai | Dipakai untuk | Alasan |
|---|---|---|
| `0.5rem` | Thumbnail riwayat | Elemen kecil di dalam grid; radius besar akan terlihat seperti kapsul yang tidak disengaja. |
| `0.75rem` | Kotak peringatan, panel angka | Blok informasi sekunder. |
| `1rem` | Area unggah, penampil gambar | Bidang besar yang perlu sudut tegas tapi tidak tajam. |
| `1.25rem` | Kartu | Wadah utama; radius terbesar supaya hierarki wadah paling jelas. |
| `999px` | Tombol, chip label, tab | Kontrol dan label dibaca sebagai satu keluarga; ini identitas yang sudah ditetapkan pemilik produk, jadi dipakai konsisten. |

Bukan semua elemen kapsul: kartu, panel, thumb, dan area unggah memakai radius
tumpul, jadi kapsul tetap punya arti "ini kontrol atau label".

## 5. Dial

**Dial di bawah ini dugaan dari implementasi, mohon dikoreksi kalau meleset.**

> Reading this as: alat klasifikasi satu-halaman untuk pengguna HP di Indonesia dan
> penguji skripsi, dengan bahasa visual papan tipografi editorial, dial
> **ENERGY 2 / RHYTHM 2 / MOTION 1**.

Penjelasan tiap nilai:

- **ENERGY 2 (seimbang).** Judul dibuka besar (`clamp(2.4rem, 7vw, 4.5rem)`) dengan
  satu kata beraksen, jadi halaman menyapa dengan tegas. Tapi setelah itu semua
  tenang: tanpa ilustrasi, tanpa blok warna, tanpa gerak. Bukan 1, karena judulnya
  berani; bukan 3, karena tidak ada satu pun momen dramatis selain judul.
- **RHYTHM 2 (konsisten dengan beberapa jeda).** Strukturnya sengaja seragam (semua
  isi di dalam kartu bergaris 1px), dengan dua jeda yang nyata: baris angka di bawah
  judul yang rata sebagai deret label, dan blok hasil yang muncul dengan latar sama
  sekali tanpa garis. Bukan 1, karena baris angka dan blok hasil berbeda komposisi;
  bukan 3, karena aplikasi ini alat, dan variasi komposisi yang ramai akan mengganggu
  pembacaan angka.
- **MOTION 1 (hanya hover dan transisi).** Tidak ada parallax, tidak ada scroll
  reveal, tidak ada loop. Satu-satunya animasi masuk adalah `.animate-rise` pada blok
  hasil, dan alasannya satu baris: hasil baru harus terlihat datang, supaya pengguna
  sadar isinya berganti ketika dia menekan "Analisis ulang" (R-19). Bar probabilitas
  memakai transisi lebar 700ms karena perubahan angka yang melompat lebih sulit dibaca
  daripada angka yang bergerak. Spinner hanyalah penanda status, bukan dekorasi.

Aturan yang mengikat dari dial ini: **MOTION 1 berarti tidak boleh ada elemen yang
berdenyut atau bergerak sendiri tanpa dipicu pengguna.**

## 6. Aturan yang tidak boleh dilanggar

Semua ini sudah jadi perilaku aplikasi, dicatat di sini supaya tidak luntur:

1. **Angka harus nyata.** Semua metrik (macro-F1, latensi, 1.278 foto) berasal dari
   evaluasi di paper. Kalau angkanya tidak ada, tampilkan tanpa angka.
2. **Batas sistem dinyatakan terbuka.** Sistem ini closed-set, dan itu dikatakan di
   UI, bukan disembunyikan.
3. **Kejujuran soal area analisis.** Cakupan area yang terpotong diukur dan
   ditampilkan, bukan disembunyikan, dan pengguna diberi jalan memperbaikinya.
4. **Ketidaksepakatan antar model ditampilkan** sebagai informasi, bukan dirata-ratakan
   menjadi satu angka yang terlihat yakin.
5. **Tanpa emoji, tanpa ikon stok, tanpa ilustrasi.** Ikon hanya dipakai kalau
   benar-benar relevan, dan digambar sendiri.
6. **Kalau ragu, hapus.** Bagian yang tidak punya alasan satu baris tidak ditampilkan.
