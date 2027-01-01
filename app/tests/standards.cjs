/* The rules every page is held to, on the built file: node build.mjs && node tests/standards.cjs
   Page length, no sideways scroll, text contrast in light and dark, target sizes and names for every control, the
   next move visible without scrolling, all eight tabs always in view, icons in one color with a name, white kept for what can be pressed, every headline number opening its working, a word limit for each page, everything
   typed or picked in a labeled box, everything pressed in one of three shapes, speed on a slow computer (4 times slower), and no network requests. Two window sizes and two themes run side by side. */
const { join } = require("node:path"), { pathToFileURL } = require("node:url");
let chromium;
try { ({ chromium } = require("playwright")); } catch { console.log("Standards skipped: Playwright isn't installed."); process.exit(process.env.CI ? 1 : 0); }
const ONLY = process.argv[3];   // "charts" as a second argument checks only the words on the charts, for every household in tests/households.cjs
const PAGE = process.argv[2] ? pathToFileURL(process.argv[2]).href : pathToFileURL(join(__dirname, "../dist/Cairn.html")).href;
const TABS = ["overview", "plan", "accounts", "finder", "taxes", "investing", "retirement", "goals"];
const SKIP = /Print|Put back/;   // those open the printer or change the plan, which tests/browser.cjs covers
let n = 0, bad = 0;
const ok = (name, pass, got) => { n++; if (!pass) { bad++; console.log("FAIL " + name + (got === undefined ? "" : ": " + JSON.stringify(got))); } };

/* Runs in the page: text below 4.5 to 1 (3 to 1 when large), controls without a name, and targets under 24 by 24 pixels.
   A link inside a sentence is exempt from the size, and so is a target with 24 pixels to itself (WCAG 2.5.8). */
/* Lines that start with a full stop or another mark, left behind by the number or box before it. */
const MARKS = `const marks = () => {
  const out = [], words = document.createTreeWalker(document.querySelector("dialog[open]") || document.querySelector("main"), NodeFilter.SHOW_TEXT);
  for (let t = words.nextNode(); t; t = words.nextNode()) {
    if (!/^[.,;:?!)]/.test(t.data) || t.parentElement.closest("svg, .sr-only, option")) continue;
    const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 1); const at = r.getClientRects()[0]; if (!at || !at.width) continue;
    let block = t.parentElement; while (getComputedStyle(block).display === "inline") block = block.parentElement;
    if (at.left - block.getBoundingClientRect().left - parseFloat(getComputedStyle(block).paddingLeft) < 2) out.push(innerWidth + " wide: " + block.innerText.replace(/\\s+/g, " ").slice(0, 80));
  }
  return out;
};`;
const faults = () => {
  const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
  const behind = (el) => { const chain = []; for (let x = el; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3]) chain.push(c); if (c[3] === 1) break; } return chain.reverse().reduce((under, c) => over(c, under), [255, 255, 255]); };
  const seen = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0" && !el.closest("[aria-hidden=true], .sr-only"); };
  const out = { contrast: [], names: [], targets: [], marks: marks() };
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

/* The rule since Dec 29: the app was too wordy, and entering numbers should be boxes. The most words a page may have with the sample household,
   and a part behind "Also here". The finder is mostly names of employers. Overview and Investing went up on Dec 31, by 10 and 12: the names on the graph and what a bad year does to the odds. */
const WORDS = { overview: 195, plan: 100, accounts: 155, finder: 540, taxes: 155, investing: 147, retirement: 200, goals: 195 }, PART = 190, LONGER = { "the brokerage window": 400 };
/* An opened step on Plan: a line or two on why, what to do, and its buttons. The ones done in payroll show what changes on a check, and the split of spare money has its own boxes. */
const STEP = 110, STEPS = { act_match: 130, act_partner_match: 130, act_401k_max: 130, act_hsa: 145, act_window: 155, act_spare: 190 };
const words = (page, at = "main") => page.evaluate((at) => { const count = (x) => x.innerText.split(/\s+/).filter(Boolean).length, el = document.querySelector(at); return count(el) - [...el.querySelectorAll("select")].reduce((a, x) => a + count(x), 0); }, at);   // what's in a list that isn't open doesn't count
const unfold = (page) => page.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; }));   // rows that open where they are
/* The rule since Dec 30: not too much to press at once. What a page offers before anything is opened: buttons, rows, boxes, sliders, "Add" and
   chips, with a choice between a few words counted as one. Figures that open their math, and links in a sentence, are for reading and don't count. */
const PRESS = { overview: 7, plan: 10, accounts: 15, finder: 6, taxes: 6, investing: 5, retirement: 13, goals: 13 };
const presses = (page) => page.evaluate(() => [...document.querySelectorAll("main :is(.btn, .row, .cell, .add, .chip, .seg)")].filter((x) => x.getClientRects().length && !x.closest("details:not([open]) > .fold-in") && !(x.matches(".seg") && x.closest(".cell"))).length);
/* What's typed or picked without a box around it and a name on it, and any list of amounts that has a line around it like one. */
/* Boxes whose words stick out of them, and lists whose choice is cut off. */
const spill = (page) => page.evaluate(() => {
  const root = document.querySelector("dialog[open]") || document.querySelector("main") || document.body, pen = document.createElement("canvas").getContext("2d");
  const cut = (x) => { const s = getComputedStyle(x); pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return x.selectedIndex >= 0 && pen.measureText(x.options[x.selectedIndex].text).width > x.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; };
  const out = (c) => { const edge = c.getBoundingClientRect().right - 2, all = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), r = document.createRange(); for (let n = all.nextNode(); n; n = all.nextNode()) { if (!n.data.trim() || n.parentElement.closest(".sr-only, option, .pick-list, .sign")) continue; r.selectNodeContents(n); if ([...r.getClientRects()].some((x) => x.right > edge)) return true; } return false; };
  return [...root.querySelectorAll(".cell")].filter((c) => c.getClientRects().length && (out(c) || [...c.querySelectorAll("select")].some(cut))).map((c) => innerWidth + " wide: " + (c.querySelector(".cell-l") || c).textContent + ", " + [...c.querySelectorAll("select")].map((x) => x.options[x.selectedIndex].text).join() + c.textContent.slice(0, 50));
});
const unboxed = (page) => page.evaluate(() => {
  const root = document.querySelector("dialog[open]") || document.querySelector("main"), seen = (x) => x.getClientRects().length > 0, line = (x) => parseFloat(getComputedStyle(x).borderTopWidth) > 0;
  const bare = [...root.querySelectorAll("input:not([type=checkbox], [type=file]), select, textarea")].filter(seen).filter((x) => { const box = x.closest(".cell"), name = box && box.querySelector(".cell-l"); return !(box && line(box) && name && name.textContent.trim()); }).map((x) => "no box: " + (x.getAttribute("aria-label") || x.outerHTML.slice(0, 80)));
  return bare.concat([...root.querySelectorAll(".fig, .sums")].filter((x) => x.closest(".cell") || (x.matches(".sums") && line(x))).map((x) => "a figure in a box: " + x.innerText.slice(0, 40)));
});
/* The rule since Dec 31: white means it can be pressed or typed in, and what's only there to read sits on the gray. Each page has one large thin
   number at most, and a figure's name comes before its number. */
