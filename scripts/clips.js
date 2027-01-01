// Films the website's clips: one short action each, in the built app, with the sample household.
// Usage: node scripts/clips.js site/clips [scene ...] [--wide|--phone] [--pictures] [--stills=<folder>]   (after npm run build in app/)
// Needs Playwright and ffmpeg. --pictures replaces only the picture each clip opens on, and leaves the clips. --stills saves a few frames to look at instead of filming.
// The page's clock is stepped a frame at a time, so a slow computer films the same clip as a fast one.
const { chromium } = require("playwright"), { spawn } = require("node:child_process"), fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const args = process.argv.slice(2), flag = (n) => args.find((a) => a.startsWith("--" + n)), named = args.filter((a) => !a.startsWith("--"));
const out = path.resolve(named[0] || "site/clips"), stills = (flag("stills") || "").split("=")[1], pictures = !!flag("pictures"), app = pathToFileURL(path.join(__dirname, "../app/dist/Cairn.html")).href;
const FPS = 30;

/* wide and phone: the window's size, then the part of it that's filmed (all of it if left out). Filmed at 2x, so a
   change here needs the new width and height in site/index.html too. */
const by = (words, tag = "button") => `main ${tag}:has-text("${words}")`;
const SCENES = {
  next: {
    wide: [1200, 750], phone: [390, 660],
    async run(d) {
      await d.wait(900); await d.to("main .chart svg"); await d.wait(1200); await d.press("#next .btn-primary"); await d.wait(1300); await d.press(by("I set it to 6%")); await d.wait(2800);
    },
  },
  plan: {
    tab: "plan", wide: [680, 660], phone: [390, 660], covered: 270,   // while trying, the results sit over the bottom of the page
    async run(d) { await d.wait(900); await d.press(by("Show me how")); await d.wait(1200); await d.press(by("Try it first")); await d.wait(3400); },
  },
  finder: {
    tab: "finder", wide: [1140, 740, { x: 30, y: 122, width: 1080, height: 576 }], phone: [390, 660],
    async run(d) {
      await d.wait(500); await d.type('input[aria-label="Search employers"]', "Walmart"); await d.wait(700); await d.press(".plan-list button"); await d.wait(900);
      await d.drag('main input[type="range"]', 6); await d.wait(2200);
    },
  },
  retirement: {
    tab: "retirement", wide: [1080, 794, { x: 20, y: 126, width: 1040, height: 668 }], phone: [390, 660], covered: 200,   // wide enough for the sliders to sit beside the chart they move
    async run(d, phone) {
      await d.wait(1100); await d.drag("#controls input[type=range] >> nth=0", 62); await d.wait(phone ? 700 : 1500); if (phone) { await d.show("main figure", 374); await d.wait(900); }
      await d.press('main .seg button:has-text("Crash at 62")'); if (phone) await d.show("main figure", 374); await d.wait(2800);
    },
  },
  offer: {
    tab: "plan", wide: [680, 660], phone: [390, 660],
    async before(p) {
      // The offer waits in a row on Plan, and what's typed here waits in two rows of its own, shut again before filming.
      const rows = () => p.evaluate(() => document.querySelectorAll("main summary").forEach((s) => s.click()));
      await rows(); await p.clock.runFor(300); await p.click('main button.row:has-text("A job offer")'); await p.clock.runFor(300); await rows(); await p.clock.runFor(300);
      for (const [label, v] of [["Their match", 50], ["Their match limit", 4], ["Health premiums now", 180], ["Health premiums there", 320]]) await p.fill(`main input[aria-label="${label}"]`, String(v));
      await rows(); await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    },
    async run(d, phone) { await d.wait(600); await d.type('input[aria-label="Salary offered"]', "136000"); await d.wait(900); await d.top(); if (!phone) await d.point(640, 200); await d.wait(3400); },
  },
  pebble: {
    dark: true, wide: [1240, 780, { x: 850, y: 0, width: 390, height: 780 }], phone: [390, 660],
    async before(p) { await p.click("header button:has-text('Ask Pebble')"); },
    async run(d) {
      await d.wait(400); await d.type('aside input[aria-label="Message Pebble"]', "How do I get to 90% odds?"); await d.press("aside form button"); await d.wait(2600);
      await d.within("aside button:has-text('Retire at 62')"); await d.press("aside button:has-text('Retire at 62')"); await d.wait(2600);
    },
  },
};

