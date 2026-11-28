# SiCupang — Sistem Identifikasi Cupang

Aplikasi web klasifikasi varietas ikan cupang (Crowntail, Halfmoon, Plakat,
Veiltail) yang memakai bobot hasil training dari paper. Tidak ada training
ulang: checkpoint `.pth` dipakai langsung.

```
app/
  backend/     FastAPI + PyTorch  (inferensi + Grad-CAM)
  frontend/    Next.js + Tailwind (antarmuka, PWA)
  mobile/      Flutter (aplikasi Android, memanggil backend yang sama)
```

---

## Aplikasi mobile (Flutter)

Butuh Flutter SDK, Android SDK, dan NDK 28.2.13676358. Backend harus sudah
berjalan (lihat di bawah).

```powershell
cd mobile
flutter pub get
flutter run                 # emulator atau HP yang tersambung
flutter build apk --release # APK untuk dibagikan
```

Alamat server diatur di layar Pengaturan (ikon gerigi):

- Emulator Android: `http://10.0.2.2:8000`, yaitu localhost laptop.
- HP di Wi-Fi yang sama: `http://<IP laptop>:8000`. Backend harus dijalankan
  dengan `--host 0.0.0.0`.

`/api/compare` sengaja dipanggil setelah `/api/predict` selesai. Kalau
dipanggil paralel, keduanya berebut CPU server dan waktu inferensi yang
ditampilkan membengkak, sehingga tidak layak dipakai sebagai data skripsi.

`android/gradle.properties` memuat `kotlin.incremental=false`. Proyek ada di
drive D: sedangkan pub cache ada di C:, dan di Windows kombinasi itu membuat
cache inkremental Kotlin gagal ditutup saat build.

---

## Menjalankan secara lokal

Butuh dua terminal. Backend dulu, karena frontend mengambil katalog model
dari backend saat halaman dirender.

### 1. Backend (port 8000)

```powershell
cd backend
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Cek: <http://localhost:8000/docs> dan <http://localhost:8000/api/health>.

Verifikasi bobot tanpa menyalakan server:

```powershell
.venv\Scripts\python.exe smoke_test.py
```

Script itu memastikan checkpoint termuat dengan `strict=True`, normalisasi
mean/std diambil per-arsitektur, target layer Grad-CAM sama dengan yang
dilaporkan di paper, dan heatmap benar-benar terbentuk.

### 2. Frontend (port 3000)

```powershell
cd frontend
npm install
npm run dev
```

Buka <http://localhost:3000>.

Untuk mencoba dari HP di wifi yang sama, pakai alamat `Network` yang dicetak
Next (mis. `http://192.168.x.x:3000`). IP LAN sudah otomatis diizinkan lewat
`next.config.ts`, dan backend menerima origin LAN lewat regex CORS. Jalankan
backend dengan `--host 0.0.0.0` supaya bisa dijangkau dari HP.

---

## Bobot model

`backend/models/` berisi empat checkpoint fold-0 seed42:

| File | Model | Ukuran |
|---|---|---|
| `resnet50_fold0_seed42.pth` | ResNet50 (default) | 90 MB |
| `convnext_fold0_seed42.pth` | ConvNeXt-Tiny | 106 MB |
| `effnetv2s_fold0_seed42.pth` | EfficientNetV2-S | 78 MB |
| `mobilenetv3_fold0_seed42.pth` | MobileNetV3-Large | 16 MB |

File `.pth` tidak masuk git (lihat `backend/.gitignore`). Sumber aslinya
adalah artefak training 5-fold. Server tetap berjalan meski sebagian
checkpoint hilang: model yang tidak tersedia ditandai non-aktif di UI.

Mengganti default: ubah `DEFAULT_MODEL` di `backend/app/config.py`.

---

## Endpoint

| Endpoint | Fungsi |
|---|---|
| `GET /api/health` | status server, device, model yang siap |
| `GET /api/models` | katalog model + macro-F1, latensi, ukuran |
| `GET /api/classes` | definisi keempat varietas |
| `POST /api/predict` | klasifikasi satu foto (+ Grad-CAM) |
| `POST /api/compare` | jalankan semua arsitektur, rangkum kesepakatannya |
| `GET /docs` | dokumentasi OpenAPI interaktif |

`POST /api/predict` menerima `multipart/form-data`: `file` (JPG/PNG/WebP,
maks 10 MB), `model` (key dari `/api/models`), `gradcam` (bool). Balasannya
JSON berisi label, keempat probabilitas, flag keyakinan rendah/ambigu,
latensi, informasi area yang dianalisis, dan tiga gambar sebagai data URL
(foto asli bertanda, potongan yang dianalisis, overlay heatmap).

