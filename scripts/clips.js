// Films the website's clips: one short action each, in the built app, with the sample household.
// Usage: node scripts/clips.js site/clips [scene ...] [--wide|--phone] [--stills=<folder>]   (after npm run build in app/)
// Needs Playwright and ffmpeg. --stills saves a few frames to look at instead of filming.
// The page's clock is stepped a frame at a time, so a slow computer films the same clip as a fast one.
const { chromium } = require("playwright"), { spawn } = require("node:child_process"), fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const args = process.argv.slice(2), flag = (n) => args.find((a) => a.startsWith("--" + n)), named = args.filter((a) => !a.startsWith("--"));
const out = path.resolve(named[0] || "site/clips"), stills = (flag("stills") || "").split("=")[1], app = pathToFileURL(path.join(__dirname, "../app/dist/Cairn.html")).href;
const FPS = 30;

/* wide and phone: the window's size, then the part of it that's filmed (all of it if left out). Filmed at 2x, so a
   change here needs the new width and height in site/index.html too. */
const SCENES = {
  next: {
    wide: [1120, 700], phone: [390, 660],
    async run(d) { await d.wait(1400); await d.press("#next button:text-is('See how to do it')"); await d.wait(1400); await d.press("article button:text-is('I raised it: set it to 6%')"); await d.wait(2600); },
  },
  plan: {
    tab: "plan", wide: [680, 660], phone: [390, 660], covered: 270,   // while trying, the results sit over the bottom of the page
    async run(d) {
      await d.wait(600);
      for (const step of ["Get your full 401(k) match", "Use the rest of your 2026 HSA room", "Fund your 2026 Roth IRA"]) { await d.press(`button[aria-label="Try it: ${step}"]`); await d.wait(900); }
      await d.wait(1500);
    },
  },
  finder: {
    tab: "finder", wide: [1140, 740, { x: 18, y: 160, width: 1104, height: 500 }], phone: [390, 660],
    async run(d) {
      await d.wait(500); await d.type('input[type="search"]', "Walmart"); await d.wait(1300);
      await d.drag('main input[type="range"]', 6); await d.wait(2200);
    },
  },
  retirement: {
    tab: "retirement", wide: [1024, 740, { x: 10, y: 160, width: 1004, height: 555 }], phone: [390, 660],
    async run(d) {
      await d.wait(800); await d.drag("#controls input[type=range] >> nth=0", 62); await d.wait(1300);
      await d.press("button:text-is('2008 crash')"); await d.wait(2300);
    },
  },
  offer: {
    tab: "plan", wide: [680, 660], phone: [390, 660],
    async before(p) {
      await p.click("#offer summary");
      for (const [label, v] of [["Their match", 50], ["Their match limit", 4], ["Health premiums now", 180], ["Health premiums there", 320]]) await p.fill(`#offer input[aria-label="${label}"]`, String(v));
      await p.locator("#offer").evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 130));
    },
    async run(d) { await d.wait(600); await d.type('input[aria-label="Salary offered"]', "136000"); await d.wait(500); await d.show("#offer [role=status]", 132); await d.wait(3400); },
  },
  pebble: {
    dark: true, wide: [1240, 720, { x: 830, y: 0, width: 410, height: 720 }], phone: [390, 660],
    async before(p) { await p.click("header button:has-text('Ask Pebble')"); },
    async run(d) {
      await d.wait(400); await d.type('aside input[aria-label="Message Pebble"]', "How do I get to 90% odds?"); await d.press("aside form button"); await d.wait(2600);
      await d.press("aside button:text-is('Retire at 62')"); await d.wait(2600);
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
  await p.clock.install(); await p.goto(app); await p.click("text=Look around with a sample"); await p.clock.runFor(400);
  if (scene.tab) { await p.click(`[data-tab=${scene.tab}]`); await p.clock.runFor(400); }
  if (scene.before) { await scene.before(p); await p.clock.runFor(800); }
  await p.evaluate(helpers, phone);

  let n = 0, now = 0, first = null, x = width * 0.62, y = height * 0.72, down = false;
  const ff = stills ? null : spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-tune", "animation", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", "-an", file + ".mp4"], { stdio: ["pipe", "inherit", "inherit"] });
  const shoot = (type, to) => p.screenshot({ type, ...(type === "jpeg" ? { quality: 95 } : {}), clip, path: to });
  const frame = async () => {
    const to = Math.round((++n * 1000) / FPS); await p.clock.runFor(to - now); now = to;
    await p.evaluate((a) => window.__film(...a), [x, y, down, n > 1, now]);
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
    /* Scrolls until the top of something shows, this many pixels up from the bottom. */
    async show(sel, up) { await d.scroll((await p.locator(sel).first().boundingBox()).y - (height - up)); },
    async press(sel) { await d.to(sel); await d.wait(120); down = true; await p.mouse.down(); await d.wait(100); down = false; await p.mouse.up(); await d.wait(200); },
    async type(sel, words) { await d.press(sel); for (const c of words) { await p.keyboard.type(c); await d.wait(70); } },
    /* Drags a slider to a value by its thumb. */
    async drag(sel, value) {
      const el = p.locator(sel).first(), at = (v) => el.evaluate((i, w) => { const k = ((w === null ? +i.value : w) - i.min) / (i.max - i.min); return (9 + k * (i.offsetWidth - 18)) / i.offsetWidth; }, v);
      await d.to(sel, await at(null)); await d.wait(120); down = true; await p.mouse.down();
      const b = await el.boundingBox(), fx = x, tx = b.x + b.width * (await at(value));
      for (let i = 1; i <= 40; i++) { x = fx + (tx - fx) * ease(i / 40); await p.mouse.move(x, y); await frame(); }
      down = false; await p.mouse.up(); await d.wait(100);
    },
  };
  await scene.run(d);
  if (ff) {
    // Fades back to the first frame, so the loop has no jump.
    await p.evaluate(([src, c]) => { const i = new Image(); i.id = "__first"; i.src = src; i.style.cssText = `position:fixed;z-index:999999;left:${c.x}px;top:${c.y}px;width:${c.width}px;height:${c.height}px;opacity:0`; document.documentElement.append(i); return i.decode(); }, ["data:image/jpeg;base64," + first.toString("base64"), clip || { x: 0, y: 0, width, height }]);
    for (let i = 1; i <= 12; i++) { await p.evaluate((o) => { document.getElementById("__first").style.opacity = o; }, i / 12); await frame(); }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r));
    await new Promise((r) => spawn("ffmpeg", ["-v", "error", "-y", "-i", file + ".mp4", "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", file + ".webp"], { stdio: "inherit" }).on("close", r));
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
