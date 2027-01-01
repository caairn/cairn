/* Changes being tried, shared by Plan, Retirement and Pebble. They lie over the saved numbers and are never saved until kept.
   steps: Plan steps switched on. Their values are worked out again whenever the numbers under them change.
   changes: what Pebble was asked to try, and what the controls on Retirement are set to. base: the lists some of those were built from; if one changes, its try drops out.
   split: the split of spare money some of them came from, when Pebble gave it. */
import { DID, clone, getPath, lay, patched } from "./engine.js";
import { getState, edit } from "./store.js";
import { getUI, show, cheer, toast } from "./ui.js";
import { checklist, mark, sentToDebt, spareItem } from "./plan.js";
import { splitSpare, SMALL } from "./spare.js";

const NONE = { steps: [], changes: {}, base: {} };
/* A try belongs to one set of numbers, so opening the sample household or your own starts over. */
const now = (state) => { const t = getUI().trying; return t && t.sample === !!state.isDemo ? t : NONE; };
const put = (t) => show({ trying: { ...t, sample: !!getState().isDemo } });
const switchedOn = (state) => { const { steps } = now(state); return steps.length ? checklist(state).open.filter((i) => i.tries && steps.includes(i.id)).map((i) => withAmounts(state, i)) : []; };
/* The spare money step with the amounts someone typed on it. They're for one sum of spare money, so they go when that changes. */
let split = {};
const typedFor = (state, item) => { const c = getUI().spare; return c && c.sample === !!state.isDemo && c.free === Math.round(item.split.free) ? c : null; };
export function withAmounts(state, item) {
  const typed = item.split && typedFor(state, item); if (!typed) return item;
  if (split.item !== item || split.typed !== typed) split = { item, typed, next: { ...item, ...spareItem(splitSpare(state, typed)), order: item.order } };
  return split.next;
}
/* change: { total } or { caps: { ira: 300 } }. A line set back to the most it can take has no limit of its own. */
export function typeAmount(state, item, change) {
  const was = typedFor(state, item) || { caps: {} }, caps = { ...was.caps, ...change.caps };
  for (const [id, v] of Object.entries(caps)) if (v == null) delete caps[id];
  const total = "total" in change ? change.total : was.total;
  show({ spare: total == null && !Object.keys(caps).length ? null : { sample: !!state.isDemo, free: Math.round(item.split.free), total, caps } });
}

export const isTrying = (state, id) => now(state).steps.includes(id);
/* Those changes, without what's already saved or out of date. */
export function askedFor(state) {
  const { changes, base } = now(state), patch = {};
  for (const [path, v] of Object.entries(changes)) { const saved = JSON.stringify(getPath(state, path)); if (saved !== JSON.stringify(v) && (!(path in base) || saved === base[path])) patch[path] = v; }
  return patch;
}
/* Everything being tried as one patch, or null. */
export function tryingPatch(state) {
  const patch = Object.assign({}, ...switchedOn(state).map((i) => i.patch), askedFor(state));
  return Object.keys(patch).length ? patch : null;
}
/* The state with the tries on it, kept so its simulation runs once. */
let last = {};
export function triedState(state) {
  const patch = tryingPatch(state), key = JSON.stringify(patch);
  if (!patch) return state;
  if (last.state !== state || last.key !== key) last = { state, key, next: patched(state, patch) };
  return last.next;
}

/* A step and a change on the same input can't both hold, so the newer one wins. */
export function tryStep(item) {
  const t = now(getState()), on = t.steps.includes(item.id), changes = clone(t.changes);
  if (!on) for (const path of Object.keys(item.patch)) delete changes[path];
  put({ ...t, changes, steps: on ? t.steps.filter((id) => id !== item.id) : t.steps.concat(item.id) });
}
export function tryChanges(patch, split) {
  const state = getState(), t = now(state), base = { ...t.base }, taken = switchedOn(state).filter((i) => Object.keys(i.patch).some((path) => path in patch)).map((i) => i.id);
  for (const [path, v] of Object.entries(patch)) if (typeof v === "object" && !base[path]) base[path] = JSON.stringify(getPath(state, path));
  put({ steps: t.steps.filter((id) => !taken.includes(id)), changes: { ...t.changes, ...patch }, base, split: split || t.split });
}
/* Takes one change back out, whatever switched it on. */
export function dropChanges(paths) {
  const state = getState(), t = now(state), changes = clone(t.changes), taken = switchedOn(state).filter((i) => Object.keys(i.patch).some((path) => paths.includes(path))).map((i) => i.id);
  for (const path of paths) delete changes[path];
  put({ ...t, changes, steps: t.steps.filter((id) => !taken.includes(id)) });
}
/* Saves one of the changes and leaves the rest being tried, for a slider that stands on its own. */
export function keepOne(path) {
  const v = askedFor(getState())[path];
  if (v === undefined) return;
  edit((d) => { lay(d, { [path]: v }, DID); }, "What you were trying");
  dropChanges([path]);
  toast("Saved to your numbers.", true);
}
export const stopTrying = () => show({ trying: null });
/* Saves what's being tried and closes the steps in it. */
export function keepTrying() {
  const state = getState(), patch = tryingPatch(state), steps = switchedOn(state), { split: x } = now(state);
  if (!patch) return;
  // A split tried from Pebble leaves the same notes behind as the step on Plan. For part of the money, that's only what went to a debt.
  const given = x && Object.entries(x.patch).length > 0 && Object.entries(x.patch).every(([path, v]) => patch[path] === v) ? x : null, whole = given && given.room - given.total < SMALL;
  if (whole) steps.push(spareItem(given));
  edit((d) => { lay(d, patch, DID); for (const i of steps) mark(d, i, "set"); if (given && !whole) d.spare = { ...d.spare, debt: sentToDebt(given) }; }, "What you were trying");
  stopTrying();
  if (steps.length) cheer();
  toast(steps.some((i) => i.split && i.split.holds >= 1) ? "Saved. Your spare money step stays under way until your cash or goals catch up." : steps.length ? `Saved, and ${steps.length === 1 ? "that step is" : `those ${steps.length} steps are`} done.` : "Saved to your numbers.", true);
}