`POST /api/compare` hanya menerima `file`, lalu menjalankan seluruh
arsitektur yang tersedia. Frontend memanggilnya otomatis, paralel dengan
`/api/predict`.

---

## Uji end-to-end

```powershell
cd frontend
npx playwright install chromium     # sekali saja
node e2e/smoke.mjs
node e2e/smoke.mjs --image path\ke\foto-cupang-asli.jpg
```

Menguji di Chromium sungguhan: unggah file yang langsung membuka dialog area,
render hasil, empat bar probabilitas, empat tab penampil Grad-CAM, geser
pembatas, perbandingan empat arsitektur yang muncul tanpa diminta, salin
tabel data beserta isi clipboard-nya, penyesuaian area sampai cakupannya
naik, ganti model, layout mobile, dan satu pemeriksaan khusus layar pendek
(620px) untuk memastikan tombol konfirmasi dialog tetap terjangkau.
Screenshot tersimpan di `e2e/screenshots/`.

Backend dan frontend harus sudah berjalan lebih dulu. Jangan menjalankan
`npm run build` bersamaan dengan `npm run start`: server akan memegang
manifest basi dan chunk JS-nya 404, sehingga halaman tampil tapi tidak
interaktif. Dan setelah mengubah kode backend, restart uvicorn — kalau tidak,
pengujian berjalan melawan server versi lama.

---

## Catatan implementasi

**Preprocessing wajib identik dengan evaluasi.** `Resize(224 x 1.14)` lalu
`CenterCrop(224)`, dan mean/std diambil dari `pretrained_cfg` masing-masing
arsitektur — EfficientNetV2 memakai 0.5/0.5, tiga lainnya memakai statistik
ImageNet. Salah normalisasi tidak memunculkan error, hanya menurunkan
akurasi diam-diam.

**Sistem visual** didefinisikan sebagai token di `frontend/app/globals.css`
(`@theme` untuk warna, `@utility` untuk `card`, `pill`, `btn`, `eyebrow`,
`display`, `num`). Latar kertas hangat, teks near-black, satu aksen hijau,
pemisah berupa garis 1px, tanpa gradien atau bayangan. Tipografi memakai
Outfit untuk judul dan antarmuka, JetBrains Mono untuk angka teknis supaya
kolom persentase dan latensi rata. Warna kelas sengaja redup (clay, teal,
ochre, plum) agar data terbaca tanpa membuat halaman ramai. Mengubah palet
cukup di blok `@theme`, tidak perlu menyentuh komponen.

**Geometri crop dibuat eksplisit** di `backend/app/preprocess.py`. Langkah
Resize + CenterCrop dipisah dari normalisasi sehingga kode tahu kotak mana
dari foto asli yang benar-benar masuk model. Ini yang memungkinkan overlay
Grad-CAM digambar tepat pada area yang dianalisis, dan memungkinkan pengguna
diberi tahu kalau tepi fotonya terbuang. Paritas numerik dengan
`torchvision.Compose` lama diuji di `smoke_test.py` pada enam rasio aspek
(selisih harus nol).

**Cakupan area.** Foto persegi hanya menghasilkan ~77% cakupan, karena
`Resize(224 x 1.14)` lalu `CenterCrop(224)` selalu membuang tepi. Foto 4:3
turun ke ~58%, dan 16:9 ke ~43%. Peringatan di UI diukur relatif terhadap
batas 77% itu, bukan terhadap 100%, supaya foto persegi yang sudah optimal
tidak ikut diperingatkan.

Karena itu **pemilihan area muncul lebih dulu**, bukan setelah hasil keluar:
begitu foto dipilih, dialog geser-dan-zoom terbuka otomatis dengan garis
putus-putus yang menandai batas yang lolos center-crop. Tombol "Pakai foto apa
adanya" tersedia untuk melewatinya, dan tombol "Sesuaikan area" di kartu hasil
membuka dialog yang sama kalau ternyata ada bagian ikan yang terpotong.

**Perbandingan lintas arsitektur berjalan otomatis**, bukan lewat tombol,
karena luaran utama penelitian ini adalah perbandingan arsitektur. Panelnya
diletakkan sebelum panel model tunggal. Konsensus dihitung dari rata-rata
softmax, bukan hitung suara, supaya model yang ragu tidak dihitung sama
dengan model yang yakin. Alasannya: paper menunjukkan tiga model teratas
setara secara statistik (McNemar, p_holm >= 0.774), sehingga pada spesimen di
batas antar varietas mereka bisa berbeda pendapat. Ketidaksepakatan itu
ditampilkan sebagai informasi, bukan disembunyikan.

