// Makes the pictures that come from the filmed clips: the README's moving ones in docs/clips, since GitHub won't play a
// repository's mp4 there, and the link preview, site/img/social.png, from scripts/social.html.
// Usage: node scripts/images.js   (after scripts/clips.js; needs Playwright and ffmpeg)
const { chromium } = require("playwright"), { spawn } = require("node:child_process"), fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const root = path.join(__dirname, ".."), to = path.join(root, "docs/clips");
const README = { next: 1400, plan: 1360, retirement: 1400 };   // each clip's width in pixels, about twice the size it's shown at
const animate = ([name, width]) => new Promise((done, fail) => spawn("ffmpeg", ["-v", "error", "-y", "-i", path.join(root, `site/clips/${name}-wide.mp4`), "-vf", `fps=15,scale=${width}:-2:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:out_color_matrix=bt601`, "-c:v", "libwebp_anim", "-quality", "72", "-compression_level", "6", "-loop", "0", path.join(to, name + ".webp")], { stdio: "inherit" }).on("close", (code) => (code ? fail(new Error("ffmpeg failed on " + name)) : done())));
const preview = async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), p = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  await p.goto(pathToFileURL(path.join(__dirname, "social.html")).href); await p.waitForTimeout(500); await p.screenshot({ path: path.join(root, "site/img/social.png") });
  await browser.close();
};
fs.mkdirSync(to, { recursive: true });
Promise.all([...Object.entries(README).map(animate), preview()]).catch((e) => { console.error(e); process.exit(1); });
