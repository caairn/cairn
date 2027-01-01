/* The tested v22.8 engine, now in TypeScript: one source for the tax, retirement and plan math.
   Load order matters. Everything hangs off window.Cairn, which reads and writes C.state. */
import "../../engine/data.ts";
import "../../engine/tdf.ts";
import "../../engine/states.ts";
import "../../engine/engine.ts";
import "../../engine/life.ts";

export const C = window.Cairn;

export const num = (v) => Number(v) || 0;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const money = (v) => C.fmtMoney(Math.round(num(v)));
export const pct = (v, d = 0) => num(v).toFixed(d).replace(/\.0+$/, "") + "%";
export const short = (v) => {
  const n = num(v), a = Math.abs(n), s = n < 0 ? "-$" : "$";
  return a >= 1e6 ? s + (a / 1e6).toFixed(2) + "M" : a >= 1e5 ? s + Math.round(a / 1e3) + "k" : a >= 1e4 ? s + (a / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : s + Math.round(a).toLocaleString("en-US");
};
/* Simulated odds never read as a certainty. */
export const oddsPct = (v) => (num(v) >= 99.5 ? "99%+" : pct(v));
export const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
/* Whose: Boeing's, Lowe's, Food Markets'. */
export const whose = (name) => (/'s$/.test(name) ? name : /s$/i.test(name) ? name + "'" : name + "'s");
export const months = (m) => (m < 24 ? plural(Math.round(m), "month") : (m / 12).toFixed(1).replace(/\.0$/, "") + " years");

/* Runs fn with another state in place, then puts the live one back. The engine is synchronous. */
export function within(state, fn) {
  const live = C.state;
  C.state = state;
  try { return fn(); } finally { C.state = live; }
}

/* Every result for a state, worked out once and only when asked for. States are never changed in place,
   so the state object itself is the cache key. */
const cache = new WeakMap();
const parts = {
  tax: (p) => C.computeTaxProfile(p),
  totals: () => C.computeTotals(),
  port: () => C.computePortfolioBreakdown(),
  liq: () => C.computeLiquidity("current"),
  debt: (p) => C.computeDebtPayoff(C.payoffDebts(), num(p.debtExtraMonthly)),
  debtBase: () => C.computeDebtPayoff(C.payoffDebts(), 0).avalanche,
  goal: (p, m) => C.computeRetirementGoal(p, m.totals),
  mc: (p, m) => C.computeMonteCarlo(p, m.totals, 600, {}),
  safe: (p, m) => C.computeSafeSpend(p, m.totals, 85),
  alone: (p, m) => C.computeSurvivor(p, m.totals),
  // Two things that could go wrong: Social Security paying what its fund could cover, and years of care late in life.
  cut: () => within(patched(C.state, { "profile.ssCutPct": 100 - C.SS_SHORT.payable }), () => C.computeMonteCarlo(C.state.profile, C.computeTotals(), 600, { quiet: true }).successRatePct),
  care: (p, m) => C.computeMonteCarlo(p, m.totals, 600, { quiet: true, care: C.CARE }).successRatePct,
  ss: (p) => C.computeSocialSecurityComparison(p),
  rmd: (p, m) => C.computeRmdProjection(p, m.totals),
  risk: () => C.scoreRisk(),
  fee: () => C.effectiveFee(),
  plan: () => C.buildSixPagePlan(),
  goals: (p) => C.computeGoals(p),
  protect: (p, m) => C.computeProtection(p, m.totals, m.tax),
  estate: (p, m) => C.computeEstate(p, m.totals),
  mortgage: (p, m) => C.computeMortgage(p, m.totals),
};
export function model(state = C.state) {
  let m = cache.get(state);
  if (m) return m;
  m = { state, p: state.profile };
  for (const key of Object.keys(parts)) {
    let done = false, value;
    Object.defineProperty(m, key, {
      get() { if (!done) { value = within(state, () => parts[key](state.profile, m)); done = true; } return value; },
    });
  }
  cache.set(state, m);
  return m;
}
// The engine asks for its own simulation while it builds the plan.
C.M = { mc: () => model(C.state).mc, reset() {} };

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const getPath = (o, path) => path.split(".").reduce((x, k) => (x == null ? x : x[k]), o);
export function setPath(o, path, value) {
  const keys = path.split("."), last = keys.pop();
  let x = o;
  for (const k of keys) x = x[k] == null || typeof x[k] !== "object" ? (x[k] = {}) : x[k];
  x[last] = value;
}
/* Changes some paths of a state: lay(copy, {"profile.retireAge": 60}). A first answer is marked 1 when the person told Cairn
   something that was true all along, and DID when a step or an offer changed it, so "What changed" counts it. */
export const DID = 2;
export function lay(state, patch, how = 1) {
  for (const [path, value] of Object.entries(patch)) {
    setPath(state, path, value);
    if (state.answered && path.startsWith("profile.")) state.answered[path] = Math.max(how, num(state.answered[path]));
  }
  return state;
}
/* The same on a copy, which is how a change gets tested. */
export const patched = (state, patch) => lay(clone(state), patch);