const plain = (page) => page.evaluate(() => {
  const root = document.querySelector("dialog[open]") || document.querySelector("main"), PRESSED = "button, a[href], input, select, textarea, summary, [role=button]", out = [];
  const paint = (v) => { const x = document.createElement("i"); x.style.background = v; root.append(x); const got = getComputedStyle(x).backgroundColor; x.remove(); return got; }, white = paint("var(--card)"), fill = [white, paint("var(--accent)"), paint("var(--accent-soft)"), paint("var(--up)")];
  const seen = (x) => x.getClientRects().length > 0, back = (x) => getComputedStyle(x).backgroundColor, say = (x) => (x.getAttribute("aria-label") || x.innerText || x.outerHTML).trim().replace(/\s+/g, " ").slice(0, 50);
  for (const x of root.querySelectorAll("*")) if (seen(x) && !x.closest("svg, .win-pop") && back(x) === white && !x.closest(PRESSED) && !x.querySelector(PRESSED)) out.push("white, but nothing to press: " + say(x));
  // The marks on a bar, links in a sentence, a cross, a dashed "Add" and the choices in a gray strip have looks of their own.
  for (const x of root.querySelectorAll("button, summary, .cell")) if (seen(x) && !x.matches(".link, .n, .add, .line-x, .win-x, .cell-blank") && !x.closest(".seg, .pieces, .groups, .win-pop, .key-n")) { let y = x; while (y && y !== root && !fill.includes(back(y))) y = y.parentElement; if (!y || y === root) out.push("pressed, but not white: " + say(x)); }
  for (const x of root.querySelectorAll(".fig")) if (x.querySelector("button.n") ? back(x) !== white : back(x) === white) out.push("a figure's tile: " + say(x));
  for (const x of root.querySelectorAll(".fig, .key")) { const kids = [...x.querySelectorAll(".fig-l, .key-l, .fig-n, .key-n")]; if (kids.length !== 2 || !/-l$/.test(kids[0].className)) out.push("a number before its name: " + say(x)); }
  const big = [...document.querySelectorAll("main .key-n")]; if (big.length > 1 || big.some((x) => getComputedStyle(x).fontWeight !== "300" || parseFloat(getComputedStyle(x).fontSize) < 48)) out.push("more than one large number, or not thin and large");
  if (!/^"?Hanken Grotesk/.test(getComputedStyle(root).fontFamily) || !document.fonts.check("16px 'Hanken Grotesk'")) out.push("another font");
  return out;
});

/* The rule since Dec 30: what can be pressed comes in three shapes, so nothing is loose text. A button, with one filled and at most two side by side.
   A row, one to a line in a list. A link, only among the words of a sentence. The rest are small parts with one look each: boxes, chips, choices, "Add", the cross and the way back. */
const shapes = (page) => page.evaluate(() => {
  const over = document.querySelector("dialog[open]") || document.querySelector(".peb-drawer"), roots = over ? [over] : [document.querySelector("main") || document.querySelector(".first") || document.body, ...document.querySelectorAll(".note, .demo-says")];
  const seen = (x) => x.getClientRects().length > 0 && getComputedStyle(x).visibility !== "hidden", say = (x) => (x.getAttribute("aria-label") || x.textContent).trim().slice(0, 50);
  const known = ".btn, .rows .row, .link, .back, .add, .line-x, .win-x, .cell, .chip, .n-can", among = ".seg, .opts, .plan-list, .groups, .pieces-row", out = [], all = (sel) => roots.flatMap((x) => [...x.querySelectorAll(sel)]).filter(seen);
  for (const x of all("button, a[href], summary, [role=button]")) if (!x.matches(known) && !x.closest(among)) out.push("no shape of its own: " + say(x));
  for (const x of all(".link")) {
    let line = x.parentElement; while (getComputedStyle(line).display === "inline") line = line.parentElement;
    const rest = line.cloneNode(true); rest.querySelectorAll("button, a, .sr-only").forEach((y) => y.remove()); if (rest.textContent.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length < 3) out.push("a link outside a sentence: " + say(x));
  }
  for (const x of new Set(all(".btn").map((b) => b.parentElement))) {
    const kids = [...x.children].filter(seen), some = kids.filter((b) => b.matches(".btn")), full = some.filter((b) => b.matches(".btn-primary")), odd = kids.filter((b) => b.matches(".add, .link, .row"));
    if (some.length > 2 || full.length > 1) out.push(`${some.length} buttons side by side, ${full.length} filled: ` + some.map(say).join(", ")); if (odd.length) out.push("beside a button: " + odd.map(say).join(", "));
  }
  return out;
});

/* The rule since Dec 31: every word can be read. What breaks it: words another part of the page lies on, words that stick out of their column, and sentences squeezed into a sliver of one. */
const covered = (page) => page.evaluate(() => {
  const root = document.querySelector("dialog[open]") || document.querySelector("main"), out = [], blocks = new Map(), paints = (o) => { const s = getComputedStyle(o); return s.opacity !== "0" && (!/, 0\)$|transparent/.test(s.backgroundColor) || s.backgroundImage !== "none" || /IMG|VIDEO|CANVAS/.test(o.tagName)); }, say = (x) => x.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
  const all = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), r = document.createRange();
  for (let n = all.nextNode(); n; n = all.nextNode()) {
    const el = n.parentElement; if (!n.data.trim() || el.closest("svg, option, select, .sr-only, script, style") || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
    r.selectNodeContents(n); const lines = [...r.getClientRects()].filter((q) => q.width > 1); let block = el; while (/^inline$/.test(getComputedStyle(block).display) || getComputedStyle(block).display === "contents") block = block.parentElement;
    blocks.set(block, (blocks.get(block) || []).concat(lines));
    let list = el; while (list && !/auto|scroll|hidden/.test(getComputedStyle(list).overflowY)) list = list.parentElement; const shown = list && list.getBoundingClientRect();
    for (const q of lines) for (const x of [q.left + 2, q.left + q.width / 2, q.right - 2]) {
      const y = q.top + q.height / 2; if (shown && (y < shown.top || y > shown.bottom || x < shown.left || x > shown.right)) continue;   // the rest of a list that scrolls
      const stack = document.elementsFromPoint(x, y), at = stack.indexOf(el), over = at < 0 ? null : stack.slice(0, at).find((o) => !o.contains(el) && !el.contains(o) && paints(o)); if (over) { out.push("covered: " + say(el) + " by " + (over.className || over.tagName)); break; }
    }
  }
  for (const [block, lines] of blocks) {
    const size = parseFloat(getComputedStyle(block).fontSize), box = block.getBoundingClientRect(), rows = lines.map((q) => q.bottom).sort((a, b) => a - b).filter((y, i, all) => !i || y - all[i - 1] > size * 0.6).length;
    if (rows > 4 && box.width < size * 9) out.push(`squeezed onto ${rows} lines: ` + say(block));
    if (lines.some((q) => q.right > box.right + 2 || q.left < box.left - 2)) out.push("sticks out: " + say(block));
  }
  // The labels drawn on a chart: none on another, and none past the page's edge.
  for (const g of root.querySelectorAll("svg")) { const t = [...g.querySelectorAll("text")].filter((x) => x.textContent.trim()).map((x) => [x, x.getBoundingClientRect()]); t.forEach(([x, a], i) => { if (a.left < -1 || a.right > innerWidth + 1) out.push("past the edge: " + say(x)); for (const [y, b] of t.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) out.push(`on each other: ${say(x)} and ${say(y)}`); }); }
  return [...new Set(out)];
});

/* The rule since Dec 31: in dark mode nothing that opens over a page is light, whether that's a figure's working, a chart's label, a menu, a list or a message.
   A light patch is a pale fill with little color in it. A list the browser draws itself follows the color scheme of its box. */
const light = (page) => page.evaluate(() => {
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgba = (c) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return pen.getImageData(0, 0, 1, 1).data; };
  const pale = (c) => { const [r, g, b, a] = rgba(c); return a > 127 && Math.min(r, g, b) > 150; }, say = (x) => `${x.className || x.tagName}: ${(x.getAttribute("aria-label") || x.innerText || "").trim().replace(/\s+/g, " ").slice(0, 50)}`;
  return [...document.querySelectorAll("body, body *")].filter((x) => { const r = x.getBoundingClientRect(); return r.width * r.height > 150 && getComputedStyle(x).visibility !== "hidden" && !x.closest("svg"); })
    .filter((x) => pale(getComputedStyle(x).backgroundColor) || x.matches("select, input, textarea") && getComputedStyle(x).colorScheme !== "dark").map(say);
});

/* The rule since Dec 31: with light colors, what opens over a page is light too. Anything filled nearly black, or marked as dark to the browser. */
const murky = (page) => page.evaluate(() => {
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgba = (c) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return pen.getImageData(0, 0, 1, 1).data; };
  const dim = (c) => { const [r, g, b, a] = rgba(c); return a > 127 && Math.max(r, g, b) < 100; };
  return [...document.querySelectorAll("body, body *")].filter((x) => { const r = x.getBoundingClientRect(); return r.width * r.height > 150 && getComputedStyle(x).visibility !== "hidden" && !x.closest("svg"); })
    .filter((x) => dim(getComputedStyle(x).backgroundColor) || x.matches("select, input, textarea") && getComputedStyle(x).colorScheme === "dark").map((x) => `${x.className || x.tagName}: ${(x.getAttribute("aria-label") || x.innerText || "").trim().replace(/\s+/g, " ").slice(0, 50)}`);
});
/* The rule since Dec 31: less scrolling, and no page with its right side left empty. how far down a page goes, in the window of a small laptop, and how much
   of that has something on the left and nothing at all past the middle. A page that ends within half a window more is let be. */
const LONG = 1.7, EMPTY = 0.45;
const lopsided = (page) => page.evaluate(() => {
  const main = document.querySelector("main"), box = main.getBoundingClientRect(), pad = parseFloat(getComputedStyle(main).paddingLeft), left = box.left + pad, middle = left + (box.width - 2 * pad) / 2, rows = new Map(), put = (r) => { if (r.width < 1 || r.height < 1) return; for (let y = Math.floor(r.top / 4); y < r.bottom / 4; y++) { const k = rows.get(y) || [false, false]; if (r.left < middle) k[0] = true; if (r.right > middle + 24) k[1] = true; rows.set(y, k); } };
  const words = document.createTreeWalker(main, NodeFilter.SHOW_TEXT), range = document.createRange(); for (let t = words.nextNode(); t; t = words.nextNode()) if (t.data.trim() && !t.parentElement.closest(".sr-only, option")) { range.selectNodeContents(t); [...range.getClientRects()].forEach(put); }
  main.querySelectorAll("svg, i, input, .cell, .btn, .row, .card, .add").forEach((x) => put(x.getBoundingClientRect()));
  const all = [...rows.values()].filter((k) => k[0] || k[1]); return { empty: all.filter((k) => !k[1]).length / all.length, tall: document.documentElement.scrollHeight / innerHeight };
});

