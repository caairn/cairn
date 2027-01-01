// Drives the real Cairn.exe (under mono) through Chrome: ping, page load, save to disk, reload from disk,
// an old v12 save on disk, live prices with no way out, a second instance, the password lock, and path traversal.
const { chromium } = require("playwright");   // npm i playwright; set CHROME to use an installed Chrome
const { spawn, execSync } = require("child_process");
const fs = require("fs");
const WORK = require("path").join(require("os").tmpdir(), "cairn-exetest");
// Usage: node tests/exetest.js <folder made by scripts/package.sh>. Needs mono (with Windows Forms) and xvfb-run.
const HOME = WORK + "/home", DATA = HOME + "/.local/share/CairnPlanner", EXE = require("path").resolve(process.argv[2] || ".", "Cairn.exe"), LOG = WORK + "/opened.log";
const env = Object.assign({}, process.env, { HOME });
const results = [];
const ok = (name, cond, extra) => { results.push((cond ? "PASS " : "FAIL ") + name + (extra ? " (" + extra + ")" : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function start() { const p = spawn("xvfb-run", ["-a", "mono", EXE], { env, stdio: ["ignore", "pipe", "pipe"] }); p.stderr.on("data", (d) => process.stderr.write("[exe] " + d)); return p; }
async function waitPing() { for (let i = 0; i < 60; i++) { try { const r = await fetch("http://127.0.0.1:47831/api/ping"); if (r.ok) return await r.json(); } catch (e) {} await sleep(250); } return null; }
async function stop(p) { try { execSync("pkill -f 'mono " + EXE + "'"); } catch (e) {} await sleep(800); }
(async () => {
  fs.rmSync(HOME, { recursive: true, force: true }); fs.mkdirSync(DATA, { recursive: true });
  // The launcher looks for Chrome at %LOCALAPPDATA%\Google\Chrome\Application\chrome.exe. On Linux that path is one
  // file name with backslashes in it, so a stub there records how the launcher opens the window.
  const stub = HOME + "/.local/share/Google\\Chrome\\Application\\chrome.exe";
  fs.writeFileSync(stub, "#!/bin/sh\necho \"$@\" >> " + LOG + "\n"); fs.chmodSync(stub, 0o755);
  // Mono turns the backslashes into slashes when it starts the process, so the stub sits at that path too.
  fs.mkdirSync(HOME + "/.local/share/Google/Chrome/Application", { recursive: true }); fs.copyFileSync(stub, HOME + "/.local/share/Google/Chrome/Application/chrome.exe"); fs.chmodSync(HOME + "/.local/share/Google/Chrome/Application/chrome.exe", 0o755);
  try { fs.unlinkSync(LOG); } catch (e) {}
  // 1. An old (v12-style) save already on disk.
  const old = { onboarded: true, profile: { name: "Disk", age: 45, retireAge: 63, income: 140000, cash: 30000, iraBalance: 50000, filingStatus: "mfj", partnerIncome: 60000, partnerAge: 44 }, bills: [{ name: "Insurance", amount: 1200, months: 4 }], holdings: [{ symbol: "VOO", shares: 10, avgCost: 400 }], _updatedAt: 1765000000000 };
  fs.writeFileSync(DATA + "/state.json", JSON.stringify(old));
  let p = start();
  const ping = await waitPing();
  ok("exe starts and answers /api/ping", ping && ping.ok === true, JSON.stringify(ping));
  await sleep(500);
  const opened = fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8") : "";
  ok("exe opens the app window with --app and its own profile", /--app="?http:\/\/127\.0\.0\.1:47831\/"? --user-data-dir="?[^ ]*CairnPlanner\/Profile/.test(opened), opened.trim().slice(0, 160));
  const trav = await fetch("http://127.0.0.1:47831/..%2f..%2fCairn.exe"); const trav2 = await fetch("http://127.0.0.1:47831/app/../../Cairn.exe");
  ok("path traversal refused", trav.status !== 200 && trav2.status !== 200, trav.status + "/" + trav2.status);
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("http://127.0.0.1:47831/"); await page.waitForSelector("[data-tab=overview]", { timeout: 15000 });
  await page.waitForTimeout(500);
  const s1 = await page.evaluate(async () => { await document.fonts.ready; return { name: Cairn.state.profile.name, inc: Cairn.state.profile.income, ira: Cairn.state.profile.iraBalance, foot: document.querySelector("footer").innerText, font: [...document.fonts].map((f) => f.family + ":" + f.status).join(",") }; });
  ok("old v12 save on disk loads (name, pay, IRA moved to traditional)", s1.name === "Disk" && s1.inc === 140000 && s1.ira === 50000, JSON.stringify({ name: s1.name, inc: s1.inc, ira: s1.ira }));
  ok("page sees the launcher", /on this PC/.test(s1.foot));
  ok("Hanken Grotesk loaded", /Hanken Grotesk:loaded/.test(s1.font), s1.font);
  // 2. Change a number in the app and check it lands in state.json.
  const setCash = async (p, v) => { await p.click("[data-tab=accounts]"); await p.locator("main button", { hasText: ", edit cash" }).first().click(); const box = p.locator("dialog").getByLabel("Cash", { exact: true }); await box.fill(String(v)); await box.press("Tab"); await p.locator("dialog").getByRole("button", { name: "Done", exact: true }).click(); await p.waitForTimeout(1200); };
  await setCash(page, 43210);
  const disk = JSON.parse(fs.readFileSync(DATA + "/state.json", "utf8"));
  ok("an edit is saved to %LOCALAPPDATA%\\CairnPlanner\\state.json", disk.profile && disk.profile.cash === 43210 && disk.schemaVersion === 19, "cash " + (disk.profile && disk.profile.cash));
  ok("previous save kept as state.json.bak", fs.existsSync(DATA + "/state.json.bak"));
  // Live prices: the real exe is asked for the ticker and nothing else. Without a way out it finds no price, and the page says so.
  const asked = []; page.on("request", (r) => { if (/api\/quote/.test(r.url())) asked.push(r.url()); });
  await page.click("text=Turn on live prices"); await page.locator("dialog button", { hasText: /^on$/ }).click(); await page.keyboard.press("Escape");
  await page.waitForFunction(() => /didn't answer|Checked/.test(document.querySelector("main").innerText), null, { timeout: 20000 });
  ok("live prices ask the exe for the ticker only", asked.length === 1 && asked[0].endsWith("/api/quotes?symbols=VOO"), asked.join(" "));
  ok("an unanswered price keeps the holding's value", (await page.evaluate(() => Cairn.computeTotals().brokerageVal)) === 4000);
  // 3. A second launch while running doesn't start another server.
  const lines = () => fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").length : 0;
  const before = lines();
  const p2 = spawn("xvfb-run", ["-a", "mono", EXE], { env, stdio: "ignore" });
  const code2 = await new Promise((r) => { const t = setTimeout(() => r("still running"), 20000); p2.on("exit", (c) => { clearTimeout(t); r(c); }); });
  const after = lines();
  ok("second launch reopens the window and exits", code2 === 0 && after === before + 1, "exit " + code2);
  await browser.close();
  await stop(p);
  // 4. Fresh start: the saved edit comes back from disk in a new browser profile.
  p = start(); await waitPing();
  const b2 = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] }); const pg2 = await b2.newPage();
  await pg2.goto("http://127.0.0.1:47831/"); await pg2.waitForSelector("[data-tab=overview]", { timeout: 15000 });
  const cash2 = await pg2.evaluate(() => Cairn.state.profile.cash);
  ok("after a restart the edit loads from disk", cash2 === 43210, "cash " + cash2);
  for (const tab of ["plan", "accounts", "finder", "taxes", "retirement"]) await pg2.click(`[data-tab=${tab}]`);
  ok("no page errors in the app", errs.length === 0, errs.slice(0, 3).join(" | "));
  // 5. The password lock: neither the save nor the copy before it can be read, and a new browser needs the password.
  const enter = async (p, pw) => { await p.getByLabel("Password", { exact: true }).fill(pw); await p.click("button:has-text('Unlock')"); await p.waitForTimeout(2500); };
  await pg2.click("text=Menu"); await pg2.locator('[role="menu"] button', { hasText: "Password lock" }).click(); await pg2.getByLabel("New password").fill("correct horse"); await pg2.getByLabel("Type it again").fill("correct horse");
  await pg2.locator("dialog label", { hasText: "can't be recovered" }).locator("input").check(); await pg2.click("text=Turn on the lock"); await pg2.waitForTimeout(3000);
  const readable = () => ["state.json", "state.json.bak"].filter((f) => /43210|140000|"profile"/.test(fs.readFileSync(DATA + "/" + f, "utf8")) || !/"cairnLock"/.test(fs.readFileSync(DATA + "/" + f, "utf8")));
  ok("with the lock on, state.json and state.json.bak are both encrypted", readable().length === 0, readable().join(" "));
  const pg3 = await (await b2.newContext()).newPage(); await pg3.goto("http://127.0.0.1:47831/"); await pg3.waitForSelector("text=Cairn is locked", { timeout: 15000 });
  await enter(pg3, "wrong horse"); ok("a new browser asks for the password, and a wrong one opens nothing", await pg3.locator("text=Cairn is locked").count() === 1);
  await enter(pg3, "correct horse"); ok("the right one opens the save from disk", (await pg3.evaluate(() => Cairn.state.profile.cash)) === 43210 && readable().length === 0);
  // A Cairn from before the lock leaves both files readable. The second locked copy brings the numbers back.
  const kept = fs.readFileSync(DATA + "/state.locked.json", "utf8"); ok("a second locked copy is on disk", /"cairnLock"/.test(kept) && !/43210|"profile"/.test(kept));
  await pg3.goto("about:blank"); for (const f of ["state.json", "state.json.bak"]) fs.writeFileSync(DATA + "/" + f, JSON.stringify({ onboarded: true, _updatedAt: Date.now() + 1000, profile: { income: 1, cash: 2 } }));
  const pg4 = await (await b2.newContext()).newPage(); await pg4.goto("http://127.0.0.1:47831/"); await pg4.waitForSelector("text=saved over your file", { timeout: 15000 }); await enter(pg4, "correct horse"); ok("after an older Cairn saved over the file, the password still brings the numbers back", (await pg4.evaluate(() => Cairn.state.profile.cash)) === 43210 && readable().length === 0, readable().join(" "));
  // A browser that missed a change to the lock can't undo it by saving.
  { const put = (o) => pg4.evaluate((body) => fetch("/api/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body }).then((r) => r.status), JSON.stringify(o)), disk = () => fs.readFileSync(DATA + "/state.json", "utf8"), before = disk(), mine = JSON.parse(before), plain = { onboarded: true, _updatedAt: Date.now(), profile: { cash: 3 } }, next = { ...mine, salt: "bmV3", pastLocks: [mine.salt] };
    const lock = await pg4.evaluate(() => fetch("/api/heartbeat").then((r) => r.json()).then((d) => d.lock)); ok("the launcher says which lock is on", lock === mine.salt, lock);
    ok("a readable save, or one under a lock it doesn't know, is refused", [await put(plain), await put({ ...mine, salt: "b3RoZXI=" })].join() === "409,409" && disk() === before);
    ok("a new password replaces the old one, and the old one can't come back", [await put(next), await put(mine)].join() === "200,409" && JSON.parse(disk()).salt === "bmV3");
    ok("a lock that was turned off is gone, and can't come back", [await put({ ...plain, pastLocks: [mine.salt, "bmV3"] }), await put(next)].join() === "200,409" && JSON.parse(disk()).profile.cash === 3 && !fs.existsSync(DATA + "/state.locked.json")); }
  await pg4.goto("about:blank");
  // 6. Closing the window: the launcher exits about 20 s after "bye".
  await pg2.goto("about:blank"); const t0 = Date.now();   // leaving the page runs its beforeunload "bye", as closing the window does
  const exitCode = await new Promise((r) => { const t = setTimeout(() => r("still running"), 45000); p.on("exit", (c) => { clearTimeout(t); r(c); }); });
  ok("launcher exits after the window closes", exitCode !== "still running", "exit " + exitCode + " after " + Math.round((Date.now() - t0) / 1000) + " s");
  await b2.close(); await stop(p);
  console.log(results.join("\n"));
  process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
})();
