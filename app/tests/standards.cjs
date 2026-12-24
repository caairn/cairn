/* The rules every page is held to, on the built file: node build.mjs && node tests/standards.cjs
   Page length, no sideways scroll, text contrast in light and dark, target sizes and names for every control, the
   next move visible without scrolling, every headline number opening its working, speed on a slow computer (4 times
   slower), and no network requests. Two window sizes and two themes run side by side. */
const { join } = require("node:path"), { pathToFileURL } = require("node:url");
let chromium;
try { ({ chromium } = require("playwright")); } catch { console.log("Standards skipped: Playwright isn't installed."); process.exit(process.env.CI ? 1 : 0); }
const PAGE = process.argv[2] ? pathToFileURL(process.argv[2]).href : pathToFileURL(join(__dirname, "../dist/Cairn.html")).href;
const TABS = ["overview", "plan", "accounts", "finder", "taxes", "investing", "retirement", "goals"];
let n = 0, bad = 0;
const ok = (name, pass, got) => { n++; if (!pass) { bad++; console.log("FAIL " + name + (got === undefined ? "" : ": " + JSON.stringify(got))); } };

/* Runs in the page: text below 4.5 to 1 (3 to 1 when large), controls without a name, and targets under 24 by 24 pixels.
   A link inside a sentence is exempt from the size, and so is a target with 24 pixels to itself (WCAG 2.5.8). */
const faults = () => {
  const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
  const behind = (el) => { const chain = []; for (let x = el; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3]) chain.push(c); if (c[3] === 1) break; } return chain.reverse().reduce((under, c) => over(c, under), [255, 255, 255]); };
  const seen = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0" && !el.closest("[aria-hidden=true], .sr-only"); };
  const out = { contrast: [], names: [], targets: [] };
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = words.nextNode(); t; t = words.nextNode()) {
    const el = t.parentElement; if (!t.data.trim() || !el || el.closest("svg, script, style, option, :disabled, [aria-disabled=true]") || !seen(el)) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && s.fontWeight >= 700), bg = behind(el), fg = over(rgba(s.color), bg), [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05);
    if (ratio < (large ? 3 : 4.5)) out.contrast.push(ratio.toFixed(2) + " " + t.data.trim().slice(0, 40));
  }
  const controls = [...document.querySelectorAll("button, a[href], input, select, textarea, summary, [role=button], [tabindex='0']")].filter((el) => seen(el) && !el.disabled), boxes = controls.map((el) => (el.closest("label") || el).getBoundingClientRect());
  controls.forEach((el, i) => {
    const label = el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") || "").split(" ").map((id) => (document.getElementById(id) || {}).textContent || "").join("") || [...(el.labels || [])].map((l) => l.textContent).join("") || el.textContent || el.title || el.placeholder;
    if (!String(label || "").trim()) out.names.push(el.outerHTML.slice(0, 120));
    const r = boxes[i]; if (r.width >= 23.5 && r.height >= 23.5) return;
    const inText = getComputedStyle(el).display === "inline" && [...el.parentElement.childNodes].some((x) => x.nodeType === 3 && x.data.trim()), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const crowded = boxes.some((o, j) => j !== i && !controls[j].contains(el) && !el.contains(controls[j]) && Math.hypot(Math.max(o.left - x, 0, x - o.right), Math.max(o.top - y, 0, y - o.bottom)) < 12);
    if (!inText && crowded) out.targets.push(`${Math.round(r.width)}x${Math.round(r.height)} ` + String(label).trim().slice(0, 40));
  });
  return out;
};

