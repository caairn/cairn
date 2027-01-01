/* The password lock. With it on, every save is encrypted before it's written: this browser's storage, the file Cairn.exe
   keeps, and new backups. The key is made from the password (PBKDF2-SHA-256, 600,000 rounds, the count OWASP's password
   storage guide gives) and used with AES-GCM, which also detects a changed file. The browser's own crypto does the work.
   Neither the password nor the key is ever written down, so nobody can recover a lost one.
   Locked saves have their own storage key, and Cairn.exe keeps them in a second file as well (state.locked.json). A Cairn from
   before the lock can't read either: it starts fresh and saves over state.json, and core/desktop.js then finds the locked copy.
   Every save lists the locks that were turned off or replaced on purpose (pastLocks, by salt), locked ones on the outside too.
   That tells the two cases apart, and lets Cairn.exe refuse a save from a browser that missed the change. */
import { C } from "./engine.js";
import { isCairns } from "../../engine/oldname.ts";

export const LOCKED = C.STORAGE_KEY + "_locked", LOCK_NOW = C.STORAGE_KEY + "_locknow", MIN = 8;
const ROUNDS = 600000, NAME = "AES-GCM", enc = new TextEncoder(), dec = new TextDecoder(), subtle = globalThis.crypto && crypto.subtle;
/* How to write to the disk, set by core/desktop.js when Cairn.exe is there. */
export const disk = { put: null, stop: () => {}, flush: async () => {} };
/* "Show me around" has been seen. It holds no numbers, so it stays readable when a lock goes on. */
export const GUIDED = "cairn_guided";
/* A readable save made after the lock was turned on, if there is one: by an older Cairn, or by this browser when the lock
   was turned on in another one (here). */
export const clash = { plain: null, here: false };

const toText = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const makeKey = async (password, salt, rounds) => subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, await subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]), { name: NAME, length: 256 }, false, ["encrypt", "decrypt"]);

export const isSealed = (o) => !!(o && typeof o === "object" && o.cairnLock && o.data);
export const canLock = () => !!subtle;
export const sealedHere = () => { try { const o = JSON.parse(localStorage.getItem(LOCKED) || "null"); return isSealed(o) ? o : null; } catch { return null; } };

let open = null;          // {key, salt, rounds} while unlocked
let last = "";            // the newest sealed save, as text
let busy = null, again = false;
export let turning = false;   // the lock is being changed by this window
/* The lock this window's saves are under, by its salt, or "". */
export const current = () => (open ? toText(open.salt) : "");
const ended = (salt) => [...new Set([...(C.state.pastLocks || []), salt].filter(Boolean))].slice(-20), retire = (salt) => { C.state = { ...C.state, pastLocks: ended(salt) }; };
export const isLocked = () => !!open;

/* What's readable from outside: that it's a Cairn save, when it was saved, the colors, and how the key is made. */
async function seal(state, k = open) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = await subtle.encrypt({ name: NAME, iv }, k.key, enc.encode(JSON.stringify(state)));
  return JSON.stringify({ app: "Cairn", cairnLock: 1, kdf: "PBKDF2-SHA-256", rounds: k.rounds, salt: toText(k.salt), pastLocks: state.pastLocks || [], iv: toText(iv), data: toText(new Uint8Array(data)), _updatedAt: state._updatedAt || 0, theme: state.theme });
}
/* Opens a sealed save. A wrong password and a damaged file look the same: both throw. */
async function unseal(o, k) { return JSON.parse(dec.decode(await subtle.decrypt({ name: NAME, iv: toBytes(o.iv) }, k.key, toBytes(o.data)))); }
async function keyFor(o, password) { const salt = toBytes(o.salt), rounds = Math.max(1, Math.min(1e7, Number(o.rounds) || ROUNDS)); return { key: await makeKey(password, salt, rounds), salt, rounds }; }
export const openSealed = async (o, password) => unseal(o, await keyFor(o, password));
/* A newer save from another window, with the key already in hand. Null when the password was changed there. */
export const openNewer = async (text) => { try { const state = await unseal(JSON.parse(text), open); last = text; return state; } catch { return null; } };

