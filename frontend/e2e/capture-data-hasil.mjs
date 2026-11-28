// Ambil tangkapan panel "Data hasil" untuk Gambar 3.14
import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const OUT = "e2e/screenshots/12-data-hasil.png";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
page.on("console", (m) => { if (m.type() === "error") console.log("console error:", m.text()); });

try {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.locator('input[type="file"]:not([capture])').waitFor({ state: "attached", timeout: 60000 });

  await page.setInputFiles('input[type="file"]:not([capture])', "e2e/fixtures/sample.jpg");
  await page.getByRole("dialog").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Pakai foto apa adanya" }).click();

  await page.getByRole("heading", { name: "Data hasil" }).waitFor({ timeout: 90000 });
  console.log("panel Data hasil muncul");

  // tunggu sampai tabel berisi keempat arsitektur + baris konsensus
  await page.waitForFunction(() => {
    const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5")];
    const h = hs.find((e) => e.textContent.trim() === "Data hasil");
    if (!h) return false;
    let el = h;
    for (let i = 0; i < 6 && el.parentElement; i++) el = el.parentElement;
    const t = el.innerText || "";
    return t.includes("ConvNeXt") && t.includes("MobileNetV3") && t.includes("KONSENSUS");
  }, { timeout: 120000 });
  console.log("keempat arsitektur + konsensus sudah ada di tabel");

  const info = await page.evaluate(() => {
    const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5")];
    const h = hs.find((e) => e.textContent.trim() === "Data hasil");
    if (!h) return null;
    let el = h;
    let best = h;
    for (let i = 0; i < 6; i++) {
      if (!el.parentElement) break;
      el = el.parentElement;
      const r = el.getBoundingClientRect();
      if (r.height > 220 && r.height < 1500) best = el;
    }
    best.id = "cap-data-hasil";
    return { text: best.innerText.slice(0, 400), w: Math.round(best.getBoundingClientRect().width), h: Math.round(best.getBoundingClientRect().height) };
  });
  console.log("isi panel:", JSON.stringify(info));

  await page.locator("#cap-data-hasil").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.locator("#cap-data-hasil").screenshot({ path: OUT });
  console.log("tersimpan:", OUT);
} catch (e) {
  console.error("GAGAL:", e.message);
  await page.screenshot({ path: "e2e/screenshots/_gagal.png" });
  process.exitCode = 1;
} finally {
  await browser.close();
}
