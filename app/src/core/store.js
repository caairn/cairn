/* The one place state changes. Views read with useStore() and change things with set(), edit() or apply(). */
import { useSyncExternalStore } from "react";
import { C, clone, patched, setPath, num } from "./engine.js";
import { sampleState, blankState, whole } from "./samples.js";
import { started } from "./fields.js";
import { isOldV3, fromV3 } from "./import-v3.js";
import { take, elsewhere } from "./desktop.js";
import { toast } from "./ui.js";
import { newMarks } from "./changes.js";
import { onYear } from "./taxyear.js";
import { flow, startPoint } from "./checkin.js";
import { withPlanRules } from "../plans/directory.js";
import { LOCKED, LOCK_NOW, sealedHere, isLocked, isSealed, openSealed, openNewer, dropLock, halt } from "./lock.js";

const MINE = C.STORAGE_KEY + "_mine";   // your own numbers, or a setup left partway, kept aside while you look at the sample
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const write = (key, v) => { try { v == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(v)); } catch { /* private window */ } };

let paused = false;          // the demo pauses saving
let undoStack = [];          // {state, label, key, at}
let aside = null;           // the same in memory: with the lock on, only here, since MINE is readable, and it holds where storage is off
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

// First run after the earlier single-file version: bring its numbers over.
let greeting = "";
if (!read(C.STORAGE_KEY) && !sealedHere()) {
  const old = read("cairn_state_v4");
  if (isOldV3(old) && old.mode === "app") {
    C.state = C.normalizeState(fromV3(old));
    C.saveState();
    greeting = "Brought over your numbers from the earlier version. Check them on Accounts.";
  }
}
export const takeGreeting = () => { const g = greeting; greeting = ""; return g; };

function commit(next, label, key) {
  next = onYear(whole(next));
  const now = Date.now(), top = undoStack[undoStack.length - 1];
  // Dragging one slider or typing in one box is one step back, not fifty.
  if (label !== null && !(key && top && top.key === key && now - top.at < 4000)) undoStack = undoStack.concat({ state: C.state, label, key, at: now }).slice(-40);
  else if (top && key) top.at = now;
  const past = [...new Set([...(next.pastLocks || []), ...(C.state.pastLocks || [])])]; if (past.length) next.pastLocks = past.slice(-20);   // a lock once taken off stays known, whatever is opened or erased
  C.state = next;
  snapshot(next);
  if (!paused) C.saveState();
  emit();
}
/* One mark per day: net worth, for the trend on Overview, and what's going into investments a year, for the check-in. */
function snapshot(s) {
  if (!s.onboarded || s.isDemo || paused) return;
  const d = new Date(), day = `${C.monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`, nw = Math.round(C.computeTotals().netWorth), pace = flow(s);
  s.history = (s.history || []).filter((h) => h.d !== day).concat({ d: day, nw, ...(pace == null ? {} : { in: Math.round(pace) }) }).slice(-1500);
  s.checkins = startPoint(s);
}

/* Another window saved something newer: this one takes it, so the older copy can't be written back over it.
   Undo starts over, since its steps belong to the numbers from before. */
function takeNewer(other) {
  if (paused || !other || !other.profile || !(num(other._updatedAt) > num(C.state._updatedAt))) return false;
  if (isLocked() && C.state.isDemo) { aside = other; return true; }
  take(other); undoStack = []; aside = null; emit();
  return true;
}
/* The same for a save made in another browser, which only the file shows. If a change here was about to be written over it, say so. */
elsewhere.take = (other, editing) => {
  if (paused) return false;
  if (C.state.isDemo) { if (isLocked()) aside = other; else write(MINE, other); return true; }
  take(other); undoStack = []; emit();
  if (editing) toast("Cairn was changed in another browser, and this window shows those numbers now. Make your last change again.", false, ["OK", () => {}]);
  return true;
};
/* Turning the lock on, off or to another password in one window starts the others over, so none keeps saving the old way. */
addEventListener("storage", async (e) => {
  const restart = () => { halt(); location.reload(); };
  if (e.key === C.STORAGE_KEY && !isLocked() && !sealedHere()) takeNewer(read(C.STORAGE_KEY));
  else if (e.key === LOCK_NOW && isLocked()) restart();
  else if (e.key === LOCKED) { if (!isLocked()) { if (!e.newValue || !C.keep) restart(); }   // C.keep without a key: the unlock screen, which reads the save when asked
    else { const other = e.newValue && (await openNewer(e.newValue)); if (other) takeNewer(other); else restart(); } }
});

/* The first look on a new day keeps a copy of the numbers as they were left, for "What changed" (core/changes.js), and
   the first one in January then moves on to the new tax year. Numbers from before there were check-ins get their starting point. A window left open over New Year does both when it's used again. */