const FAULTS = `(() => { ${MARKS} return (${faults})(); })()`, STRAY = `(() => { ${MARKS} return marks(); })()`;

(async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), asked = [];
  /* "Show me around" starts by itself the first time someone gets in, so everywhere but in its own check it's been. */
  const plainPage = browser.newPage.bind(browser); browser.newPage = async ({ guide, ...opts } = {}) => { const page = await plainPage(opts); if (!guide) await page.addInitScript(() => { try { localStorage.setItem("cairn_guided", "1"); } catch { /* no storage here */ } }); return page; };
  const sample = async (opts) => { const page = await browser.newPage({ reducedMotion: "reduce", ...opts }); page.setDefaultTimeout(8000); page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) asked.push(r.url()); }); await page.goto(PAGE); await page.click("text=Look around with a sample"); await page.waitForTimeout(150); return page; };
  /* Every page is a tab that's always in view, on a phone too. */
  const to = async (page, t) => { await page.click(`[data-tab=${t}]`); await page.waitForTimeout(150); };
  const phone = { width: 390, height: 844 }, desktop = { width: 1280, height: 900 };

  /* The widths phones come in, where a line breaks somewhere else each time. */
  const narrow = async (page, name) => { const all = []; for (const width of [320, 344, 360, 375, 412, 430]) { await page.setViewportSize({ width, height: phone.height }); all.push(...await page.evaluate(STRAY)); } await page.setViewportSize(phone); ok(`${name}: no line starts with a full stop at any phone width`, !all.length, all.slice(0, 6)); };

  const look = async (size, theme) => {
    const page = await sample({ viewport: size, colorScheme: theme }), where = (size === phone ? "phone" : "desktop") + ", " + theme;
    const move = await page.evaluate(() => { const card = document.querySelector("#next"), within = (el) => el && el.getBoundingClientRect().bottom <= innerHeight; return card && { title: within(document.querySelector("#next-title")), button: within(card.querySelector("button.btn")), top: Math.round(card.getBoundingClientRect().top) }; });
    ok(`${where}: the next move shows without scrolling`, move && move.title && move.button, move);
    for (const t of TABS) {
      await to(page, t);
      const m = await page.evaluate(() => ({ tall: document.documentElement.scrollHeight / innerHeight, wide: document.documentElement.scrollWidth - innerWidth }));
      ok(`${where}: ${t} is short enough`, m.tall <= (size === phone ? 3 : 2), Number(m.tall.toFixed(2))); ok(`${where}: ${t} fits across`, m.wide <= 0, m.wide);
      const f = await page.evaluate(FAULTS); for (const k of Object.keys(f)) ok(`${where}: ${t} ${k}`, !f[k].length, [...new Set(f[k])].slice(0, 8));
      if (theme === "light") { const many = await presses(page); ok(`${where}: ${t} offers few enough things to press at once`, many <= PRESS[t], many); }
      ok(`${where}: ${t} has no table`, !(await page.locator("main table, main dl").count())); const mixed = await plain(page); ok(`${where}: ${t} keeps white for what can be pressed`, !mixed.length, mixed);
      if (size === phone && theme === "light") await narrow(page, `${where}: ${t}`);
      if (theme === "light") { const said = await words(page), loose = await unboxed(page); ok(`${where}: ${t} keeps to its words`, said <= WORDS[t], said); ok(`${where}: ${t} has a labeled box for all that's typed`, !loose.length, loose); const odd = await shapes(page); ok(`${where}: ${t} keeps to the three shapes`, !odd.length, odd); const out = await spill(page); ok(`${where}: ${t} keeps its words inside its boxes`, !out.length, out); }
      // Numbers being tried look different, so they're read again with every slider moved.
      if (t === "retirement") {
        await unfold(page); const sliders = page.locator("#controls input[type=range]"), all = await sliders.count(); for (let i = 0; i < all; i++) await sliders.nth(i).press("ArrowRight"); await page.mouse.move(0, 0); await page.waitForTimeout(250);
        const on = await page.locator("main .n-on").count(), g = await page.evaluate(FAULTS); ok(`${where}: retirement marks each number being tried`, all >= 5 && on >= all, { all, on }); for (const k of Object.keys(g)) ok(`${where}: retirement, trying changes, ${k}`, !g[k].length, [...new Set(g[k])].slice(0, 8));
        await page.locator("#tried button", { hasText: "Clear" }).click(); await page.waitForTimeout(100);
      }
      // The parts behind "Also here" are held to the same, each opened from its page.
      const parts = (await page.locator("main .also button").allInnerTexts()).map((x) => x.split("\n")[0]).filter((x) => !SKIP.test(x));
      for (const x of parts) {
        await to(page, t); await unfold(page); await page.locator("main .also button", { hasText: x }).first().click(); await page.waitForTimeout(150); if ((await page.locator("dialog[open]").count()) || !(await page.locator("main .back").count())) { await page.keyboard.press("Escape"); continue; }
        const name = `${where}: ${t}, ${x.toLowerCase()}`, long = await page.evaluate(() => document.documentElement.scrollHeight / innerHeight); ok(`${name} is short enough`, long <= (size === phone ? 3 : 2), Number(long.toFixed(2))); if (theme === "light") { const said = await words(page), loose = await unboxed(page); ok(`${name} keeps to its words`, said <= (LONGER[x.toLowerCase()] || PART), said); ok(`${name} has a labeled box for all that's typed`, !loose.length, loose); const out = await spill(page); ok(`${name} keeps its words inside its boxes`, !out.length, out); } await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; })); const size2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), g = await page.evaluate(FAULTS); ok(`${name} fits across`, size2 <= 0, size2); const odd = await shapes(page), mixed = await plain(page); ok(`${name} keeps to the three shapes`, !odd.length, odd); ok(`${name} keeps white for what can be pressed`, !mixed.length, mixed); for (const k of Object.keys(g)) ok(`${name}: ${k}`, !g[k].length, [...new Set(g[k])].slice(0, 8));
      }
    }
    await page.close();
  };

  /* A couple with ten debts and six old accounts still gets pages that can be read in one go. */
  const crowd = async (size) => {
    const x = JSON.parse(require("fs").readFileSync(join(__dirname, "saves/v22-save.json"), "utf8")), debt = (name, balance, apr, i) => ({ id: "q" + i, name, balance, apr, minPayment: 60 }), where = (size === phone ? "phone" : "desktop") + ", a crowded household";
    x.data.debts = [["Visa", 4200, 24.99], ["Mastercard", 1800, 21.5], ["Store card", 640, 29.99], ["Car", 14200, 6.4], ["Partner car", 9100, 7.1], ["Federal loan", 23000, 5.5], ["Private loan", 11000, 9.25], ["Medical bill", 1300, 4], ["Personal loan", 6400, 11.9], ["Family loan", 5000, 2]].map((d, i) => debt(...d, i));
    x.data.extraAccounts = ["Acme", "Globex", "Initech", "Old 401(k)", "Fidelity", ""].map((label, i) => ({ id: "x" + i, label, type: i > 3 ? "trad_ira" : "k401", owner: i % 2 ? "partner" : "you", balance: 9000 + i * 7000, feePct: 0 }));
    const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }); await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [x.key, JSON.stringify(x.data)]); await page.goto(PAGE); await page.waitForTimeout(400);
    for (const t of TABS) { await to(page, t); const long = await page.evaluate(() => document.documentElement.scrollHeight / innerHeight); ok(`${where}: ${t} is short enough`, long <= (size === phone ? 3 : 2), Number(long.toFixed(2))); const out = await spill(page); ok(`${where}: ${t} keeps its words inside its boxes`, !out.length, out); if (size === phone) await narrow(page, `${where}: ${t}`); if (/overview|accounts/.test(t)) { const f = await page.evaluate(FAULTS); for (const k of ["names", "targets"]) ok(`${where}: ${t} ${k}`, !f[k].length, [...new Set(f[k])].slice(0, 8)); } }
    if (size === phone) {
      await to(page, "accounts"); await page.locator("main button", { hasText: ", edit cash" }).click(); await page.waitForTimeout(200); const groups = page.locator("dialog .groups button"), all = await groups.count(); ok(`${where}: the form has its five groups, and room between them`, all === 5 && (await groups.evaluateAll((x) => { const r = x.map((y) => y.getBoundingClientRect()); return r.every((a, i) => !i || a.height >= 30 && (a.top >= r[i - 1].bottom || a.left - r[i - 1].right >= 1.5)); })), all);
      for (let i = 0; i < all; i++) { await groups.nth(i).click(); await page.waitForTimeout(80); await page.evaluate(() => document.querySelectorAll("dialog details").forEach((d) => { d.open = true; })); await narrow(page, `${where}: the form, ${(await groups.nth(i).innerText()).toLowerCase()}`); }
      await page.keyboard.press("Escape");
    }
    ok(`${where}: every debt is named`, (await to(page, "goals"), await page.locator("#debts").innerText().then((said) => x.data.debts.every((d) => said.toLowerCase().includes(d.name.toLowerCase()))))); await page.close();
  };

  /* Setup, screen by screen and with everything someone could add: boxes with names, and few words. */
  const setup = async (size) => {
    const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }), where = size === phone ? "phone" : "desktop"; page.setDefaultTimeout(8000); await page.goto(PAGE); await page.click("text=Set up with my numbers");
    for (let i = 1; i <= 5; i++) {
      await page.waitForTimeout(100); const said = await words(page, ".first"); ok(`${where}: setup ${i} of 5 keeps to its words`, said <= 65, said);
      if (i === 2) { await page.getByLabel("Plan type").selectOption("401k"); await page.click("text=More match steps, or a cap"); }
      for (let k = 0; k < 14 && (await page.locator(".adds .add").count()) > (i === 3 ? 5 : 0) - (i === 3 && k < 2 ? 6 : 0); k++) await page.locator(".adds .add").first().click();
      await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      const loose = await page.evaluate(() => [...document.querySelectorAll(".first input:not([type=checkbox], [type=file]), .first select")].filter((x) => x.getClientRects().length).filter((x) => { const n = x.closest(".cell") && x.closest(".cell").querySelector(".cell-l"); return !(n && n.innerText.trim()); }).map((x) => x.getAttribute("aria-label"))), wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const over = await page.evaluate(() => [...document.querySelectorAll(".first .cell")].filter((x) => [...x.querySelectorAll("*")].some((y) => y.getClientRects().length && !y.matches(".sr-only, .sign, .pick-list, .pick-list *") && y.getBoundingClientRect().right > x.getBoundingClientRect().right + 1)).map((x) => x.innerText.replace(/\n/g, " ")));
      ok(`${where}: setup ${i} of 5 has a labeled box for everything`, !loose.length, loose); ok(`${where}: setup ${i} of 5 fits, boxes and all`, wide <= 0 && !over.length, [wide, over]);
      const cut = await spill(page), odd = await shapes(page); ok(`${where}: setup ${i} of 5 keeps its words inside its boxes`, !cut.length, cut); ok(`${where}: setup ${i} of 5 keeps to the three shapes`, !odd.length, odd);
      await page.click(".btn-primary");
    }
    await page.close();
  };

  /* Every step on Plan, opened one at a time, for the sample and for households with odd numbers: short enough to read, and as clear as the pages. */
  const steps = async (size, lists) => {
    const homes = require("./households.cjs").list;
    for (const h of lists) {
      const page = h === "sample" ? await sample({ viewport: size }) : await browser.newPage({ viewport: size, reducedMotion: "reduce" }); if (h !== "sample") { await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify({ onboarded: true, ...homes[h] })); await page.goto(PAGE); await page.waitForTimeout(300); }
      const where = `${size === phone ? "phone" : "desktop"}, ${h === "sample" ? h : "household " + h}`, open = page.locator("main .acts button", { hasText: "Show me how" }).or(page.locator("main .steps button")).or(page.locator("main .also", { hasText: /^(Paperwork|Under way)/ }).locator("button")).or(page.locator("main .also details", { hasText: /^\d+ steps? of paperwork/ }).locator("button")); await to(page, "plan"); const all = await open.count(); let seen = 0;
      for (let i = 0; i < all; i++) {
        await to(page, "plan"); await unfold(page); await open.nth(i).click(); await page.waitForTimeout(80); const id = await page.evaluate(() => (document.querySelector("main [id^=step-]") || {}).id); if (!id) { await page.keyboard.press("Escape"); continue; } seen++;
        const said = await words(page), most = STEPS[id.slice(5)] || STEP, name = `${where}: ${id.slice(5)}, opened,`; ok(`${name} keeps to its words`, said <= most, said); const out = await spill(page), loose = await unboxed(page), across = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${name} fits`, !out.length && !loose.length && across <= 0, [out, loose, across]);
        await page.evaluate(() => document.querySelectorAll("main details").forEach((d) => { d.open = true; })); const mixed = await plain(page); ok(`${name} keeps white for what can be pressed`, !mixed.length, mixed); const odd = await shapes(page), more = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${name} keeps to the three shapes`, !odd.length, odd); ok(`${name} fits across with its math open`, more <= 0, more); ok(`${name} can be asked about`, (await page.locator("main button", { hasText: "Ask Pebble about it" }).count()) === 1);
        if (h === "sample") { const f = await page.evaluate(FAULTS); for (const k of Object.keys(f)) ok(`${name} ${k}`, !f[k].length, [...new Set(f[k])].slice(0, 8)); }
      }
      ok(`${where}: its steps open`, seen >= 3, seen); await page.close();
    }
  };

  /* The first screen, the windows and Pebble, which no page above opens. */
  const windows = async (size) => {
    const alone = async (name, wait, addr, before) => { const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }); page.setDefaultTimeout(8000); if (before) await before(page); await page.goto(addr); await page.waitForSelector(wait); const odd = await shapes(page), across = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${size === phone ? "phone" : "desktop"}: ${name} keeps to the three shapes`, !odd.length && across <= 0, [odd, across]); await page.close(); };
    await alone("the demo's bar", ".demo-says", PAGE + "#demo");
    await alone("the new year's note", ".note", PAGE, async (page) => { await page.clock.install({ time: new Date("2027-01-02T09:00:00") }); await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify({ onboarded: true, _updatedAt: Date.parse("2026-12-31T19:00:00"), profile: { income: 90000, age: 40, retireAge: 65, cash: 30000, essentialMonthly: 2500, totalMonthly: 4000, filingStatus: "single", stateCode: "OH", goalAnnualSpend: 48000, planType: "none", taxYear: 2026 } })); });
    const where = size === phone ? "phone" : "desktop", first = await browser.newPage({ viewport: size, reducedMotion: "reduce" }), hold = async (page, name) => { await page.waitForTimeout(150); await page.evaluate(() => document.querySelectorAll("dialog details, .peb-drawer details").forEach((d) => { d.open = true; })); const odd = await shapes(page), out = await spill(page); ok(`${where}: ${name} keeps to the three shapes`, !odd.length, odd); ok(`${where}: ${name} keeps its words inside its boxes`, !out.length, out); };
    await first.goto(PAGE); await hold(first, "the first screen"); await first.close();
    const page = await sample({ viewport: size }), menu = async (x) => { await page.click("header >> text=Menu"); await page.locator('[role="menu"] button', { hasText: x }).click(); };
    for (const x of ["Settings", "The sample's numbers", "Backup and restore", "Password lock", "Live prices", "Watch the demo", "Sources and limits"]) { await menu(x); await hold(page, x.toLowerCase()); await page.keyboard.press("Escape"); await page.waitForTimeout(80); }
    await to(page, "overview"); await page.locator("main .also button", { hasText: "check-in" }).click(); await hold(page, "the check-in"); await page.keyboard.press("Escape");
    await to(page, "finder"); await page.locator(".plan-list button").first().click(); await hold(page, "a plan in the finder"); await page.locator("main .acts button", { hasText: "Copy and edit" }).click(); await hold(page, "a plan's form"); await page.keyboard.press("Escape");
    await page.click("header >> text=Ask Pebble"); await hold(page, "Pebble");
    for (const q of ["What should I do next?", "What if I retire at 60?"]) { await page.getByPlaceholder("Ask, or try a change").fill(q); await page.keyboard.press("Enter"); await page.waitForTimeout(500); await hold(page, `Pebble on "${q}"`); }
    await page.close();
  };

  /* Every large figure opens its working, and the lines that make a sum add up to it. */
  const working = async () => {
    const page = await sample({ viewport: desktop });
    for (const [t, least] of [["overview", 5], ["taxes", 4], ["retirement", 5]]) {
      await to(page, t); const tiles = page.locator("main button[aria-haspopup=dialog]", { hasText: ", how it's worked out" }), count = await tiles.count(); ok(`${t}: its figures open`, count >= least, count);
      const flat = await page.evaluate(() => [...document.querySelectorAll("main h1 .n, main .key-n .n")].filter((x) => /\$/.test(x.textContent) && !x.closest("button")).map((x) => x.textContent)); ok(`${t}: no headline figure without its working`, !flat.length, flat);
      for (let i = 0; i < count; i++) { await tiles.nth(i).click(); await page.waitForTimeout(60); const words = await page.locator("dialog").innerText(); ok(`${t} figure ${i + 1} explains itself`, words.length > 80 && !/NaN|undefined/.test(words), words.slice(0, 120)); await page.keyboard.press("Escape"); await page.waitForTimeout(40); }
    }
    await page.close();
  };

  /* The rule since Dec 31: all eight tabs are in view at every width, wherever the page is scrolled to, with Pebble open or not, and none is in the menu. */
  const tabs = async () => {
    const page = await sample({ viewport: desktop }), out = (h) => page.evaluate((h) => [...document.querySelectorAll("[data-tab]")].filter((x) => { const r = x.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(x); const w = t.getBoundingClientRect(); return !r.width || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > h || w.left < r.left || w.right > r.right || document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest("[data-tab]") !== x; }).map((x) => x.textContent), h);
    ok("there are eight tabs", (await page.locator("[data-tab]").count()) === 8);
    for (const width of [320, 344, 360, 390, 430, 560, 700, 779, 800, 900, 1024, 1130, 1145, 1199, 1200, 1280, 1600]) {
      await page.setViewportSize({ width, height: 844 }); const all = [], off = [];
      for (const t of ["overview", "accounts", "retirement", "goals"]) { await to(page, t); for (const y of [0, 300, 99999]) { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(30); all.push(...(await out(170)).map((x) => `${x} on ${t} at ${y}`)); } off.push(...(await page.evaluate(() => [...document.querySelectorAll("button, input, select")].filter((x) => x.getBoundingClientRect().right > innerWidth - 8 && x.checkVisibility()).map((x) => x.innerText || x.ariaLabel))).map((x) => `${x} on ${t}`)); }
      ok(`${width} wide: every tab stays in view`, !all.length, all.slice(0, 6)); ok(`${width} wide: nothing to press runs off the side`, !off.length, off.slice(0, 6));
      if (width >= 1200) { await page.click("header >> text=Ask Pebble"); await page.waitForTimeout(100); const beside = await out(170); ok(`${width} wide, with Pebble: every tab stays in view`, !beside.length, beside); await page.click("header >> text=Ask Pebble"); }
    }
    await page.evaluate(() => scrollTo(0, 0)); await page.click("header >> text=Menu"); const items = await page.locator('[role="menu"] button').allInnerTexts(); ok("the menu lists no pages", !items.some((x) => /^(Overview|Plan|Accounts|401|Taxes|Investing|Retirement|Goals)/.test(x)), items); await page.close();
  };

  /* The rule since Dec 31: icons have one color, that of the words beside or under them, and a name that's always there. They're on the tabs, the boxes
     for what someone has and owes on Accounts, and "Ask Pebble", and nowhere else. */
  const icons = async (size, theme) => {
    const debts = [["d1", "Visa", 4200], ["d2", "Home Depot card", 900], ["d3", "Mortgage", 210000], ["d4", "Loan on the cabin", 30000], ["d5", "Car loan", 9000], ["d6", "Student loan", 12000], ["d7", "Medical bill", 800], ["d8", "", 500]].map(([id, name, balance]) => ({ id, name, balance, apr: 5, minPayment: 60 })), extraAccounts = [["x1", "k401", "Acme"], ["x2", "roth_ira", ""], ["x3", "trad_ira", "Fidelity"]].map(([id, type, label]) => ({ id, type, label, owner: "you", balance: 9000 }));
    const save = { ...mix([["VTI", 700]], { filingStatus: "mfj", partnerAge: 50, partnerIncome: 60000, partnerPlanType: "403b", partnerK401Balance: 52000, partnerIraRothBalance: 8000, partnerIraBalance: 7000, partnerHsaBalance: 3000, k401Balance: 90000, k457Balance: 5000, iraRothBalance: 20000, iraBalance: 9000, hsaType: "family", hsaBalance: 6000, homeValue: 400000, vehicleValue: 15000, mortgageDebtId: "d4" }), debts, extraAccounts, theme };
    const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }), where = `icons, ${size === phone ? "phone" : "desktop"}, ${theme}`; await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify(save)); await page.goto(PAGE); await page.waitForTimeout(300);
    const read = () => page.evaluate(() => {
      const seen = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, out = { faults: [], main: [] };
      const inked = (icon) => [...icon.querySelectorAll("*")].filter((x) => !x.closest(".ic-face") && x.tagName !== "g").flatMap((x) => { const c = getComputedStyle(x); return [c.fill, c.stroke].filter((v) => v !== "none"); });
      const named = (x) => { const walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT), range = document.createRange(); for (let t = walk.nextNode(); t; t = walk.nextNode()) { if (!t.data.trim() || t.parentElement.closest(".sr-only")) continue; range.selectNodeContents(t); const r = range.getClientRects()[0]; if (r && r.width > 4) return r; } return null; };
      for (const icon of [...document.querySelectorAll(".ic")].filter(seen)) {
        const box = icon.closest("button"), words = box && named(icon.closest(".cell-l") || box), at = icon.getBoundingClientRect(), say = (what) => out.faults.push(`${what}: ${box ? box.innerText.replace(/\s+/g, " ").slice(0, 40) : "nothing around it"}`);
        if (!words) { say("no name"); continue; }
        if (icon.closest(".tabs") ? words.top < at.bottom - 2 || Math.abs((words.left + words.right) / 2 - (at.left + at.right) / 2) > 2 : words.left < at.right || words.top > at.bottom || words.bottom < at.top) say("the name isn't beside or under it");
        const color = getComputedStyle(icon.parentElement).color, odd = inked(icon).filter((c) => c !== color); if (odd.length || !inked(icon).length) say(`${odd[0]} and not ${color}`);
        if (icon.getAttribute("aria-hidden") !== "true") say("read out");
        if (icon.closest("main")) out.main.push(box.id || box.innerText.slice(0, 30));
      }
      out.tabs = [...document.querySelectorAll("[data-tab]")].filter((x) => x.querySelectorAll(".ic").length !== 1 || !seen(x.querySelector(".ic"))).map((x) => x.dataset.tab); out.pebble = document.querySelectorAll(".tools .ic").length;
      return out;
    });
    for (const t of TABS) {
      await to(page, t); await unfold(page); const now = await read(); ok(`${where}: ${t} has one color and a name for each`, !now.faults.length, now.faults.slice(0, 6)); ok(`${where}: ${t} has one on each tab and on Ask Pebble`, !now.tabs.length && now.pebble === 1, [now.tabs, now.pebble]);
      if (t !== "accounts") { ok(`${where}: ${t} has none of its own`, !now.main.length, now.main.slice(0, 6)); continue; }
      const kinds = await page.evaluate(() => [...document.querySelectorAll("main section")].filter((x) => x.querySelector(":scope > .boxes")).flatMap((x) => [...x.querySelectorAll(".shown")].map((y) => [x.querySelector("h2").innerText, y.id, y.querySelector(".ic") && y.querySelector(".ic").getBoundingClientRect().width > 12 ? y.querySelector(".ic-line").getAttribute("d") : ""]))), lines = Object.fromEntries(kinds.map(([, id, d]) => [id, d]));
      const held = kinds.filter(([group]) => group !== "About you"); ok(`${where}: every account and debt has one`, held.length >= 23 && held.every(([, , d]) => d), held.filter(([, , d]) => !d).concat(held.length)); ok(`${where}: about you has none`, kinds.length > held.length && kinds.filter(([group]) => group === "About you").every(([, , d]) => !d));
      const alike = [["your-plan", "their-plan", "your-457", "x-x1"], ["your-roth", "your-ira", "their-roth", "their-ira", "x-x2", "x-x3"], ["your-hsa", "their-hsa"], ["cash"], ["brokerage-now"], ["home", "debt-d3", "debt-d4"], ["vehicles", "debt-d5"], ["debt-d1", "debt-d2"], ["debt-d6"], ["debt-d7", "debt-d8"]].map((all) => [...new Set(all.map((id) => lines[id]))]); ok(`${where}: one kind, one icon`, alike.every((x) => x.length === 1 && x[0]) && new Set(alike.flat()).size === alike.length, alike.map((x) => x.length));
    }
    await page.close();
  };

  /* Every page and the parts behind it, from a small phone to a wide screen, for mixes and balances of very different sizes. The sample's names all fit on its bars, so it hides what happens when they don't. */
  const reads = async (name, save) => {
    const page = save ? await browser.newPage({ viewport: desktop, reducedMotion: "reduce" }) : await sample({ viewport: desktop }), widths = [320, 390, 660, 900, 1200, 1536, 1920]; if (save) { await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify(save)); await page.goto(PAGE); await page.waitForTimeout(300); }
    const look = async (at) => { const all = []; for (const width of widths) { await page.setViewportSize({ width, height: 6000 }); await page.waitForTimeout(70); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); all.push(...(await covered(page)).map((x) => `${width} wide, ${x}`)); } await page.setViewportSize(desktop); ok(`${name}: every word on ${at} can be read`, !all.length, all.slice(0, 6)); };
    for (const t of TABS) {
      await to(page, t); await unfold(page); await look(t);
      for (const x of (await page.locator("main .also button").allInnerTexts()).map((x) => x.split("\n")[0]).filter((x) => x && !SKIP.test(x))) { await to(page, t); await unfold(page); await page.locator("main .also button", { hasText: x }).first().click(); await page.waitForTimeout(100); await look(`${t}, ${x.toLowerCase()}`); await page.keyboard.press("Escape"); }
    }
    await page.close();
  };
  const mix = (list, more) => ({ onboarded: true, answered: null, _updatedAt: 1000, debts: [], holdings: list.map(([symbol, shares], i) => ({ id: "h" + i, symbol, shares, price: 100, account: "brokerage" })), profile: { income: 120000, age: 55, retireAge: 65, cash: 40000, filingStatus: "single", stateCode: "VA", planType: "401k", k401DeferralPct: 6, essentialMonthly: 3500, totalMonthly: 5000, goalAnnualSpend: 60000, ssBenefitAt67: 2600, ssClaimAge: 67, ...more } });
  const RETIRED = mix([["VTI", 2000], ["BND", 3000]], { income: 0, age: 70, retireAge: 66, planType: "none", iraBalance: 600000, k401DeferralPct: 0 });

  /* A small laptop's window, with the sample, a household further along, someone retired and one just starting. */
  const room = async (name, save) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 650 }, reducedMotion: "reduce" }); if (save) await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify(save)); await page.goto(PAGE); if (!save) await page.click("text=Look around with a sample"); await page.waitForTimeout(300);
    for (const t of TABS) { await to(page, t); await page.waitForTimeout(100); const { empty, tall } = await lopsided(page); ok(`a small laptop, ${name}: ${t} doesn't take much scrolling`, tall <= LONG, Number(tall.toFixed(2))); ok(`a small laptop, ${name}: ${t} uses its right side`, tall <= 1.5 || empty <= EMPTY, Number(empty.toFixed(2))); }
    await to(page, "retirement"); const run = await page.evaluate(() => { const svg = document.querySelector("main .chart svg"), word = svg && [...svg.querySelectorAll("text")].find((x) => /when you stop/.test(x.textContent)), line = svg && [...svg.querySelectorAll("path.draws")].pop(); if (!word) return null; const b = word.getBBox(), end = line.getTotalLength(); for (let i = 0; i <= 600; i++) { const p = line.getPointAtLength(end * i / 600); if (p.x > b.x && p.x < b.x + b.width && p.y > b.y + 3 && p.y < b.y + b.height - 3) return word.textContent + " is crossed"; } return ""; });
    ok(`a small laptop, ${name}: the chart's line stays off its label`, !run, run);
    await page.close();
  };
  /* The words on a chart: no line runs through them, none sits on another, and none is cut off at the side. Overview's graph and Retirement's, with each crash. */
  const drawn = async (name, size, save) => {
    const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }); if (save) await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify(save)); await page.goto(PAGE); if (!save) await page.click("text=Look around with a sample"); await page.waitForTimeout(300); const where = `${size.width} wide, ${name}`;
    const look = (at) => page.evaluate(() => { const svg = document.querySelector("main .chart svg"); if (!svg) return ["no chart"]; const W = Number(svg.getAttribute("viewBox").split(" ")[2]), odd = [], words = [...svg.querySelectorAll("text")].map((x) => ({ says: x.textContent, b: x.getBBox(), axis: /^(Age )?\d+$/.test(x.textContent) && x.getAttribute("font-weight") !== "600" })), lines = [...svg.querySelectorAll("path")].filter((x) => x.getAttribute("stroke")).map((x) => { const end = x.getTotalLength(); return Array.from({ length: 801 }, (_, i) => x.getPointAtLength((end * i) / 800)); });
      words.forEach(({ says, b, axis }, i) => { if (b.x < -1 || b.x + b.width > W + 1) odd.push(`"${says}" is cut off`); if (words.some((o, k) => k > i && o.b.x < b.x + b.width && o.b.x + o.b.width > b.x && o.b.y + 3 < b.y + b.height - 3 && o.b.y + o.b.height - 3 > b.y + 3)) odd.push(`"${says}" is on another`); if (!axis && lines.some((l) => l.some((p) => p.x > b.x && p.x < b.x + b.width && p.y > b.y + 4 && p.y < b.y + b.height - 4))) odd.push(`a line runs through "${says}"`); }); return odd; }).then((odd) => ok(`${where}: the words on ${at} are clear`, !odd.length, odd));
    await to(page, "overview"); await page.waitForTimeout(100); if (await page.locator("main .chart").count()) await look("Overview's graph"); await to(page, "retirement"); const group = page.getByRole("group", { name: "A crash like 2008" }).getByRole("button"); for (let i = 0; i < (await group.count()); i++) { await group.nth(i).click(); await page.waitForTimeout(120); await look(`Retirement's chart, ${(await group.nth(i).innerText()).toLowerCase()}`); } await page.close();
  };
  /* Boxes that sit together look like one set: the same corner, their words as far in from the edge, and an edge that's part of the box, so they line up with what's over and under them.
     And where a page has two sides, both start level, by the top of the letters or of the box. Overview's end level too, since its chart takes the height that's left,
     and on both Overview and Retirement the boxes under the right side start and end exactly where that side does, however many figures there are. */
  const level = async (name, size, save) => {
    const page = await browser.newPage({ viewport: size, reducedMotion: "reduce" }); if (save) await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify(save)); await page.goto(PAGE); if (!save) await page.click("text=Look around with a sample"); await page.waitForTimeout(300);
    let boxes = 0; const where = `${size.width} wide, ${name}`;
    for (const t of TABS) { await to(page, t); await page.waitForTimeout(80);
      const { odd, n } = await page.evaluate(() => { const odd = [], css = getComputedStyle(document.documentElement), corner = parseFloat(css.getPropertyValue("--box")), inset = parseFloat(css.getPropertyValue("--in")); let n = 0;
        for (const x of document.querySelectorAll("main :is(.card, .rows, .also .row, .cell, .fig, .plan-list button, .opts button, .add)")) { const c = getComputedStyle(x), r = x.getBoundingClientRect(); if (r.width < 60 || c.borderTopWidth === "0px" || c.borderTopColor === "rgba(0, 0, 0, 0)" || c.borderLeftWidth === "0px" || x.closest(".ride")) continue; n++; const called = `${String(x.className).split(" ")[0] || x.tagName} "${x.innerText.trim().slice(0, 20)}"`;
          if (!(Math.abs(parseFloat(c.borderTopLeftRadius) - corner) <= .1)) odd.push(`${called} has a corner of ${c.borderTopLeftRadius}`); if (/\b0px 0px 0px 1(\.5)?px/.test(c.boxShadow)) odd.push(`${called} has its edge drawn outside it`);
          let left = Infinity; const walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT), range = document.createRange(); while (walk.nextNode()) { const at = walk.currentNode, up = at.parentElement; if (!at.data.trim() || up.closest(".sr-only, option, .step-n, svg, .cell-seg") || getComputedStyle(up).position === "absolute") continue; range.selectNodeContents(at); const b = range.getBoundingClientRect(); if (b.width > 1 && b.height > 1) left = Math.min(left, b.left); }
          if (left < Infinity && !x.querySelector(".cell-l .ic, .step-n") && !x.matches(".add") && !(Math.abs(left - r.left - inset) <= 1.1)) odd.push(`${called} starts its words ${(left - r.left).toFixed(1)} in`); }
        return { odd, n }; }); boxes += n; ok(`${where}: ${t}'s boxes are one set`, !odd.length, odd.slice(0, 5)); }
    if (size.width >= 1000) { const sides = async (t) => { await to(page, t); await page.waitForTimeout(80); return page.evaluate(() => {
      const ink = (el) => { if (!el) return null; const c = getComputedStyle(el), g = document.createElement("canvas").getContext("2d"); g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; const m = g.measureText("N"), range = document.createRange(); range.selectNodeContents(el); const all = range.getClientRects(), base = (b) => b.top + (b.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent; return { left: all[0].left, top: base(all[0]) - m.actualBoundingBoxAscent, bottom: base(all[all.length - 1]) + g.measureText("yp").actualBoundingBoxDescent }; }, at = (sel) => { const x = document.querySelector(sel); return x && x.getBoundingClientRect(); };
      return { label: ink(document.querySelector("main .key-l")), says: ink(document.querySelector("main .hero .chart-says")), card: at("main .card"), dates: at("main .dates .rows"), then: ink(document.querySelector("main .todo-then > .h3")), tries: ink(document.querySelector("main #controls > .h2")) }; }); }, near = (a, b, by) => Math.abs(a - b) <= by;
      const over = await sides("overview"); if (over.card && over.label && over.card.left > 500) { ok(`${where}: Overview's two sides start level`, near(over.label.top, over.card.top, 2), [over.label.top, over.card.top]); if (over.dates && over.says) ok(`${where}: and end level`, over.says.bottom <= over.dates.bottom + 1 ? near(over.says.bottom, over.dates.bottom, 4) : over.dates.bottom < over.says.bottom && (await page.locator("main .hero .chart").evaluate((x) => x.clientHeight)) <= 177, [over.says.bottom, over.dates.bottom]); }
      const stands = async (t, side, row) => { const { odd, under } = await page.evaluate(([side, row]) => { const at = (x) => x.getBoundingClientRect(), all = (sel) => [...document.querySelectorAll(sel)], near = (a, b) => Math.abs(a - b) <= .6, parts = all(side), edge = at(parts[0]), page = at(document.querySelector(row).parentElement), odd = []; let under = 0;
        for (const x of parts) if (!near(at(x).left, edge.left) || !near(at(x).right, page.right)) odd.push(`"${x.innerText.slice(0, 20)}" isn't as wide as the right side`);
        for (const x of all(`${row} > *, main .also:not(.dates) .rows > *`)) { const r = at(x); if (near(r.left, edge.left) && near(r.right, edge.right)) under++; else if (r.right > edge.left + .6 && !(near(r.left, page.left) && near(r.right, page.right))) odd.push(`"${x.innerText.slice(0, 20)}" runs ${r.left.toFixed(1)} to ${r.right.toFixed(1)}, under ${edge.left.toFixed(1)} to ${edge.right.toFixed(1)}`); }
        return { odd, under }; }, [side, row]); ok(`${where}: what's under ${t}'s right side lines up with it`, !odd.length && under > 0, [odd, under]); };
      if (over.card && over.label && over.card.left > 500) { await to(page, "overview"); await page.waitForTimeout(80); await stands("Overview", "main .beside-it :is(.card, .rows)", "main .hero > .figs"); }
      const plan = await sides("plan"); if (plan.card && plan.then) ok(`${where}: Plan's two sides start level`, near(plan.then.top, plan.card.top, 2), [plan.then.top, plan.card.top]);
      const retire = await sides("retirement"); if (retire.label && retire.tries && retire.tries.left > retire.label.left + 200) { ok(`${where}: Retirement's two sides start level`, near(retire.label.top, retire.tries.top, 3), [retire.label.top, retire.tries.top]); await stands("Retirement", "main #controls > :is(.boxes, .rows)", "main .lab > .figs"); } }
    ok(`${where}: there were boxes to look at`, boxes > 40, boxes); await page.close();
  };
  /* Dark mode, with everything that can open over a page opened, from the computer's own setting and from Cairn's. And by day, when none of it is dark. */
  const night = async (size, how) => {
    const day = how === "day", where = `${size === phone ? "phone" : "desktop"}, ${day ? "by day" : `dark by ${how}`}`, open = { viewport: size, colorScheme: how === "the computer" ? "dark" : "light", reducedMotion: "reduce" };
    const dark = async (page, name) => { await page.waitForTimeout(120); const odd = await (day ? murky : light)(page); ok(`${where}: ${name} has no ${day ? "dark" : "light"} patch`, !odd.length, odd.slice(0, 5)); const f = await page.evaluate(FAULTS); ok(`${where}: ${name} can be read`, !f.contrast.length, [...new Set(f.contrast)].slice(0, 5)); };
    const page = await sample(open), shut = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(60); }, menu = async (x) => { await page.click("header >> text=Menu"); await page.locator('[role="menu"] button', { hasText: x }).click(); };
    if (how === "Cairn") await menu("Use dark colors");
    await page.click("header >> text=Menu"); await dark(page, "the menu"); await shut();
    let seen = 0, labels = 0;
    for (const t of TABS) {
      await to(page, t); await unfold(page); const tiles = page.locator("main button[aria-haspopup=dialog]", { hasText: ", how it's worked out" }), count = await tiles.count();
      for (let i = 0; i < count; i++) { await tiles.nth(i).click(); await dark(page, `${t} figure ${i + 1}'s working`); seen += await page.locator("dialog.win-pop[open]").count(); await shut(); }
      const marks = page.locator("main :is(.pieces button, .chart svg)"), all = await marks.count();
      for (let i = 0; i < all; i++) { await marks.nth(i).scrollIntoViewIfNeeded(); await marks.nth(i).hover(); const label = await page.locator("main :is(.tag, .readout)").count(); labels += label; if (label) await dark(page, `${t} label ${i + 1}`); await page.mouse.move(0, 0); }
    }
    ok(`${where}: the figures' windows and the charts' labels opened`, seen >= 12 && labels >= 4, [seen, labels]);
    for (const x of ["Settings", "The sample's numbers", "Backup and restore", "Password lock", "Live prices", "Sources and limits"]) { await menu(x); await dark(page, x.toLowerCase()); await shut(); }
    await to(page, "overview"); await page.locator("main .also button", { hasText: "check-in" }).click(); await dark(page, "the check-in"); await shut();
    await to(page, "finder"); await page.locator(".plan-list button").first().click(); await page.locator("main .acts button", { hasText: "Copy and edit" }).click(); await dark(page, "a plan's form"); await shut();
    await page.click("header >> text=Ask Pebble"); await page.getByPlaceholder("Ask, or try a change").fill("What if I retire at 60?"); await page.keyboard.press("Enter"); await page.waitForTimeout(500); await dark(page, "Pebble"); await page.close();
    if (how === "Cairn") return;
    for (const [name, at, wait] of [["the first screen", PAGE, "text=Set up with my numbers"], ["the demo's bar", PAGE + "#demo", ".demo-says"], ["the first visit's guide", PAGE, ".guide-says"]]) { const guide = wait === ".guide-says", one = await browser.newPage({ ...open, guide }); await one.goto(at); if (guide) await one.click("text=Look around with a sample"); await one.waitForSelector(wait); await dark(one, name); await one.close(); }
  };

  /* The two ways Plan ends, every step put aside or every step started, and a narrow phone with long figures. */
  const ends = async () => {
    const ids = [...new Set(require("node:fs").readFileSync(join(__dirname, "../src/core/plan.js"), "utf8").match(/\bact_\w+/g))], each = (v) => Object.fromEntries(ids.map((k) => [k, v]));
    const own = (more) => JSON.stringify({ onboarded: true, answered: null, _updatedAt: 1000, holdings: [], debts: [], profile: { income: 400000, age: 50, retireAge: 60, cash: 90000, filingStatus: "mfj", stateCode: "VA", planType: "401k", k401Balance: 2600000, k401DeferralPct: 6, k401MatchRatePct: 50, k401MatchCapPct: 6, essentialMonthly: 12500, totalMonthly: 15863, goalAnnualSpend: 90000, ssBenefitAt67: 3200, ssClaimAge: 67 }, ...more });
    for (const [name, more, says] of [["every step put aside", { planSkip: each(true) }, /You're all caught up/], ["every step started", { completedActions: { ...each("started"), act_spare: undefined }, planSkip: { act_spare: true } }, /Keep going on what you've started/]]) {
      const page = await browser.newPage({ viewport: desktop, reducedMotion: "reduce" }); await page.addInitScript((v) => localStorage.setItem("cairn_save", v), own(more)); await page.goto(PAGE); await page.waitForTimeout(300);
      for (const t of ["overview", "plan"]) { await to(page, t); const now = await page.locator("main").innerText(), mixed = await plain(page); ok(`${name}: ${t} says so`, says.test(now), now.slice(0, 300)); ok(`${name}: ${t} keeps white for what can be pressed`, !mixed.length, mixed); }
      await page.close();
    }
    const page = await browser.newPage({ viewport: { width: 320, height: 760 }, reducedMotion: "reduce" }); await page.addInitScript((v) => localStorage.setItem("cairn_save", v), own({})); await page.goto(PAGE); await page.waitForTimeout(300);
    for (const t of TABS) { await to(page, t); const out = await spill(page), across = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`320 wide, long figures: ${t} fits`, !out.length && across <= 0, [out, across]); } await page.close();
  };

  /* A computer 4 times slower: from the press to the page drawn, and from leaving a box to the new figure. */
  const speed = async () => {
    const page = await sample({ viewport: phone }), cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const drawn = (act) => page.evaluate((code) => new Promise((done) => { const t = performance.now(); new Function(code)(); requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => setTimeout(() => done(performance.now() - t), 0)), 0)); }), act);
    for (const t of [...TABS.slice(1), "overview"]) { const ms = await drawn(`document.querySelector("[data-tab=${t}]").click()`); ok(`${t} opens in under half a second`, ms < 500, Math.round(ms)); console.log(`  ${t} ${Math.round(ms)} ms`); }
    await to(page, "accounts"); await page.waitForTimeout(250); await page.locator("main button", { hasText: ", edit cash" }).click(); await page.waitForTimeout(400); const box = page.locator("dialog").getByLabel("Cash", { exact: true }); await box.click(); await box.fill("22222");
    const ms = await drawn('document.activeElement.blur()'); ok("a changed number shows in under half a second", ms < 500 && (await page.evaluate(() => Cairn.state.profile.cash)) === 22222, Math.round(ms)); console.log(`  change ${Math.round(ms)} ms`);
    await page.close();
  };

  /* What a debt is called decides its icon, so names people type are tried here, near misses with them. And where there's no room, the names stand alone. */
  const called = async () => {
    const NAMES = { card: ["Visa", "Amex", "MasterCard", "Credit card", "Credit cards", "Store cards", "Apple Card", "Discover", "American Express", "Home Depot", "Home Depot card"], home: ["Mortgage", "Mortgages", "House", "Home", "Home equity loan", "HELOC"], car: ["Car loan", "Cars", "Truck", "Trucks", "Auto loan"], school: ["Student loan", "Student loans", "College", "Discover student loan"], owe: ["Motor home", "Nursing home bill", "Funeral home", "Postcard debt", "Discard pile", "Medical bill", "University hospital", "Loan from Dad", ""] };
    const debts = Object.entries(NAMES).flatMap(([kind, all]) => all.map((name, i) => ({ id: `${kind}-${i}`, name, balance: 500, apr: 5, minPayment: 20 }))), page = await browser.newPage({ viewport: desktop, reducedMotion: "reduce" }); await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify({ ...mix([["VTI", 700]], { homeValue: 400000, vehicleValue: 15000 }), debts })); await page.goto(PAGE); await page.waitForTimeout(300); await to(page, "accounts");
    const got = await page.evaluate(() => { const line = (id) => { const x = document.querySelector(`main #${id} .ic-line`); return x && x.getAttribute("d"); }; return { home: line("home"), car: line("vehicles"), all: [...document.querySelectorAll("main [id^=debt-]")].map((x) => [x.id.slice(5), line(x.id)]) }; }), first = Object.fromEntries(Object.keys(NAMES).map((k) => [k, (got.all.find(([id]) => id === k + "-0") || [])[1]]));
    const wrong = got.all.filter(([id, d]) => !d || d !== first[id.split("-")[0]]).map(([id]) => debts.find((x) => x.id === id).name); ok("icons: a debt's name gets the right one", got.all.length === debts.length && !wrong.length && first.home === got.home && first.car === got.car && new Set(Object.values(first)).size === 5, [got.all.length, wrong]);
    const drawn = (at) => page.evaluate((at) => [...document.querySelectorAll(at)].filter((x) => x.getBoundingClientRect().width > 0).length, at);
    await page.setViewportSize({ width: 640, height: 360 }); await page.waitForTimeout(150); ok("icons: a window this short has none on its tabs", (await drawn(".tabs .ic")) === 0 && (await drawn("main .ic")) > 30, await drawn(".tabs .ic"));
    await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(150); ok("icons: a phone this narrow has them on its tabs and not its boxes", (await drawn(".tabs .ic")) === 8 && (await drawn("main .ic")) === 0, [await drawn(".tabs .ic"), await drawn("main .ic")]);
    await page.close();
  };

  /* The tabs stay in view, so whatever the page goes to has to stop short of them: a part opened by pressing its total, and a control reached with Shift and Tab. */
  const reached = async (width, height, owed) => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" }), where = `under the tabs, ${width} by ${height}`; await page.addInitScript((v) => localStorage.setItem("cairn_save", v), JSON.stringify({ ...mix([["VTI", 700]], { homeValue: 400000 }), debts: Array.from({ length: owed }, (_, i) => ({ id: "d" + i, name: "Card " + (i + 1), balance: 900 + i, apr: 20, minPayment: 40 })) })); await page.goto(PAGE); await page.waitForTimeout(300);
    await page.locator("main button", { hasText: "see it on Accounts" }).nth(1).click({ timeout: 6000 }); await page.waitForTimeout(900);
    const at = await page.evaluate(() => { const h = [...document.querySelectorAll("main h2")].find((x) => x.innerText.trim() === "What you owe"); return h && { title: Math.round(h.getBoundingClientRect().top), head: Math.round(document.querySelector(".head").getBoundingClientRect().bottom), y: Math.round(scrollY) }; }); ok(`${where}: pressing what you owe shows its title`, !!at && at.y > 0 && at.title >= at.head && at.title < height, at);
    for (const t of TABS) {
      await to(page, t); await page.evaluate(() => { scrollTo(0, 1e6); [...document.querySelectorAll("footer button")].pop().focus(); }); const hid = []; let tried = 0;
      for (let i = 0; i < 90; i++) { await page.keyboard.press("Shift+Tab"); const x = await page.evaluate(() => { const x = document.activeElement, r = (x.closest("label") || x).getBoundingClientRect(); return x === document.body || x.closest(".head") ? null : [r.bottom <= document.querySelector(".head").getBoundingClientRect().bottom + 1, (x.innerText || x.ariaLabel || x.tagName).slice(0, 40)]; }); if (!x) break; tried++; if (x[0]) hid.push(x[1]); }
      ok(`${where}: ${t} never hides what Shift and Tab reach`, tried > 1 && !hid.length, [tried, hid]);
    }
    await page.evaluate(() => { scrollTo(0, 200); document.querySelector("[data-tab=overview]").focus({ preventScroll: true }); }); const y = await page.evaluate(() => scrollY); await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); ok(`${where}: going along the tabs leaves the page where it was`, y > 0 && (await page.evaluate(() => scrollY)) === y, y);
    await page.close();
  };

  const { list } = require("./households.cjs"), charts = async (which) => { const all = which.flatMap((i) => [desktop, phone].map((size) => [`household ${i}`, size, i ? list[i] : null])); await Promise.all(Array.from({ length: 4 }, async () => { while (all.length) await drawn(...all.shift()); })); };
  if (ONLY === "charts") { await charts(list.map((_, i) => i)); await browser.close(); console.log(`Charts: ${n - bad}/${n} pass`); process.exit(bad ? 1 : 0); }
  await Promise.all([tabs(), ends(), charts([0, 5, 7, 12, 22, 23, 26]), icons(desktop, "light"), icons(phone, "dark"), called(), reached(320, 568, 5), reached(390, 664, 8), reached(640, 360, 4), reached(1280, 720, 9), night(phone, "the computer"), night(desktop, "the computer"), night(desktop, "Cairn"), night(phone, "day"), night(desktop, "day"), level("the sample", desktop), level("the sample", phone), level("the sample", { width: 1040, height: 800 }), level("further along", { width: 1500, height: 850 }, mix([["VTI", 4500]], { income: 357500, age: 57, retireAge: 65, cash: 500000, essentialMonthly: 4500, totalMonthly: 6000, goalAnnualSpend: 90000 })), level("retired, two figures", desktop, RETIRED), ...[desktop, { width: 950, height: 800 }].map((size) => level("half filled in, four figures", size, { ...mix([], {}), answered: Object.fromEntries(["income", "stateCode", "cash", "essentialMonthly", "totalMonthly", "filingStatus", "age"].map((k) => ["profile." + k, true])) })), room("the sample"), room("further along", { ...mix([["VTI", 4500]], { income: 357500, age: 57, retireAge: 67, filingStatus: "mfj", k401Balance: 1200000, iraRothBalance: 55000, cash: 500000, k401DeferralPct: 9.1, goalAnnualSpend: 90000 }), debts: [{ id: "c", name: "Car loan", balance: 60000, apr: 6.4, minPayment: 900 }], goals: [{ id: "g", label: "Trip", amount: 9000, saved: 2000, due: "2027-09" }] }), room("retired", RETIRED), room("with little yet", { ...mix([], { income: 52000, age: 26, k401Balance: 3000, cash: 1200, k401DeferralPct: 3 }) }), reads("the sample"), reads("a small slice abroad", mix([["VTI", 700], ["VXUS", 100], ["BND", 200]])), reads("two slivers", mix([["VTI", 970], ["VXUS", 15], ["BND", 15]], { cash: 500 })), reads("an older save", JSON.parse(require("fs").readFileSync(join(__dirname, "saves/v22-save.json"), "utf8")).data), look(phone, "light"), look(phone, "dark"), look(desktop, "light"), look(desktop, "dark"), working(), setup(phone), setup(desktop), crowd(phone), crowd(desktop), windows(phone), windows(desktop), steps(desktop, ["sample", 10, 18, 20, 22]), steps(phone, ["sample", 9])]);
  await speed();   // alone, so nothing else uses the processor
  ok("no network requests", !asked.length, asked.slice(0, 3));
  await browser.close(); console.log(`Standards: ${n - bad}/${n} pass`); process.exit(bad ? 1 : 0);
})();
