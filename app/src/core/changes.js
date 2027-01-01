/* What changed since last time, and what each change did.
   A mark is a copy of the inputs as they stood at the end of an earlier visit. It's made when Cairn opens on a later day and
   something has changed since the mark before. Both sides are worked out with today's rules, so only the person's own
   changes count, never an update to Cairn. */
import { model, num, money, pct, clone } from "./engine.js";
import { missing, FIELDS, fullLabel, optionLabel } from "./fields.js";
import { settle } from "./explain.js";

const KEEP = 6, LISTS = ["holdings", "debts", "goals", "extraAccounts"], INPUTS = ["profile", ...LISTS, "answered"];
const inputs = (s) => Object.fromEntries(INPUTS.map((k) => [k, clone(s[k] ?? null)]));
const facts = (s) => JSON.stringify(["profile", ...LISTS].map((k) => s[k])), day = (t) => new Date(num(t)).toDateString();

/* Called once when the page opens, before anything is edited. A save with no real date can't be a mark. Returns the marks to keep, or null when there's nothing new. */
export function newMarks(s, now = Date.now()) {
  if (!s.onboarded || s.isDemo || num(s._updatedAt) < 1.5e12 || day(s._updatedAt) === day(now)) return null;
  const marks = s.marks || [], last = marks[marks.length - 1];
  if (last && facts(last) === facts(s)) return null;
  // Marks stay about a week apart, and the oldest one stays, so there's always a longer view to compare with.
  const near = marks.length > 1 && last.at - marks[marks.length - 2].at < 7 * 864e5, next = (near ? marks.slice(0, -1) : marks).concat({ at: num(s._updatedAt), ...inputs(s) });
  return next.length > KEEP ? [next[0], ...next.slice(1 - KEEP)] : next;
}
/* The marks worth comparing with: the ones that differ from now, newest first. */
export const marksFor = (s) => (s.marks || []).filter((k) => facts(k) !== facts(s)).reverse();

export const BALANCE = ["cash", "k401Balance", "k457Balance", "iraBalance", "iraRothBalance", "hsaBalance", "partnerK401Balance", "partnerIraBalance", "partnerIraRothBalance", "partnerHsaBalance"];
/* Home, vehicles and college savings only move net worth, which has its own list. */
const groupOf = (k) => (BALANCE.includes(k) ? "balances" : /^k401Match|^profitSharing/.test(k) ? "match" : /^partner(Match|Profit)/.test(k) ? "partnerMatch" : /^(homeValue|vehicleValue|collegeKids)$/.test(k) ? "" : FIELDS[k] || TITLES[k] ? k : "other");
const TITLES = { balances: "Account balances", match: "Your employer's match", partnerMatch: "Your partner's match", debts: "Debts", holdings: "Brokerage holdings", goals: "Goals", acctMix: "What your accounts hold", riskQuiz: "Your risk check", taxYear: "Tax year", other: "Other details" };
const read = (k, v, p) => { const f = FIELDS[k]; return !f ? "" : f.kind === "money" ? money(v) : f.kind === "pct" ? pct(v, 2) : f.kind === "choice" ? optionLabel(k, v) : String(v || "none"); };

/* What the person told Cairn for the first time since the mark. It was true all along, so it's filled in on both sides, never
   counted as a change. What a step or an offer set for the first time is a change. */
const MATCH = /^k401Match|^profitSharing/, OWNED = /^(homeValue|vehicleValue)$/;   // a home or car comes with its loan, so debts entered with one are filled in too
function fresh(state, mark) {
  if (!mark.answered || !state.answered) return [];
  const first = (k) => state.answered["profile." + k] === 1 && !mark.answered["profile." + k], keys = Object.keys(state.profile).filter(first);
  return keys.some((k) => MATCH.test(k)) && !Object.keys(mark.answered).some((k) => MATCH.test(k.slice(8))) ? [...new Set([...keys, ...Object.keys(state.profile).filter((k) => MATCH.test(k))])] : keys;
}

/* The changes between two sets of inputs, each as a patch that can be laid on by itself. */
function causes(a, b) {
  const out = new Map(), add = (key, title, detail, lay) => { const x = out.get(key) || { key, title, detail, lay: [] }; if (out.has(key) && detail !== null) x.detail = ""; x.lay.push(lay); out.set(key, x); };
  // A known raise that went away along with a change in pay (it arrived, or the job changed) is part of that change.
  const settled = num(a.profile.raisePay) > 0 && !num(b.profile.raisePay) && num(a.profile.income) !== num(b.profile.income);
  for (const k of new Set([...Object.keys(a.profile), ...Object.keys(b.profile)])) {
    if (JSON.stringify(a.profile[k]) === JSON.stringify(b.profile[k]) || ["activeAccounts", "name", "payPeriods", "partnerPayPeriods", "iraSplitPending"].includes(k)) continue;
    if (settled && /^raise(Pay|Year)$/.test(k)) { add("income", fullLabel("income", b.profile), null, (s) => { s.profile[k] = b.profile[k]; }); continue; }
    const g = groupOf(k); if (!g) continue;
    add(g, TITLES[g] || fullLabel(k, b.profile), FIELDS[k] ? `${read(k, a.profile[k])} to ${read(k, b.profile[k])}` : k === "taxYear" ? `${a.profile[k]} to ${b.profile[k]}` : "", (s) => { s.profile[k] = b.profile[k]; });
  }
  for (const k of LISTS) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { const g = k === "extraAccounts" ? "balances" : k; add(g, TITLES[g], "", (s) => { s[k] = b[k]; }); }   // money moved between accounts is one change
  return [...out.values()];
}