export function markVisit() {
  const marks = newMarks(C.state), moved = withPlanRules(onYear(whole(marks ? { ...C.state, marks } : C.state)));
  const start = !moved.onboarded || moved.isDemo || (moved.checkins || []).length ? [] : startPoint(moved), next = start.length ? { ...moved, checkins: start } : moved;
  if (next !== C.state) { C.state = next; C.saveState(); }
}
export const watchYear = () => addEventListener("focus", () => { if (!paused && onYear(C.state) !== C.state) { markVisit(); emit(); } });

export const getState = () => C.state;
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, getState);

export function edit(recipe, label = "Change", key) {
  const next = clone(C.state);
  recipe(next);
  commit(next, label, key);
}
export const set = (path, value, label) => commit(patched(C.state, { [path]: value }), label || "Change", path);
/* Emptying a box takes the answer back, so results wait for it again instead of counting a 0. A save from before Cairn kept
   track counts everything as answered, so it starts keeping track here. also: other fields that go back with it, and to what. */
export const clear = (path, label, also = {}) => { const next = clone(C.state); setPath(next, path, 0); for (const k of Object.keys(also)) setPath(next, k, also[k]); if (!next.answered) next.answered = Object.fromEntries(Object.keys(next.profile).map((k) => ["profile." + k, 1])); for (const k of [path, ...Object.keys(also)]) delete next.answered[k]; commit(next, label || "Change", path); };
export const apply = (patch, label) => commit(patched(C.state, patch), label || "Change");

/* The step Undo would take back right now. */
export const lastStep = () => undoStack[undoStack.length - 1];
export const canUndo = () => (undoStack.length ? undoStack[undoStack.length - 1].label : "");
export function undo() {
  const last = undoStack.pop();
  if (!last) return "";
  C.state = onYear(Object.assign({}, last.state, { livePrices: C.state.livePrices, pastLocks: C.state.pastLocks }));   // undo never turns price requests on or off
  if (!paused) C.saveState();
  emit();
  return last.label;
}

/* Called before the sample takes the place of someone's own numbers, or of a setup left partway. With neither, an older copy goes. */
function putAside() {
  if (C.state.isDemo) return;
  aside = C.state.onboarded || started(C.state) ? C.state : null;
  if (!isLocked()) write(MINE, aside);
}
export function openSample() {
  putAside();
  undoStack = [];
  commit(C.normalizeState(sampleState(C.state.theme)), null);
}
export function closeSample() {
  const mine = (!isLocked() && read(MINE)) || aside;
  aside = null; write(MINE, null);
  undoStack = [];
  commit(mine ? C.normalizeState(mine) : freshState(), null);
}
const freshState = () => Object.assign(C.defaultState(), { theme: C.state.theme });
export function startBlank() {
  if (C.state.onboarded && !C.state.isDemo) return;
  undoStack = [];
  commit(blankState(C.state.theme), null);
}
export function eraseAll() {
  dropLock();
  aside = null; write(MINE, null);
  write("cairn_state_v4", null);
  undoStack = [];
  commit(freshState(), null);
}

/* With the lock on, a backup is the encrypted save, and opens with the same password. */
export function backupText() {
  return isLocked() ? C.sealed() : JSON.stringify(Object.assign({ app: "Cairn", savedAt: new Date().toISOString() }, C.state), null, 1);
}
/* Opens a backup from this version, any Cairn since v12, or the v3 single file. Throws on anything else. */
export function restore(file) {
  const raw = typeof file === "string" ? JSON.parse(file) : file;
  const parsed = isOldV3(raw) ? fromV3(raw) : raw && raw.profile ? raw : null;
  if (!parsed) throw new Error("That isn't a Cairn backup.");
  if (parsed.isDemo) putAside();   // a backup saved while the sample was open is the sample
  commit(withPlanRules(C.normalizeState(Object.assign({}, parsed, { onboarded: true, livePrices: C.state.livePrices }))), "Restore a backup");   // the price switch is this computer's choice
}
export { isSealed, openSealed };
export function holdSaving(on) { paused = on; if (!on && (isLocked() || !takeNewer(read(C.STORAGE_KEY)))) C.saveState(); }
/* Leaves the locked numbers behind and goes on with the ones an older Cairn saved. */
export function useOther(plain) { dropLock(); commit(C.normalizeState(plain), null); }
export function putState(state) { commit(state, null); }

/* Numbers never entered are unknown, not zero: results that depend on them show a dash. */
export const known = (state, ...paths) => !state.answered || paths.every((p) => state.answered[p.includes(".") ? p : "profile." + p]);
export function markAnswered(paths) {
  if (!C.state.answered) return;
  const left = paths.filter((p) => !C.state.answered[p]);
  if (left.length) edit((s) => left.forEach((p) => { s.answered[p] = 1; }), null);
}
export { setPath, num };