/* Takes the place of the plain save (engine saveState calls C.keep). Several changes in a row end in one save of the newest. */
function keep() {
  if (C.state.isDemo) return;
  if (busy) { again = true; return; }
  busy = (async () => {
    do {
      again = false; const k = open, text = await seal(C.state, k);
      if (open !== k) return;
      last = text; try { localStorage.setItem(LOCKED, text); } catch { /* storage is full or off */ }
      if (C.onSaved) C.onSaved();
    } while (again);
  })().catch(() => {}).finally(() => { busy = null; });
}
function hold(k, text) { open = k; last = text; C.keep = keep; C.sealed = () => last; }
/* Nothing may be written until the lock is open, or an empty save would replace the locked one. */
export function halt() { C.keep = () => {}; C.onSaved = null; disk.stop(); }
if (sealedHere()) C.keep = () => {};

/* Every readable copy Cairn keeps in this browser, from this version or an older one. */
export function wipePlain() { for (const k of Object.keys(localStorage)) if (isCairns(k) && k !== LOCKED && k !== LOCK_NOW && k !== GUIDED) localStorage.removeItem(k); }

async function install(password) {
  if (busy) await busy;
  const salt = crypto.getRandomValues(new Uint8Array(16)), k = { key: await makeKey(password, salt, ROUNDS), salt, rounds: ROUNDS };
  // A new password is a new lock, and the old one is over. This window's own state says so only once the change is made.
  const state = { ...C.state, pastLocks: ended(current()), _updatedAt: Date.now() }, text = await seal(state, k);
  // Prove the password opens it, and that there's room for it here, before anything readable goes away.
  if (JSON.stringify(await openSealed(JSON.parse(text), password)) !== JSON.stringify(state)) throw new Error("The encrypted copy didn't match, so nothing was changed.");
  try { localStorage.setItem(LOCKED + "_test", text); localStorage.removeItem(LOCKED + "_test"); } catch { throw new Error("This browser has no room for the encrypted copy, so nothing was changed."); }
  disk.stop();
  // Cairn.exe keeps the save before this one as a second file. Writing twice replaces that one too.
  if (disk.put) { if (!(await disk.put(text))) throw new Error("Cairn couldn't write to the file on this PC, so nothing was changed. Try again."); await disk.put(text); }
  localStorage.setItem(LOCKED, text); C.state = state;
  hold(k, text); wipePlain();
}
const alone = async (work) => { turning = true; try { return await work(); } finally { turning = false; } };
export const turnOn = (password) => alone(() => install(password));
export const isRight = async (password) => { try { await openSealed(JSON.parse(last), password); return true; } catch { return false; } };
export const turnOff = () => alone(async () => {
  if (busy) await busy;
  retire(current()); disk.stop(); open = null; C.keep = null; C.sealed = null;
  C.saveState(); localStorage.removeItem(LOCKED); last = "";
  if (disk.put) await disk.put(JSON.stringify(C.state));   // Cairn.exe lets go of its locked copy once this is written
});
/* Opens the locked save on this computer and makes it the current one. Throws when the password is wrong. */
export async function unlock(password) {
  const o = sealedHere(), k = await keyFor(o, password), state = await unseal(o, k);
  C.state = C.normalizeState(state); hold(k, JSON.stringify(o));
  // Put the locked save back over the readable one. Twice, since Cairn.exe keeps the one before.
  if (clash.plain) { clash.plain = null; wipePlain(); C.state._updatedAt = Date.now(); last = await seal(C.state); localStorage.setItem(LOCKED, last); if (disk.put) for (let i = 0; i < 2; i++) await disk.put(last); }
}
/* Forgets the key by starting the page over. The other windows do the same. */
export async function lockNow() {
  if (busy) await busy;
  await disk.flush(); halt();
  localStorage.setItem(LOCK_NOW, String(Date.now())); location.reload();
}
/* Gives up on a locked save. Used when the password is lost, or to erase everything. */
export function dropLock() {
  const o = sealedHere(); retire(current() || (o && o.salt));
  open = null; last = ""; clash.plain = null; C.keep = null; C.sealed = null; localStorage.removeItem(LOCKED);
}

/* Locks after some minutes without a key, click, scroll or touch. By the clock, so a computer that slept locks on waking. */
export function watchIdle() {
  let at = Date.now(); const seen = () => { at = Date.now(); };
  const check = () => { const after = Number(C.state.lockAfter ?? 15); if (open && after > 0 && Date.now() - at >= after * 6e4) lockNow(); };
  for (const e of ["pointerdown", "keydown", "wheel", "touchstart", "pointermove"]) addEventListener(e, () => { check(); seen(); }, { passive: true, capture: true });
  setInterval(check, 5000); document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
}
