// Updating from an older Cairn that is still open: the new Cairn.exe replaces it, the window left open reloads into the
// new app with its numbers, the same version reuses the running copy, and a web page can't make Cairn quit. Versions up to
// 24.6 kept their data under the name Cairn had before (BEFORE): the folder moves whole, and so does what the browser holds.
// It runs twice, the second time with the password lock on. Runs the real exes under mono and xvfb, like exetest.js.
// Usage: node tests/upgrade.js <folder of the new version> <folder of an older one, v22.2 or later>
const { spawn, execSync } = require("child_process");
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const WORK = path.join(require("os").tmpdir(), "cairn-upgrade"), HOME = WORK + "/home", LOG = WORK + "/opened.log", URL = "http://127.0.0.1:47831/";
const [NEW, OLD] = process.argv.slice(2, 4).map((d) => path.resolve(d, "Cairn.exe"));
const SHARE = HOME + "/.local/share/", BEFORE = "ClarityDesktop", NOW = "CairnPlanner";
const env = Object.assign({}, process.env, { HOME });
const results = [];
const ok = (name, cond, extra) => results.push((cond ? "PASS " : "FAIL ") + name + (extra ? " (" + extra + ")" : ""));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// On Windows each copy's process is named Cairn, and that is how a newer exe finds an older one to close. Mono names a
// process after its binary, so the copies run on a copy of mono named Cairn to get the same name.
const MONO = WORK + "/bin/Cairn";
function start(exe) {
  const p = spawn("xvfb-run", ["-a", MONO, exe], { env, stdio: ["ignore", "ignore", "pipe"] });
  p.exited = new Promise((r) => p.on("exit", (c, sig) => r(c === null ? sig : c)));
  p.stderr.on("data", (d) => process.stderr.write("[exe] " + d));
  return p;
}
const within = (p, ms) => Promise.race([p.exited, sleep(ms).then(() => "still running")]);
async function ping() { try { const r = await fetch(URL + "api/ping"); return r.ok ? await r.json() : null; } catch (e) { return null; } }
async function waitPing(test) { for (let i = 0; i < 80; i++) { const j = await ping(); if (j && (!test || test(j))) return j; await sleep(250); } return null; }
const opens = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).length : 0);
async function upgrade(locked) {
  const tag = locked ? "locked: " : "", cash = (page) => page.evaluate(() => (window.Cairn || window[Object.keys(window).find((k) => window[k] && window[k].STORAGE_KEY)]).state.profile.cash);
  const enter = async (page) => { await page.waitForSelector("text=Cairn is locked", { timeout: 25000 }); await page.getByLabel("Password", { exact: true }).fill("correct horse"); await page.click("button:has-text('Unlock')"); await page.waitForSelector("[data-tab=overview]", { timeout: 25000 }); await sleep(500); };
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(SHARE + BEFORE + "/Profile", { recursive: true });
  fs.mkdirSync(WORK + "/bin"); fs.copyFileSync(fs.realpathSync(execSync("command -v mono").toString().trim()), MONO); fs.chmodSync(MONO, 0o755);
  // A stub "Chrome" records each window the launcher opens (see exetest.js for why it sits at two paths).
  const stub = "#!/bin/sh\necho \"$@\" >> " + LOG + "\n";
  for (const f of [HOME + "/.local/share/Google\\Chrome\\Application\\chrome.exe", HOME + "/.local/share/Google/Chrome/Application/chrome.exe"]) {
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, stub); fs.chmodSync(f, 0o755);
  }
  fs.writeFileSync(SHARE + BEFORE + "/state.json", JSON.stringify({ onboarded: true, answered: null, schemaVersion: 19, _updatedAt: Date.now(), profile: { name: "Old", age: 45, income: 140000, cash: 31415, filingStatus: "single" } }));
  // 1. The older version is running with a window open.
  const pOld = start(OLD), was = await waitPing();
  ok(tag + "the older version starts", !!was, was && was.appVersion);
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] }), page = await (await browser.newContext()).newPage();
  await page.goto(URL); await page.waitForSelector("[data-tab=overview]", { timeout: 15000 }); ok(tag + "with its numbers", (await cash(page)) === 31415);
  if (locked) {
    await page.click("text=Menu"); await page.locator('[role="menu"] button', { hasText: "Password lock" }).click(); await page.getByLabel("New password").fill("correct horse"); await page.getByLabel("Type it again").fill("correct horse");
    await page.locator("dialog label", { hasText: "can't be recovered" }).locator("input").check(); await page.click("text=Turn on the lock"); await page.locator("dialog").waitFor({ state: "detached", timeout: 20000 });
  }
  await page.evaluate(() => { window.before = 1; }); await sleep(1500);
  const files = ["state.json", "state.json.bak", ...(locked ? ["state.locked.json"] : [])].filter((f) => fs.existsSync(SHARE + BEFORE + "/" + f)), had = files.map((f) => fs.readFileSync(SHARE + BEFORE + "/" + f, "utf8"));
  // 2. The new exe takes over, and the open window follows.
  const before = opens(), pNew = start(NEW), oldExit = await within(pOld, 20000), now = await waitPing((j) => j.appVersion !== was.appVersion), NEWV = now && now.appVersion;
  ok(tag + "the new exe closes the older one and takes its place", oldExit !== "still running" && !!NEWV, was.appVersion + " to " + NEWV);
  ok(tag + "the old folder is moved whole", now && now.folder === NOW && !fs.existsSync(SHARE + BEFORE) && fs.existsSync(SHARE + NOW + "/Profile") && files.every((f, i) => fs.readFileSync(SHARE + NOW + "/" + f, "utf8") === had[i]), files.join(", "));
  await sleep(800); ok(tag + "the new exe opens a window", opens() === before + 1);
  let moved = false; try { await page.waitForFunction(() => !window.before && (document.querySelector("[data-tab=overview]") || /Cairn is locked/.test(document.body.innerText)), null, { timeout: 25000 }); moved = true; } catch (e) {}
  if (locked) await enter(page);
  ok(tag + "the window left open reloads into the new app with its numbers", moved && (await cash(page)) === 31415 && /on this PC/.test(await page.innerText("footer")));
  const keys = await page.evaluate(() => Object.keys(localStorage).join()); ok(tag + "what the browser holds has the new name", keys === (locked ? "cairn_save_locked" : "cairn_save"), keys);
  const fresh = await (await browser.newContext()).newPage(); await fresh.goto(URL); if (locked) await enter(fresh); else await fresh.waitForSelector("[data-tab=overview]"); ok(tag + "and a new browser opens them from the new folder", (await cash(fresh)) === 31415); await fresh.goto("about:blank");
  // 3. The same version again reuses the running copy. An older one opened by mistake can't touch the new folder.
  { const n = opens(), exit = await within(start(NEW), 20000), still = await ping(); ok(tag + "the same version reuses the running copy", exit === 0 && opens() === n + 1 && still && still.appVersion === NEWV, "exit " + exit); }
  { const was = fs.readFileSync(SHARE + NOW + "/state.json", "utf8"), late = start(OLD); await sleep(4000); const still = await ping(); try { execSync("pkill -f '" + OLD + "'"); } catch (e) {} await late.exited; ok(tag + "an older exe leaves the new folder alone", still && still.appVersion === NEWV && fs.readFileSync(SHARE + NOW + "/state.json", "utf8") === was); }
  // 4. A web page can't make Cairn quit.
  const codes = [];
  for (const t of [{ method: "POST", headers: { Origin: "https://example.com", "X-Cairn-Quit": "1" } }, { method: "POST", headers: { "Sec-Fetch-Site": "cross-site", "X-Cairn-Quit": "1" } }, { method: "POST", headers: {} }, { method: "GET", headers: { "X-Cairn-Quit": "1" } }]) { try { codes.push((await fetch(URL + "api/quit", t)).status); } catch (e) { codes.push("err"); } }
  await sleep(2500);
  ok(tag + "quit refused from another site, without its header, or by GET", codes.every((c) => c === 404) && (await within(pNew, 500)) === "still running", codes.join(","));
  await browser.close();
  try { execSync("pkill -f '" + NEW + "'"); } catch (e) {}
  // 5. With something in the way of the new name, the old folder is used as it is.
  await sleep(1000); fs.rmSync(SHARE + BEFORE, { recursive: true, force: true }); fs.renameSync(SHARE + NOW, SHARE + BEFORE); fs.writeFileSync(SHARE + NOW, "in the way"); const last = start(NEW), there = await waitPing(), size = await fetch(URL + "api/state").then((r) => r.text());
  ok(tag + "a folder that can't be moved is used where it is", there && there.folder === BEFORE && size === fs.readFileSync(SHARE + BEFORE + "/state.json", "utf8")); try { execSync("pkill -f '" + NEW + "'"); } catch (e) {} await last.exited; await sleep(500);
}
(async () => {
  for (const locked of [false, true]) await upgrade(locked);
  console.log(results.join("\n"));
  process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
})();
