/* A crash, now or the year someone stops working. Retirement, Investing and Pebble all take one from here, so the odds, what softens it
   and what's safe to spend count the same fall. */
import { C, clone, model, num, within } from "./engine.js";
import { BALANCE } from "./changes.js";

const quiet = (state, crash) => within(state, () => C.computeMonteCarlo(state.profile, model(state).totals, 600, { quiet: true, crash }).successRatePct);
/* The same household with its investments worth `dollars` more or less. Every account moves by the same share, so what's taxed when it comes
   out stays in step. What was paid for the brokerage account doesn't change, so there's less gain in it to tax. */
export function moved(state, dollars) {
  const all = model(state).totals.totalInvestments, share = all > 0 ? Math.max(0, 1 + dollars / all) : 1, s = clone(state);
  for (const k of BALANCE) if (k !== "cash" && num(s.profile[k]) > 0) s.profile[k] = num(s.profile[k]) * share;
  for (const a of s.extraAccounts || []) a.balance = num(a.balance) * share;
  for (const h of s.holdings || []) h.shares = num(h.shares) * share;
  return s;
}
export const oddsAfter = (state, dollars) => quiet(moved(state, dollars));
/* 2008 or 2022 again, on what's held today. */
export const badYear = (m, id = "y2008") => within(m.state, () => C.stressTest({ us: m.port.us, intl: m.port.intl, bond: m.port.bond, cash: m.port.cashEq, crypto: m.port.crypto }).find((x) => x.id === id));

/* A year like 2008. none: there's nothing invested for it to take from, now or by the time work stops. pct is above zero for someone all in bonds or cash, which gained that year. when: "now", on what's held today, or "stop", the first year without pay, on the mix the plan holds by then.
   odds, mc and safe (what could be spent a year at 85 of 100) are each worked out when they're asked for. */
export function crash(state, when) {
  const m = model(state), p = state.profile, bare = m.totals.totalInvestments < 1;
  if (when === "stop") {
    const hit = { age: m.goal.retireAge, pct: within(state, () => C.crashAt(p, m.goal.retireAge)) };
    return { stop: true, none: bare && !Array.from({ length: m.goal.years }, (_, y) => m.goal.contribAt(y + 1)).some((v) => v > 1), pct: hit.pct, get odds() { return quiet(state, hit); }, get mc() { return within(state, () => C.computeMonteCarlo(p, m.totals, 600, { crash: hit })); }, get safe() { return within(state, () => C.computeSafeSpend(p, m.totals, 85, hit).spend); } };
  }
  const y = badYear(m), after = model(moved(state, y.dollars));
  return { stop: false, none: bare, pct: y.pct, dollars: y.dollars, get odds() { return quiet(after.state); }, get mc() { return after.mc; }, get safe() { return after.safe.spend; } };
}
