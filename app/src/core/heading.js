/* Where the investments head with the steps on Plan done, for Overview's graph. */
import { C, model, patched, within } from "./engine.js";
import { cashFlow } from "./extras.js";
import { missing } from "./fields.js";
import { checklist } from "./plan.js";
import { movingOn } from "./spare.js";

const cache = new WeakMap();
/* mc: the simulation with the steps in it, or null when none of them moves it. spare: it has money left over each month put to work, every
   month, "all" of it or the "part" they didn't choose to keep. only: that's all there is in it. left: steps that aren't in it, because the "budget" can't cover them or what they'd take is "unknown". */
export function withSteps(state) {
  if (!cache.has(state)) cache.set(state, build(state));
  return cache.get(state);
}
function build(state) {
  const list = checklist(state), steps = list.open.filter((i) => i.tries && i.patch && !i.split), known = !missing(state, "cash").length;
  // The spare money step counts while it's open, under way, or set and waiting for a debt to be gone. Doing what it says never takes its gain away.
  const split = ([...list.open, ...list.under].find((i) => i.split) || {}).split || movingOn(state);
  let at = state, left = "";
  // In the order Plan has them. One that costs money each month needs money that's still free, and with a split, the split already says where it all goes.
  // Take-home pay stops at $0, so without any, a step that puts more in isn't free however it looks.
  for (const i of steps) {
    const next = patched(at, i.patch), [a, b] = [at, next].map((s) => ({ ...cashFlow(model(s)), puts: model(s).goal.contribAt(1) })), more = b.home < 1 && b.puts > a.puts + 1;
    if (!more && (b.free >= a.free - 5 || (known && !split && b.free >= -5))) at = next; else if (!split) left = known ? "budget" : "unknown";
  }
  const only = at === state;
  if (only && !split) return { mc: null, left };
  // Spare money goes to cash, debts and goals first and moves on as each one ends, so what goes in changes over the years. The tax on it later goes by where it ends up.
  const stages = split ? split.stages.map((x) => ({ from: x.from, to: x.to, m: model(patched(at, x.patch)) })) : [{ from: 0, to: Infinity, m: model(at) }], end = stages[stages.length - 1].m;
  const adds = (y) => stages.reduce((sum, x) => sum + (Math.max(0, Math.min(y * 12, x.to) - Math.max((y - 1) * 12, x.from)) / 12) * x.m.goal.contribAt(y), 0);
  return { mc: within(end.state, () => C.computeMonteCarlo(end.p, end.totals, 600, { adds })), left, spare: split && (split.kept >= 1 ? "part" : "all"), only: only && !!split };
}
