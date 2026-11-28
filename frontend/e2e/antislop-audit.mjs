/**
 * Audit antislop (mode AFTER) — mengumpulkan bukti terukur dari app yang
 * benar-benar berjalan. Bukan bagian dari alur produk; ini alat audit.
 *
 *   node e2e/antislop-audit.mjs
 *
 * Yang diukur:
 *  - R-03  tap target < 44px, overflow horizontal di layar sempit
 *  - R-25  kontras teks dari computed style asli (WCAG AA)
 *  - R-32  fokus keyboard saat dialog terbuka (apakah fokus bisa keluar dialog)
 *  - R-35  error/warning di console saat halaman dijalankan dan diklik
 */
import { chromium, devices } from "playwright";
import path from "node:path";

const BASE = process.env.AUDIT_BASE ?? "http://localhost:3000";
const IMAGE = path.join(process.cwd(), "e2e", "fixtures", "sample.jpg");

/* Helper yang dijalankan di dalam halaman. Ditulis sebagai satu blok teks
   supaya ikut terkirim utuh ke page.evaluate. */
const BUNDLE = `
  const _srgb = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const _lum = ([r, g, b]) => 0.2126 * _srgb(r) + 0.7152 * _srgb(g) + 0.0722 * _srgb(b);
  const _ratio = (a, b) => { const [hi, lo] = [_lum(a), _lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

  function tapTargets(min) {
    const out = [];
    const sel = 'button, a[href], [role="tab"], input[type="range"], input[type="checkbox"], select';
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < min || r.height < min) {
        const wrapper = el.closest('label');
        const wr = wrapper ? wrapper.getBoundingClientRect() : null;
        out.push({
          tag: el.tagName.toLowerCase(),
          label: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 42),
          size: Math.round(r.width) + 'x' + Math.round(r.height),
          /* Kontrol di dalam <label> punya sasaran sentuh seluruh baris label,
             bukan kotak kontrolnya. Diukur supaya tidak salah lapor. */
          labelTarget: wr ? Math.round(wr.width) + 'x' + Math.round(wr.height) : null,
        });
      }
    }
    return out;
  }

  function contrastFails() {
    const bgOf = (el) => {
      let node = el;
      while (node && node !== document.documentElement) {
        const bg = getComputedStyle(node).backgroundColor;
        const m = bg.match(/[\\d.]+/g);
        if (m && (m.length < 4 || Number(m[3]) > 0.9)) return [Number(m[0]), Number(m[1]), Number(m[2])];
        node = node.parentElement;
      }
      return [255, 255, 255];
    };
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const direct = Array.from(el.childNodes).filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim()).join(' ').trim();
      if (!direct) continue;
      if (el.closest('.sr-only')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const m = style.color.match(/[\\d.]+/g);
      if (!m) continue;
      if ((m.length > 3 ? Number(m[3]) : 1) < 0.5) continue;
      const fg = [Number(m[0]), Number(m[1]), Number(m[2])];
      const bg = bgOf(el);
      const size = parseFloat(style.fontSize);
      const weight = Number(style.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const need = large ? 3 : 4.5;
      const cr = _ratio(fg, bg);
      if (cr < need) {
        out.push({
          text: direct.slice(0, 46),
          size: Math.round(size * 10) / 10,
          need, ratio: Math.round(cr * 100) / 100,
          color: style.color,
          bg: 'rgb(' + bg.join(',') + ')',
          cls: String(el.className == null ? '' : el.className).slice(0, 52),
        });
      }
    }
    return out;
  }

  function snap() { return { tap: tapTargets(44), contrast: contrastFails() }; }
`;

const dedupe = (arr, key) => {
  const seen = new Map();
  for (const item of arr) {
    const k = key(item);
    if (!seen.has(k)) seen.set(k, { ...item, n: 1 });
    else seen.get(k).n += 1;
  }
  return [...seen.values()];
};

const problems = { console: [], pageerror: [] };
const results = {};

const browser = await chromium.launch();
const contexts = [
  ["desktop", await browser.newContext({ viewport: { width: 1440, height: 900 } })],
  ["mobile", await browser.newContext({ ...devices["iPhone 13"] })],
];

for (const [name, ctx] of contexts) {
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") {
      problems.console.push({ where: name, type: m.type(), text: m.text().slice(0, 200) });
    }
  });
  page.on("pageerror", (e) =>
    problems.pageerror.push({ where: name, text: String(e).slice(0, 200) }),
  );

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);

  results[name] = {};
  results[name].initial = await page.evaluate(
    `(() => { ${BUNDLE}
      return { overflow: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }, ...snap() };
    })()`,
  );

  // unggah foto -> dialog pemilihan area terbuka otomatis
  await page.setInputFiles('input[type="file"]:not([capture])', IMAGE);
  await page.waitForSelector('[role="dialog"]', { timeout: 20000 });
  await page.waitForTimeout(700);

  const dialogInfo = await page.evaluate(
    `(() => { ${BUNDLE}
      const dialog = document.querySelector('[role="dialog"]');
      return {
        ...snap(),
        activeInsideDialog: dialog ? dialog.contains(document.activeElement) : null,
        activeTag: document.activeElement ? document.activeElement.tagName : null,
        focusableOutsideDialog: Array.from(document.querySelectorAll('button, a[href], input:not([type=hidden])'))
          .filter((el) => !dialog || !dialog.contains(el))
          .filter((el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden'; }).length,
      };
    })()`,
  );

  const focusTrail = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    focusTrail.push(
      await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const el = document.activeElement;
        const label = (el && el.textContent ? el.textContent.replace(/\s+/g, " ").trim().slice(0, 20) : "");
        return `${el ? el.tagName : "?"}${label ? ":" + label : ""}${dialog && dialog.contains(el) ? "" : "  <-- DI LUAR DIALOG"}`;
      }),
    );
  }

  await page.keyboard.press("Escape");
  const closedByEscape = (await page.locator('[role="dialog"]').count()) === 0;

  await page.waitForTimeout(4000);
  results[name].dialog = { ...dialogInfo, focusTrail, closedByEscape };
  results[name].afterResult = await page.evaluate(`(() => { ${BUNDLE} return snap(); })()`);

  await page.screenshot({
    path: path.join(process.cwd(), "e2e", "screenshots", `audit-${name}.png`),
    fullPage: true,
  });
  await page.close();
}

await browser.close();

const out = { consoleProblems: problems.console, pageErrors: problems.pageerror };
for (const [name, r] of Object.entries(results)) {
  out[name] = {
    initial: {
      overflow: r.initial.overflow,
      tapUnder44: dedupe(r.initial.tap, (x) => `${x.label}|${x.size}`),
      contrastFail: dedupe(r.initial.contrast, (x) => `${x.color}|${x.bg}|${x.size}`),
    },
    dialog: {
      closedByEscape: r.dialog.closedByEscape,
      activeInsideDialog: r.dialog.activeInsideDialog,
      activeTag: r.dialog.activeTag,
      focusableOutsideDialog: r.dialog.focusableOutsideDialog,
      focusTrail: r.dialog.focusTrail,
      tapUnder44: dedupe(r.dialog.tap, (x) => `${x.label}|${x.size}`),
      contrastFail: dedupe(r.dialog.contrast, (x) => `${x.color}|${x.bg}|${x.size}`),
    },
    afterResult: {
      tapUnder44: dedupe(r.afterResult.tap, (x) => `${x.label}|${x.size}`),
      contrastFail: dedupe(r.afterResult.contrast, (x) => `${x.color}|${x.bg}|${x.size}`),
    },
  };
}
console.log(JSON.stringify(out, null, 1));
