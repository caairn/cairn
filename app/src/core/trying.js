/* Changes being tried, shared by Plan, Retirement and Pebble. They lie over the saved numbers and are never saved until kept.
   steps: Plan steps switched on. Their values are worked out again whenever the numbers under them change.
   changes: what Pebble was asked to try, and what the controls on Retirement are set to. base: the lists some of those were built from; if one changes, its try drops out. */
import { DID, clone, getPath, lay, patched } from "./engine.js";
import { getState, edit } from "./store.js";
import { getUI, show, cheer, toast } from "./ui.js";
import { checklist, mark } from "./plan.js";

const NONE = { steps: [], changes: {}, base: {} };
/* A try belongs to one set of numbers, so opening the sample household or your own starts over. */
const now = (state) => { const t = getUI().trying; return t && t.sample === !!state.isDemo ? t : NONE; };
const put = (t) => show({ trying: { ...t, sample: !!getState().isDemo } });
const switchedOn = (state) => { const { steps } = now(state); return steps.length ? checklist(state).open.filter((i) => i.tries && steps.includes(i.id)) : []; };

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
export function tryChanges(patch) {
  const state = getState(), t = now(state), base = { ...t.base }, taken = switchedOn(state).filter((i) => Object.keys(i.patch).some((path) => path in patch)).map((i) => i.id);
  for (const [path, v] of Object.entries(patch)) if (typeof v === "object" && !base[path]) base[path] = JSON.stringify(getPath(state, path));
  put({ steps: t.steps.filter((id) => !taken.includes(id)), changes: { ...t.changes, ...patch }, base });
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
  const state = getState(), patch = tryingPatch(state), steps = switchedOn(state);
  if (!patch) return;
  edit((d) => { lay(d, patch, DID); for (const i of steps) mark(d, i, "done"); }, "What you were trying");
  stopTrying();
  if (steps.length) cheer();
  toast(steps.length ? `Saved, and ${steps.length === 1 ? "that step is" : `those ${steps.length} steps are`} done.` : "Saved to your numbers.", true);
}