(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), asked = [];
  const sample = async (opts) => { const page = await browser.newPage({ reducedMotion: "reduce", ...opts }); page.setDefaultTimeout(8000); page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) asked.push(r.url()); }); await page.goto(PAGE); await page.click("text=Look around with a sample"); await page.waitForTimeout(150); return page; };
  const phone = { width: 390, height: 844 }, desktop = { width: 1280, height: 900 };

  const look = async (size, theme) => {
    const page = await sample({ viewport: size, colorScheme: theme }), where = (size === phone ? "phone" : "desktop") + ", " + theme;
    const move = await page.evaluate(() => { const card = document.querySelector("#next"), within = (el) => el && el.getBoundingClientRect().bottom <= innerHeight; return card && { title: within(card.querySelector("h2, h3")), button: within(card.querySelector("button.btn")), top: Math.round(card.getBoundingClientRect().top) }; });
    ok(`${where}: the next move shows without scrolling`, move && move.title && move.button, move);
    for (const t of TABS) {
      await page.click(`[data-tab=${t}]`); await page.waitForTimeout(150);
      const m = await page.evaluate(() => ({ tall: document.documentElement.scrollHeight / innerHeight, wide: document.documentElement.scrollWidth - innerWidth }));
      ok(`${where}: ${t} is short enough`, m.tall <= (size === phone ? 3 : 2), Number(m.tall.toFixed(2))); ok(`${where}: ${t} fits across`, m.wide <= 0, m.wide);
      await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; }));
      const f = await page.evaluate(faults); for (const k of Object.keys(f)) ok(`${where}: ${t} ${k}`, !f[k].length, [...new Set(f[k])].slice(0, 8));
    }
    await page.close();
  };

  /* Every large figure opens its working, and the lines that make a sum add up to it. */
  const working = async () => {
    const page = await sample({ viewport: desktop });
    for (const [t, least] of [["overview", 4], ["taxes", 4], ["retirement", 3], ["plan", 3]]) {
      await page.click(`[data-tab=${t}]`); await page.waitForTimeout(150); await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; })); const tiles = page.locator("main [aria-haspopup=dialog][title^=How], main button.group[aria-haspopup=dialog]"), count = await tiles.count(); ok(`${t}: its figures open`, count >= least, count);
      const plain = await page.evaluate(() => [...document.querySelectorAll("main .figure, main .text-2xl")].filter((x) => /\d/.test(x.textContent) && !x.closest("[aria-haspopup=dialog], svg, details:not([open])")).map((x) => x.parentElement.innerText.slice(0, 60))); ok(`${t}: no large figure without its working`, !plain.length, plain);
      for (let i = 0; i < count; i++) { await tiles.nth(i).click(); await page.waitForTimeout(60); const words = await page.locator("dialog").innerText(); ok(`${t} figure ${i + 1} explains itself`, words.length > 80 && !/NaN|undefined/.test(words), words.slice(0, 120)); await page.keyboard.press("Escape"); await page.waitForTimeout(40); }
    }
    await page.close();
  };

  /* A computer 4 times slower: from the press to the page drawn, and from leaving a box to the new figure. */
  const speed = async () => {
    const page = await sample({ viewport: phone }), cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const drawn = (act) => page.evaluate((code) => new Promise((done) => { const t = performance.now(); new Function(code)(); requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => setTimeout(() => done(performance.now() - t), 0)), 0)); }), act);
    for (const t of [...TABS.slice(1), "overview"]) { const ms = await drawn(`document.querySelector("[data-tab=${t}]").click()`); ok(`${t} opens in under half a second`, ms < 500, Math.round(ms)); console.log(`  ${t} ${Math.round(ms)} ms`); }
    await page.click("[data-tab=accounts]"); await page.waitForTimeout(400); await page.click("button[aria-label='Edit cash']"); await page.waitForTimeout(400); const box = page.locator("dialog").getByLabel("Cash", { exact: true }); await box.click(); await box.fill("22222");
    const ms = await drawn('document.activeElement.blur()'); ok("a changed number shows in under half a second", ms < 500 && (await page.evaluate(() => Cairn.state.profile.cash)) === 22222, Math.round(ms)); console.log(`  change ${Math.round(ms)} ms`);
    await page.close();
  };

  await Promise.all([look(phone, "light"), look(phone, "dark"), look(desktop, "light"), look(desktop, "dark"), working()]);
  await speed();   // alone, so nothing else uses the processor
  ok("no network requests", !asked.length, asked.slice(0, 3));
  await browser.close(); console.log(`Standards: ${n - bad}/${n} pass`); process.exit(bad ? 1 : 0);
})();