/* Runs in the page: a pointer to follow, and animations held to the same clock as everything else. */
function helpers(phone) {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = "position:fixed;left:0;top:0;z-index:99999;pointer-events:none;will-change:transform";
  el.innerHTML = phone ? '<div style="width:34px;height:34px;margin:-17px;border-radius:99px;background:rgba(27,36,32,.28);border:1.5px solid rgba(255,255,255,.85)"></div>'
    : '<svg width="28" height="28" viewBox="0 0 24 24" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))"><path d="M4 2l15 11.5-6.6 1L9 21z" fill="#1B2420" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  document.documentElement.append(el);
  window.__film = (x, y, down, shown, now) => {
    el.style.transform = `translate(${x}px,${y}px) scale(${down ? 0.82 : 1})`; el.style.opacity = shown ? 1 : 0;
    for (const a of document.getAnimations()) {
      if (a.__from === undefined) { a.__from = now; a.pause(); }
      const t = now - a.__from, end = a.effect.getComputedTiming().endTime;
      if (t >= end) a.finish(); else a.currentTime = t;
    }
  };
}
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function film(browser, name, size) {
  const scene = SCENES[name], [width, height, clip] = scene[size], phone = size === "phone", file = path.join(out, `${name}-${size}`);
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: stills ? 1 : 2, colorScheme: scene.dark ? "dark" : "light" });
  p.on("pageerror", (e) => { throw e; });
  p.setDefaultTimeout(5000); await p.addInitScript(() => localStorage.setItem("cairn_guided", "1")); await p.clock.install(); await p.goto(app); await p.click("text=Look around with a sample"); await p.clock.runFor(400);
  if (scene.tab) { await p.locator(`[data-tab=${scene.tab}]`).evaluate((el) => el.click()); await p.clock.runFor(400); }
  if (scene.before) await scene.before(p);
  await p.clock.runFor(800); await p.evaluate(() => document.getAnimations().forEach((x) => { if (Number.isFinite(x.effect.getComputedTiming().endTime)) { x.finish(); x.__from = -1e6; } }));   // what slides or fades in is in place before the first frame
  await p.evaluate(helpers, phone);

  let n = 0, now = 0, first = null, x = width * 0.62, y = height * 0.82, down = false;
  const ff = stills || pictures ? null : spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-tune", "animation", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", "-an", file + ".mp4"], { stdio: ["pipe", "inherit", "inherit"] });
  const shoot = (type, to) => p.screenshot({ type, ...(type === "jpeg" ? { quality: 95 } : {}), clip, path: to });
  const frame = async () => {
    const to = Math.round((++n * 1000) / FPS); await p.clock.runFor(to - now); now = to;
    await p.evaluate((a) => window.__film(...a), [x, y, down, n > 1, now]);
    if (pictures) return;
    if (stills) { if (n % 24 === 0) await shoot("jpeg", path.join(stills, `${name}-${size}-${String(n).padStart(3, "0")}.jpg`)); return; }
    const shot = await shoot("jpeg"); first = first || shot; if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once("drain", r));
  };
  const d = {
    async wait(ms) { for (let i = 0; i < (ms * FPS) / 1000; i++) await frame(); },
    /* Brings something into view, a little at a time, then moves the pointer to it. */
    async to(sel, at = 0.5) {
      const el = p.locator(sel).first(), b = await el.boundingBox(), top = phone ? 130 : 150, low = height - (scene.covered && n > 60 && width < 1024 ? scene.covered : phone ? 90 : 60);
      if (b.y < top || b.y + b.height > low) await d.scroll(b.y + b.height / 2 - (top + low) / 2);
      const c = await el.boundingBox(); await d.point(c.x + c.width * at, c.y + c.height / 2); return el;
    },
    async point(tx, ty) {
      const fx = x, fy = y, steps = Math.round(Math.min(24, 10 + Math.hypot(tx - fx, ty - fy) / 40));
      for (let i = 1; i <= steps; i++) { const k = ease(i / steps); x = fx + (tx - fx) * k; y = fy + (ty - fy) * k; await p.mouse.move(x, y); await frame(); }
    },
    async scroll(by) { const from = await p.evaluate(() => scrollY); const steps = Math.min(36, 14 + Math.round(Math.abs(by) / 50)); for (let i = 1; i <= steps; i++) { await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), from + by * ease(i / steps)); await frame(); } },
    /* The same inside a part of the page that scrolls by itself, such as Pebble's answers. */
    async within(sel) {
      const el = p.locator(sel).first(), by = await el.evaluate((x) => { let box = x.parentElement; while (box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement; window.__box = box; window.__from = box.scrollTop; const a = x.getBoundingClientRect(), b = box.getBoundingClientRect(); return Math.max(0, a.bottom + 24 - b.bottom); });
      for (let i = 1; by && i <= 16; i++) { await p.evaluate((v) => { window.__box.scrollTop = window.__from + v; }, by * ease(i / 16)); await frame(); }
    },
    async top() { await d.scroll(-(await p.evaluate(() => scrollY))); },
    /* Scrolls until the top of something shows, this many pixels up from the bottom. */
    async show(sel, up) { await d.scroll((await p.locator(sel).first().boundingBox()).y - (height - up)); },
    async press(sel) { await d.to(sel); await d.wait(120); down = true; await p.mouse.down(); await d.wait(100); down = false; await p.mouse.up(); await d.wait(200); },
    async type(sel, words) { await d.press(sel); for (const c of words) { await p.keyboard.type(c); await d.wait(70); } },
    /* Drags a slider to a value by its thumb. */
    async drag(sel, value) {
      const el = p.locator(sel).first(), at = (v) => el.evaluate((i, w) => { const k = ((w === null ? +i.value : w) - i.min) / (i.max - i.min); return (12 + k * (i.offsetWidth - 24)) / i.offsetWidth; }, v);
      await d.to(sel, await at(null)); await d.wait(120); down = true; await p.mouse.down();
      const fx = x;
      for (let i = 1; i <= 40; i++) { const b = await el.boundingBox(), tx = b.x + b.width * (await at(value)); x = fx + (tx - fx) * ease(i / 40); await p.mouse.move(x, y); await frame(); }   // measured each time, since the box can widen with its words
      down = false; await p.mouse.up(); await d.wait(100);
    },
  };
  // WebP holds its colors the older way (BT.601). Without the conversion the greens come out brighter than in the clip.
  const webp = (from) => new Promise((r) => spawn("ffmpeg", ["-v", "error", "-y", "-i", from, "-frames:v", "1", "-vf", "scale=flags=accurate_rnd+full_chroma_int:in_color_matrix=bt709:out_color_matrix=bt601", "-c:v", "libwebp", "-quality", "82", file + ".webp"], { stdio: "inherit" }).on("close", r));
  if (pictures) { await p.mouse.move(1, 1); await p.clock.runFor(300); await frame(); await shoot("png", file + ".png"); await webp(file + ".png"); fs.unlinkSync(file + ".png"); }
  else await scene.run(d, phone);
  if (ff) {
    // Fades back to the first frame, so the loop has no jump.
    await p.evaluate(([src, c]) => { const i = new Image(); i.id = "__first"; i.src = src; i.style.cssText = `position:fixed;z-index:999999;left:${c.x}px;top:${c.y}px;width:${c.width}px;height:${c.height}px;opacity:0`; document.documentElement.append(i); return i.decode(); }, ["data:image/jpeg;base64," + first.toString("base64"), clip || { x: 0, y: 0, width, height }]);
    for (let i = 1; i <= 12; i++) { await p.evaluate((o) => { document.getElementById("__first").style.opacity = o; }, i / 12); await frame(); }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r));
    await webp(file + ".mp4");
  }
  await p.close();
  console.log(`${name}-${size}: ${(n / FPS).toFixed(1)} s${ff ? `, ${Math.round(fs.statSync(file + ".mp4").size / 1024)} KB` : ""}`);
}

(async () => {
  fs.mkdirSync(stills || out, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const jobs = Object.keys(SCENES).filter((k) => named.length < 2 || named.slice(1).includes(k)).flatMap((k) => ["wide", "phone"].filter((s) => (!flag("wide") && !flag("phone")) || flag(s)).map((s) => [k, s]));
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await film(browser, ...jobs.shift()); }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