Perbandingan hanya bergantung pada fotonya, jadi mengganti arsitektur
terpilih tidak memicu perhitungan ulang keempat model.

**Panel "Data hasil"** menyalin angka mentah per arsitektur sebagai tabel
berpemisah TAB, siap ditempel ke Excel atau Google Sheets untuk menyusun
tabel error analysis. Ini menggantikan panel caption dagang yang sebelumnya
ada: teks jualan tidak relevan dengan fokus paper.

**Orientasi EXIF dikoreksi** sebelum inferensi. Foto dari kamera HP sering
menyimpan rotasi sebagai metadata; tanpa `exif_transpose` ikan bisa masuk
model dalam posisi miring 90 derajat.

**Grad-CAM.** Diadaptasi dari `files/grad_cam.py` yang menghasilkan Gambar 5
di paper, termasuk penonaktifan aktivasi inplace yang kalau tidak ditangani
memicu `RuntimeError` pada backward hook. Target layer terdeteksi otomatis
dan cocok dengan yang dilaporkan: `layer4.2.conv3` (ResNet50),
`stages.3.blocks.2.conv_dw` (ConvNeXt), `blocks.5.14.conv_pwl`
(EfficientNetV2-S), `blocks.6.0.conv` (MobileNetV3).

Overlay-nya digambar di atas potongan persegi yang dianalisis, bukan di atas
foto asli. Ini penting: heatmap beresolusi 224x224, jadi merentangkannya ke
foto dengan rasio aspek berbeda menggeser posisi panas dan membuat model
tampak memperhatikan latar belakang padahal tidak.

**Ambang keyakinan.** Model ini closed-set empat kelas, jadi foto apa pun
akan dipetakan ke salah satunya. Di bawah 60% hasil ditandai tidak yakin,
dan kalau selisih juara-1 dengan juara-2 di bawah 15 poin ditandai ambigu.
Keduanya diatur di `backend/app/config.py`.

**Satu request satu model.** Model dibagi antar request dan Grad-CAM menulis
ke state hook, jadi ada lock per model. Latensi diukur pada forward pass
`no_grad` batch=1 dengan satu thread torch, sebanding dengan Tabel VI paper.

**Foto tidak disimpan.** Diproses di memori server lalu dilepas. Riwayat
hanya hidup di tab browser.

---

## Yang sengaja belum dikerjakan

Dua perubahan berikut kemungkinan menaikkan akurasi, tapi keduanya mengubah
preprocessing sehingga tidak boleh diadopsi tanpa diukur pada `splits.csv`:

- **Test-time augmentation** (rata-rata softmax gambar asli + flip horizontal).
  Flip horizontal memang bagian augmentasi training, jadi aman secara konsep,
  biayanya dua kali forward pass.
- **Padding sebagai pengganti center crop** supaya seluruh foto masuk tanpa
  memotong tepi. Bantalan abu-abu tidak ada di data latih, jadi efeknya bisa
  positif atau negatif.

Cara memutuskannya: jalankan ulang evaluasi 5-fold dengan tiap konfigurasi
dan bandingkan macro-F1. Hasilnya sekalian menjadi tabel studi konfigurasi
deployment untuk thesis. Tanpa pengukuran itu, mengaktifkan keduanya hanya
menebak.

Perbaikan berikutnya yang paling berdampak, dan sudah ada di bagian future
work paper: tahap deteksi ikan sebelum klasifikasi, sehingga model selalu
menerima potongan ketat berisi ikan dan masalah tepi terpotong hilang dengan
sendirinya.

---

## Deploy

**Backend** — Docker, mis. Hugging Face Spaces (CPU gratis, URL permanen):

```powershell
cd backend
docker build -t sicupang-api .
docker run -p 7860:7860 sicupang-api
```

Set `SICUPANG_ALLOWED_ORIGINS` ke domain frontend produksi (dipisah koma).
Domain `*.vercel.app` sudah diizinkan lewat regex.

**Frontend** — Vercel. Set environment variable
`NEXT_PUBLIC_API_BASE_URL` ke URL backend. Halaman `/` dirender per-request
(`force-dynamic`) supaya status server selalu segar.

Hindari free tier yang menidurkan instance setelah beberapa menit: cold
start satu menit akan merusak pengalaman responden saat uji usability.