/* Net worth changes account by account, so these add up exactly. */
function worthParts(a, b) {
  const x = model(a).totals, y = model(b).totals, was0 = (k) => (!(x[k] > 0) && y[k] > 0 ? "Added" : ""), rows = [["Workplace plans", y.k401 - x.k401, was0("k401")], ["IRAs", y.ira - x.ira, was0("ira")], ["HSA", y.hsa - x.hsa, was0("hsa")], ["Brokerage", y.brokerageVal - x.brokerageVal, was0("brokerageVal")], ["Cash", y.cash - x.cash], ["Home and vehicles", y.homeValue + y.vehicleValue - x.homeValue - x.vehicleValue], ["College savings", y.college529 - x.college529]];
  const owed = (s) => new Map((s.debts || []).map((d) => [d.id, d])), was = owed(a), is = owed(b);
  for (const id of new Set([...was.keys(), ...is.keys()])) { const d = is.get(id) || was.get(id), by = num((was.get(id) || {}).balance) - num((is.get(id) || {}).balance); if (by) rows.push([d.name || "Debt", by, by > 0 ? "Paid down" : was.has(id) ? "Owed more" : "Added"]); }
  return rows.filter(([, v]) => Math.abs(v) >= 0.5).map(([title, by, detail]) => ({ title, by, detail: detail || "" }));
}

/* Lays the changes on one at a time and notes what each did to the figure, so the parts always add up to the whole. */
function stepParts(from, to, list, figure) {
  const rows = []; let at = from, last = figure(model(from));
  for (const c of list) { at = clone(at); c.lay.forEach((f) => f(at)); const now = figure(model(at)); rows.push({ title: c.title, detail: c.detail, by: now - last }); last = now; }
  const left = figure(model(to)) - last; if (Math.abs(left) > 0.05) rows.push({ title: "Everything else", detail: "", by: left });
  return rows;
}

const odds = (m) => Math.min(m.mc.successRatePct, 99.9);   // the most Cairn ever shows, so from, to and the change agree
const cache = new WeakMap();
/* Each figure that moved since a mark: from, to, and the parts. `added` names the first-time answers left out of it. */
export function changesSince(state, mark) {
  const kept = cache.get(state); if (kept && kept.mark === mark) return kept.out;
  const base = (x) => ({ ...state, marks: null, answered: state.answered, ...Object.fromEntries(["profile", ...LISTS].map((k) => [k, x[k]])) }), added = fresh(state, mark), loans = added.some((k) => OWNED.test(k)) ? state.debts.filter((d) => !(mark.debts || []).some((x) => x.id === d.id)) : [], before = base({ ...mark, debts: [...(mark.debts || []), ...loans], profile: { ...mark.profile, ...Object.fromEntries(added.map((k) => [k, state.profile[k]])) } }), after = base(state), a = model(before), b = model(after), list = causes(before, after), out = [];
  const had = (page) => !missing({ ...before, answered: mark.answered }, page).length && !missing(state, page).length;
  // Figures are rounded to `unit` first and the parts are made to fit, so what's on screen adds up.
  const put = (key, label, x, y, unit, parts) => {
    const from = Math.round(x / unit), to = Math.round(y / unit); if (from === to) return;
    const rows = settle(parts().map((r) => ({ ...r, v: r.by / unit })), to - from).filter((r) => r.v).sort((p, q) => Math.abs(q.v) - Math.abs(p.v));
    out.push({ key, label, from: from * unit, to: to * unit, by: (to - from) * unit, parts: rows.map((r) => ({ title: r.title, detail: r.detail, by: r.v * unit })) });
  };
  put("networth", "Net worth", a.totals.netWorth, b.totals.netWorth, 1, () => worthParts(before, after));
  if (had("retirement")) put("odds", "Odds your money lasts", odds(a), odds(b), 0.1, () => stepParts(before, after, list, odds));
  if (had("taxes")) put("takehome", "Take-home pay a month", a.tax.estTakeHomeMonthly, b.tax.estTakeHomeMonthly, 1, () => stepParts(before, after, list, (m) => m.tax.estTakeHomeMonthly));
  out.added = [...new Set([...added.filter((k) => groupOf(k) !== "other").map((k) => (MATCH.test(k) ? TITLES.match : fullLabel(k, state.profile))), ...loans.map((d) => d.name || "Debt")])];
  cache.set(state, { mark, out });
  return out;
}
