/* Cairn.exe serves this page on 127.0.0.1. Through it the page saves to a file on the computer and can ask for prices.
   Opened as a plain file, or on the website, none of this runs. The calls are answered in src/CairnLauncher.cs. */
import { C } from "./engine.js";
import { LOCKED, disk as locks, clash, current, turning, isSealed, sealedHere, openNewer, wipePlain, halt } from "./lock.js";

const LOCAL = location.protocol === "http:" && location.hostname === "127.0.0.1";
let found = false, version = "", folder = "", timer = null, lock;
export const isDesktop = () => found;
export const dataFolder = () => folder;
const age = (o) => (o && o._updatedAt) || 0;
/* When the newest save this window has seen was made. A newer one in the file is from another browser. */
let seen = 0;
/* What to do with one (core/store.js). */
export const elsewhere = { take: () => false };

const get = async (path, ms = 1500) => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try { return await fetch(path, { cache: "no-store", signal: stop.signal }); } finally { clearTimeout(t); }
};
export const getJson = async (path, ms) => { const r = await get(path, ms); if (!r.ok) throw new Error(String(r.status)); return r.json(); };

/* Before the first draw: find Cairn.exe, and take the save on disk when it's newer than this window's copy. */
export async function connect() {
  if (!LOCAL) return;
  try {
    const ping = await getJson("/api/ping");
    if (ping.bridge !== "cairn") return;
    found = true; version = ping.appVersion || ""; folder = ping.folder || ""; lock = ping.lock;
  } catch { return; }
  let behind = false;
  try {
    // Nothing there yet, or a file that can't be read, counts as none: this window's copy stands.
    const read = (path) => getJson(path).catch(() => null), mine = C.state, here = sealedHere(), disk = await read("/api/state"), kept = await read("/api/locked");
    seen = age(disk);
    // A lock is on until some save says it was turned off or replaced. The one on the PC goes before one only this browser has.
    const over = [mine, here, disk, kept].flatMap((o) => (o && o.pastLocks) || []), live = [disk, kept, here].filter((o) => isSealed(o) && !over.includes(o.salt));
    const on = live.filter((o) => o.salt === live[0].salt).sort((a, b) => age(b) - age(a))[0], plain = disk && disk.profile ? disk : null;
    if (on) {
      if (on !== here) localStorage.setItem(LOCKED, JSON.stringify(on));
      C.state = C.defaultState(); halt();
      // Something readable is newer: an older Cairn saved over the file, or this browser saved before it knew about the lock.
      // The locked numbers stay, and the person decides.
      const newer = [plain, mine].filter((o) => o && !o.isDemo && age(o) > age(on)).sort((a, b) => age(b) - age(a))[0];
      if (newer) Object.assign(clash, { plain: newer, here: newer === mine }); else wipePlain();
    } else {
      if (here) { localStorage.removeItem(LOCKED); C.keep = null; }
      if (plain && (here || age(plain) > age(mine))) take(plain);
      behind = isSealed(disk);   // erased here a moment ago, and the file doesn't know yet
    }
  } catch { /* storage is off: this window's copy stands */ }
  C.onSaved = () => { if (C.state.isDemo) return; clearTimeout(timer); timer = setTimeout(write, 400); };
  Object.assign(locks, { put: (body) => send(body).then((r) => r.ok, () => false), stop: () => { clearTimeout(timer); timer = null; }, flush: async () => { if (timer) await write(); } });
  if (behind) write();
  addEventListener("pagehide", () => { if (timer) write(true); });
  stayAlive();
}
/* Makes a saved copy the current one, here and in this window's storage. */
export function take(state) {
  C.state = C.normalizeState(state); seen = Math.max(seen, age(state));
  if (!C.keep) try { localStorage.setItem(C.STORAGE_KEY, JSON.stringify(C.state)); } catch { /* storage is full or off */ }
}
async function write(leaving) {
  const late = leaving !== true && !C.state.isDemo && (await catchUp(true));   // the timer stays set until then, so closing the page still saves
  clearTimeout(timer); timer = null;
  if (late || C.state.isDemo) return;
  const body = C.sealed ? C.sealed() : JSON.stringify(C.state);
  // A page that is closing may only send 64 KB. A longer save is still in this window's storage, which wins next time.
  return send(body, leaving === true && body.length < 60000).catch(() => {});
}
async function send(body, keepalive = false) {
  seen = Math.max(seen, age(JSON.parse(body)));
  const r = await fetch("/api/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive });
  if (r.status === 409) startOver();
  return r;
}
/* Two browsers can have the same file open, such as the Cairn window and a tab in Chrome. Windows of one browser hear about
   each other's saves (core/store.js). Another browser's are found here, when a window gets focus and again before it writes,
   so an older window takes the newer numbers and never writes over them. `editing`: a change was about to be written. */
async function catchUp(editing) {
  const disk = await getJson("/api/state").catch(() => null);
  if (!disk || !(age(disk) > seen) || (!editing && timer)) return false;
  // Under another lock, or none where this window has one, the lock's own rules decide (send and stayAlive).
  if (isSealed(disk) ? disk.salt !== current() : current()) return false;
  const other = isSealed(disk) ? await openNewer(JSON.stringify(disk)) : disk;
  if (!other || !other.profile || !elsewhere.take(other, editing)) return false;
  seen = Math.max(seen, age(disk));
  return true;
}
/* The lock was turned on, off or to another password in another browser, and this window still saves the old way. */
function startOver() { halt(); location.reload(); }

/* Cairn.exe closes about 20 seconds after the last window says bye and nothing else checks in. When a newer
   Cairn.exe has taken over it answers with its own version, and the page reloads into the new app. */
function stayAlive() {
  const beat = () => getJson("/api/heartbeat").then((d) => {
    if (d.appVersion && version && d.appVersion !== version) return location.reload();
    // The unlock screen has a lock but no key yet, so any change there came from another browser.
    if (!turning && d.lock !== lock && (d.lock !== current() || (!current() && sealedHere()))) return startOver();
    if (!turning) { lock = d.lock; catchUp(); }
  }).catch(() => {});
  setInterval(beat, 15000); beat();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); }); addEventListener("focus", beat);
  addEventListener("beforeunload", () => navigator.sendBeacon("/api/bye"));
}

/* Where your numbers are kept, for the lines that say so. */
export const place = () => (found ? "on this PC" : "in this browser");
