/**
 * smoke.mjs — uji alur utama SiCupang di browser sungguhan (Chromium headless).
 *
 * Menguji hal yang tidak terlihat dari HTML server: unggah file, render hasil,
 * bar probabilitas, overlay Grad-CAM, salin caption, dan ganti model.
 *
 * Prasyarat: backend di :8000 dan frontend di :3000 sudah berjalan.
 *   node e2e/smoke.mjs
 *   node e2e/smoke.mjs --image path\ke\foto.jpg
 */

import { chromium, devices } from "playwright";
import { mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const FRONTEND = process.env.E2E_URL ?? "http://127.0.0.1:3000";
const OUT_DIR = path.join(process.cwd(), "e2e", "screenshots");

const imageFlag = process.argv.indexOf("--image");
const IMAGE =
  imageFlag !== -1 && process.argv[imageFlag + 1]
    ? process.argv[imageFlag + 1]
    : path.join(process.cwd(), "e2e", "fixtures", "sample.jpg");

const problems = [];
const consoleErrors = [];

function check(condition, label) {
  if (condition) {
    console.log(`  OK     ${label}`);
  } else {
    console.log(`  GAGAL  ${label}`);
    problems.push(label);
  }
}

async function main() {
  if (!existsSync(IMAGE)) {
    console.error(`Gambar uji tidak ditemukan: ${IMAGE}`);
    process.exit(1);
  }
  mkdirSync(OUT_DIR, { recursive: true });

  const browser = await chromium.launch();

  // ---------- desktop ----------
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desktop.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  console.log(`\nmembuka ${FRONTEND}`);
  await page.goto(FRONTEND, { waitUntil: "networkidle" });

  check(
    await page.getByRole("heading", { name: "SiCupang" }).isVisible(),
    "header ter-render",
  );
  // naturalWidth: memastikan berkas logo benar-benar termuat, bukan hanya
  // elemen <img> yang ada tapi gambarnya gagal diunduh
  const logoLoaded = await page
    .getByAltText("Logo SiCupang")
    .evaluate((node) => node.naturalWidth > 0);
  check(logoLoaded, "logo termuat");
  check(
    await page.getByRole("button", { name: "ResNet50", exact: false }).first().isVisible(),
    "katalog model tampil dari server",
  );
  await page.screenshot({ path: path.join(OUT_DIR, "01-awal.png"), fullPage: true });

  // unggah foto
  console.log("mengunggah foto uji");
  await page.setInputFiles('input[type="file"]:not([capture])', IMAGE);

  // Foto baru harus langsung membuka pemilihan area, bukan langsung dianalisis.
  await page.getByRole("dialog").waitFor({ timeout: 20_000 });
  check(
    await page.getByRole("dialog").getByText("Sesuaikan area analisis").isVisible(),
    "dialog area terbuka otomatis setelah unggah",
  );
  await page.screenshot({
    path: path.join(OUT_DIR, "01b-dialog-awal.png"),
    fullPage: false,
  });

  // Lewati penyesuaian di tahap ini supaya jalur "apa adanya" ikut teruji dan
  // langkah penyesuaian di bawah punya cakupan awal yang bisa dinaikkan.
  const skipAdjust = page.getByRole("button", { name: "Pakai foto apa adanya" });
  check(await skipAdjust.isVisible(), "tersedia opsi lanjut tanpa menyesuaikan");
  await skipAdjust.click();

  // Hasil. Locator harus spesifik: kata "Hasil klasifikasi" juga muncul di
  // disclaimer footer, sehingga getByText biasa memberi false positive.
  const verdict = page
    .locator("h2")
    .filter({ hasText: /^(Crowntail|Halfmoon|Plakat|Veiltail)$/ })
    .first();
  await verdict.waitFor({ timeout: 120_000 });
  const label = (await verdict.textContent())?.trim();
  console.log(`  prediksi: ${label}`);

  check(Boolean(label), "label varietas tampil");

  // Perbandingan keempat arsitektur berjalan otomatis, paralel dengan analisis
  // model terpilih. Tunggu sampai muncul agar pemeriksaan di bawah deterministik.
  await page
    .getByRole("heading", { name: /Perbandingan \d+ arsitektur/ })
    .waitFor({ timeout: 120_000 });
  check(true, "perbandingan arsitektur muncul tanpa diminta");
  // Dibatasi ke panel model tunggal: panel perbandingan juga punya bar sendiri.
  const distributionMeters = await page
    .getByRole("region", { name: /Distribusi probabilitas/ })
    .locator('[role="meter"]')
    .count();
  check(
    distributionMeters === 4,
    `empat bar probabilitas model terpilih tampil (${distributionMeters})`,
  );
  check(
    await page.getByRole("heading", { name: "Distribusi probabilitas" }).isVisible(),
    "panel distribusi probabilitas tampil",
  );
  check(
    await page
      .getByRole("heading", { name: "Penjelasan visual (Grad-CAM)" })
      .isVisible(),
    "panel Grad-CAM tampil",
  );
  check(
    (await page.locator('img[alt*="Peta panas"]').count()) > 0,
    "overlay heatmap ter-render",
  );
  check(
    await page.getByRole("tab", { name: "Bandingkan" }).isVisible(),
    "kontrol bandingkan tersedia",
  );
  check(
    await page.getByRole("heading", { name: "Data hasil" }).isVisible(),
    "panel data hasil tampil",
  );
  check(
    await page.getByText("tingkat keyakinan", { exact: true }).isVisible(),
    "tingkat keyakinan tampil",
  );
  check(
    (await page.getByText("Inferensi").count()) > 0,
    "informasi latensi inferensi tampil",
  );

  await page.screenshot({ path: path.join(OUT_DIR, "02-hasil.png"), fullPage: true });

  // geser pembatas heatmap
  const frame = page.locator('img[alt*="Peta panas"]').first();
  const box = await frame.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.78, box.y + box.height * 0.5, { steps: 12 });
    await page.mouse.up();
    check(
      await page.getByText(/% heatmap/).isVisible(),
      "pembatas perbandingan bisa digeser",
    );
    await page.screenshot({ path: path.join(OUT_DIR, "03-heatmap-geser.png"), fullPage: true });
  }

  // mode heatmap penuh
  await page.getByRole("tab", { name: "Heatmap" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, "04-heatmap-penuh.png"), fullPage: true });

  // tab potongan yang dilihat model
  await page.getByRole("tab", { name: "Yang dilihat model" }).click();
  check(
    (await page.locator('img[alt*="Potongan foto yang dianalisis"]').count()) > 0,
    "tab potongan analisis tampil",
  );

  // tab area analisis: foto asli dengan kotak penanda
  await page.getByRole("tab", { name: "Area analisis" }).click();
  const markedVisible = await page
    .locator('img[alt*="kotak menandai area"]')
    .first()
    .isVisible();
  check(markedVisible, "foto asli dengan penanda area tampil");
  const coverageNote = await page.getByText(/luas foto/).first().isVisible();
  check(coverageNote, "keterangan cakupan area tampil");
  await page.screenshot({
    path: path.join(OUT_DIR, "05-area-analisis.png"),
    fullPage: true,
  });

  // salin caption
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Salin tabel" }).click();
  let copyFeedback = true;
  try {
    await page.getByRole("button", { name: "Tersalin" }).waitFor({ timeout: 5_000 });
  } catch {
    copyFeedback = false;
  }
  check(copyFeedback, "tombol salin memberi umpan balik");
  if (copyFeedback) {
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    check(
      clip.includes("arsitektur") && clip.includes("ResNet50"),
      "clipboard berisi tabel angka per arsitektur",
    );
    check(
      clip.includes("Konsensus"),
      "tabel memuat baris konsensus",
    );
  }

  // ---------- perbandingan lintas arsitektur (otomatis) ----------
  console.log("memeriksa perbandingan 4 arsitektur");
  check(
    (await page.getByRole("button", { name: /Bandingkan 4 model/ }).count()) === 0,
    "tidak perlu tombol: perbandingan berjalan otomatis",
  );

  const comparisonPanel = page.getByRole("region", {
    name: /Perbandingan \d+ arsitektur/,
  });
  const rows = await comparisonPanel
    .locator("li")
    .filter({ hasText: /ResNet50|ConvNeXt|EfficientNetV2|MobileNetV3/ })
    .count();
  check(rows >= 4, `empat baris hasil per model tampil (${rows} baris)`);
  check(
    await page.getByText("Konsensus", { exact: true }).isVisible(),
    "blok konsensus tampil",
  );
  const meters = await page.locator('[role="meter"]').count();
  check(
    meters >= 8,
    `bar probabilitas model tunggal + konsensus tampil (${meters} bar)`,
  );
  const verdictBadge = await page
    .getByText(/Sepakat penuh|Model terbagi|Sebagian besar sepakat/)
    .first()
    .textContent();
  console.log(`  status kesepakatan: ${verdictBadge?.trim()}`);
  check(Boolean(verdictBadge), "status kesepakatan tampil");
  await page.screenshot({
    path: path.join(OUT_DIR, "06-perbandingan.png"),
    fullPage: true,
  });

  // ---------- penyesuaian area analisis ----------
  console.log("menyesuaikan area analisis");
  const coverageBefore = await page
    .getByText(/luas foto/)
    .first()
    .textContent();
  check(
    !coverageBefore?.includes("NaN"),
    "keterangan cakupan tidak memuat NaN",
  );
  // Fixture 4:3 harus memicu peringatan rasio aspek. Kalau tidak, pemeriksaan
  // "peringatan hilang setelah penyesuaian" jadi tidak bermakna.
  check(
    (await page.getByText(/Foto ini tidak persegi/).count()) > 0,
    "peringatan rasio aspek muncul pada foto 4:3",
  );
  check(
    (await page.getByText(/Foto ini tidak persegi/).count()) === 1,
    "peringatan rasio aspek tidak tampil dobel",
  );
  await page.getByRole("button", { name: "Sesuaikan area" }).click();
  await page.getByRole("dialog").waitFor({ timeout: 10_000 });
  check(
    await page.getByRole("dialog").getByText("Sesuaikan area analisis").isVisible(),
    "dialog pemilihan area terbuka",
  );
  await page.screenshot({
    path: path.join(OUT_DIR, "07-dialog-area.png"),
    fullPage: false,
  });

  await page.getByRole("button", { name: "Seluruh foto masuk" }).click();
  check(
    await page.getByText(/bantalan abu-abu/).isVisible(),
    "peringatan bantalan muncul saat zoom di bawah 'isi kotak'",
  );
  await page.getByRole("button", { name: "Analisis area ini" }).click();
  await page
    .locator("h2")
    .filter({ hasText: /^(Crowntail|Halfmoon|Plakat|Veiltail)$/ })
    .first()
    .waitFor({ timeout: 120_000 });
  await page.getByRole("tab", { name: "Area analisis" }).click();
  const coverageAfter = await page.getByText(/luas foto/).first().textContent();
  const before = Number(coverageBefore?.match(/(\d+)%/)?.[1] ?? "0");
  const after = Number(coverageAfter?.match(/(\d+)%/)?.[1] ?? "0");
  console.log(`  cakupan sebelum: ${before}%  sesudah: ${after}%`);
  // 100% mustahil: CenterCrop selalu membuang tepi, jadi batasnya ~77%.
  // Yang diuji adalah kenaikan menuju batas itu.
  check(after > before, `cakupan area naik (${before}% -> ${after}%)`);
  check(
    after >= 76,
    `cakupan mencapai batas maksimum untuk gambar persegi (${after}%)`,
  );
  check(
    (await page.getByText(/Foto ini tidak persegi/).count()) === 0,
    "peringatan rasio aspek hilang setelah penyesuaian",
  );
  await page.screenshot({
    path: path.join(OUT_DIR, "08-setelah-penyesuaian.png"),
    fullPage: true,
  });

  // ganti model pada foto yang sama
  console.log("mengganti model ke MobileNetV3-Large");
  await page.getByRole("button", { name: /MobileNetV3-Large/ }).click();
  // kartu hasil memuat nama model yang dipakai
  await page
    .locator("dd")
    .filter({ hasText: "MobileNetV3-Large" })
    .first()
    .waitFor({ timeout: 120_000 });
  check(true, "hasil ikut berganti saat model diganti");
  check(
    (await page.locator('button:has(img[alt*="Hasil sebelumnya"])').count()) >= 2,
    "riwayat sesi terisi",
  );
  await page.screenshot({ path: path.join(OUT_DIR, "09-model-lain.png"), fullPage: true });

  // ---------- mobile ----------
  console.log("memeriksa tampilan mobile");
  const mobile = await browser.newContext({ ...devices["Pixel 7"] });
  const mpage = await mobile.newPage();
  mpage.on("pageerror", (error) => consoleErrors.push(`[mobile] ${String(error)}`));
  await mpage.goto(FRONTEND, { waitUntil: "networkidle" });
  await mpage.setInputFiles('input[type="file"]:not([capture])', IMAGE);
  // dialog area juga muncul di mobile; pakai jalur cepat
  await mpage.getByRole("dialog").waitFor({ timeout: 20_000 });
  await mpage.screenshot({
    path: path.join(OUT_DIR, "10b-mobile-dialog.png"),
    fullPage: false,
  });
  await mpage.getByRole("button", { name: "Analisis area ini" }).click();
  await mpage
    .locator("h2")
    .filter({ hasText: /^(Crowntail|Halfmoon|Plakat|Veiltail)$/ })
    .first()
    .waitFor({ timeout: 120_000 });
  await mpage.waitForTimeout(400);
  check(
    await mpage.getByRole("heading", { name: "Distribusi probabilitas" }).isVisible(),
    "layout mobile menampilkan hasil",
  );
  const overflow = await mpage.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  check(!overflow, "tidak ada scroll horizontal di mobile");
  await mpage.screenshot({ path: path.join(OUT_DIR, "10-mobile.png"), fullPage: true });

  // ---------- layar pendek ----------
  // Regresi yang pernah terjadi: pada jendela pendek, kartu dialog melampaui
  // viewport sehingga judulnya terpotong dan tombol konfirmasi berada di luar
  // jangkauan (hanya terlihat setelah browser di-zoom out).
  console.log("memeriksa dialog pada layar pendek");
  const SHORT_H = 620;
  const short = await browser.newContext({
    viewport: { width: 1280, height: SHORT_H },
  });
  const spage = await short.newPage();
  spage.on("pageerror", (error) => consoleErrors.push(`[pendek] ${String(error)}`));
  await spage.goto(FRONTEND, { waitUntil: "networkidle" });
  await spage.setInputFiles('input[type="file"]:not([capture])', IMAGE);
  await spage.getByRole("dialog").waitFor({ timeout: 20_000 });

  check(
    await spage.getByRole("dialog").getByText("Sesuaikan area analisis").isVisible(),
    "judul dialog tidak terpotong di layar pendek",
  );
  const confirmBox = await spage
    .getByRole("button", { name: "Analisis area ini" })
    .boundingBox();
  const bottom = confirmBox ? Math.round(confirmBox.y + confirmBox.height) : -1;
  check(
    confirmBox !== null && bottom <= SHORT_H,
    `tombol konfirmasi terjangkau tanpa zoom di layar ${SHORT_H}px (batas bawah ${bottom}px)`,
  );
  await spage.screenshot({ path: path.join(OUT_DIR, "11-layar-pendek.png") });

  await browser.close();

  // ---------- ringkasan ----------
  console.log("");
  if (consoleErrors.length) {
    console.log(`error console browser (${consoleErrors.length}):`);
    for (const line of consoleErrors.slice(0, 10)) console.log(`  - ${line}`);
  } else {
    console.log("tidak ada error di console browser");
  }

  console.log(`screenshot -> ${OUT_DIR}`);
  if (problems.length || consoleErrors.length) {
    console.log(`\n${problems.length} pemeriksaan gagal`);
    process.exit(1);
  }
  console.log("\nSemua pemeriksaan lolos.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
