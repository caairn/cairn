/* Where the money left over each month could go: one split down the usual order, and what following it could add by retirement.
   Every amount is what it takes out of a month's spare money, found by working the whole tax out again with it in place. Money that
   skips tax costs less than what goes in, and a Roth or brokerage dollar costs a full one, so the amounts add up to the spare money. */
import { C, model, within, patched, num, money, pct, short as brief } from "./engine.js";
import { missing, noPay } from "./fields.js";
import { cashFlow } from "./extras.js";
import { goesIn, iraWay, iraWorth, matchMost, matchPct, planMost, put, taxedWhy, taxOf } from "./room.js";
import { matchUnknown } from "../plans/directory.js";

/* Take-home pay is an estimate, so a few dollars either way is even. Anything from SMALL up still gets a line in the split, and less than
   that doesn't: what's left after using it is then too little to bring the step back, even when saving before tax has lowered take-home pay. */
export const SMALL = 25;
export const even = (flow) => Math.max(SMALL, flow.home * 0.01);
const free = (state) => { const tax = taxOf(state); return { tax, free: cashFlow({ tax, p: state.profile, state }).free }; };

/* The most of one setting that `room` a month pays for. Tax credits can bend the cost, so whatever comes back has been tried. */
function fit(state, now, { path, from, to, step }, room) {
  const tryAt = (v) => { const next = put(state, path, v), after = free(next); return { v, next, after, cost: now.free - after.free }; }, all = tryAt(to);
  if (all.cost <= room + 0.005) return all;
  let lo = 0, hi = Math.ceil((to - from) / step), best = null;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2), at = tryAt(Math.round((from + mid * step) * 100) / 100); if (at.cost <= room + 0.005) { lo = mid; best = at; } else hi = mid; }
  return best;
}

/* ---------- What can take money, in order ---------- */
/* Things that end: a cushion filled, a debt gone, a goal reached. `need` is what they still take. */
function needsOf(m) {
  const { liq: l, totals: t, goals: g } = m, first = Math.max(0, l.essUsed - l.cash), list = [];
  if (first >= 1) list.push({ id: "starter", step: "act_starter_cash", label: "Cash, first month of essentials", need: first });
  if (t.highAprDebt >= 1) list.push({ id: "debt", step: "act_high_apr", label: "Debt at 7% APR or more", need: t.highAprDebt });
  if (l.cashGap - first >= 1) list.push({ id: "cushion", step: "act_emergency_cash", label: `Cash, up to ${l.targetMonths} months of essentials`, need: l.cashGap - first });
  for (const x of g.list) if (x.months != null && x.months <= 60 && num(x.monthly) >= 1) list.push({ id: "goal:" + x.id, goal: true, label: x.label, need: x.remaining, ...(x.months > 0 ? { monthly: x.monthly, left: x.months } : { late: x.pastDue ? "Its date has passed" : "It's due this month" }) });
  return list.filter((n) => !ended(m.state, n.step));
}
/* Lines someone has already said no to: not for them, or closed for good. */
const ended = (state, ...ids) => ids.some((id) => id && ((state.planSkip || {})[id] || (state.completedActions || {})[id] === "closed"));
/* An IRA or HSA ticked off in an older save with no amount beside it. It may well be funded, so the split leaves it out and asks. */
const ticked = (state) => [["act_hsa", "hsaAnnualContrib"], ["act_ira", "iraAnnualContrib"]].filter(([id, k]) => (state.completedActions || {})[id] === true && !num(state.profile[k]) && !(state.answered || {})["profile." + k]);

/* ---------- The split ---------- */
/* Accounts, each filled up to its limit. What's left of the limit depends on what the ones before it did, so each is asked for when its turn comes. */
const ira = (path, theirs) => (t, p, s, end) => { const way = iraWay(t, s, theirs, end); return { path, from: num(p[path]), to: way.to, step: 12, way, named: (v) => { const label = goesIn(way, v); return { label: (theirs ? "Partner's " : "") + label, way: { ...way, label } }; } }; };
/* Someone who said no to the match isn't asked for the rest either, while there's match left to get. */
const rest = (path, theirs) => (t, p, s) => { if (matchPct(t, p, theirs) && ended(s, theirs ? "act_partner_match" : "act_match")) return null; const name = theirs ? `your partner's ${t.partnerPlanName}` : `your ${C.planName(p)}`; return { path, from: num(p[path]), ...planMost(s, theirs), step: 0.1, label: `Rest of ${name}` }; };
const ACCOUNTS = [
  { id: "match", steps: ["act_match"], early: true, of: (t, p, s) => t.matchGap > 1 && { path: "k401DeferralPct", from: num(p.k401DeferralPct), to: matchMost(s, false, matchPct(t, p, false)), step: 0.1, label: `${C.planName(p)}, up to the full match` } },
  { id: "theirMatch", steps: ["act_partner_match"], early: true, of: (t, p, s) => t.partnerMatchGap > 1 && { path: "partnerDeferralPct", from: num(p.partnerDeferralPct), to: matchMost(s, true, matchPct(t, p, true)), step: 0.1, label: `Partner's ${t.partnerPlanName}, up to the full match` } },
  { id: "hsa", steps: ["act_hsa"], of: (t, p) => t.hsaEligible && t.hsaGap > 0 && { path: "hsaAnnualContrib", from: num(p.hsaAnnualContrib), to: Math.round(t.hsaLimit), step: 12, label: "HSA" } },
  { id: "ira", steps: ["act_ira"], of: ira("iraAnnualContrib", false) },
  { id: "theirIra", steps: [], of: ira("partnerIraAnnualContrib", true) },
  { id: "plan", steps: ["act_401k_max"], of: rest("k401DeferralPct", false) },
  { id: "theirPlan", steps: [], of: rest("partnerDeferralPct", true) },
];

/* One month's money, down the list. needs: what's still to be filled. caps: the most someone typed for a line, by its id. small: the least
   worth a line, lower when someone asks about a small sum. Saving before tax on a later line lowers the income a Roth IRA goes by, so
   that's looked at again with everything in place, and kept if it still holds. */
function place(base, total, needs, caps, small) {
  const way = (got, id) => iraWay(got.seen, base, id === "theirIra", got.tax), key = (w) => [w.label, w.to, w.direct].join(), one = fill(base, total, needs, caps, small);
  if (["ira", "theirIra"].every((id) => key(way(one, id)) === key(iraWay(one.seen, base, id === "theirIra")))) return one;
  const two = fill(base, total, needs, caps, small, one.tax);
  return two.rows.every((r) => !r.way || r.way.label !== "Roth IRA" || r.to <= Math.max(r.from, way(two, r.id).direct)) ? two : one;
}
function fill(base, total, needs, caps, small, end) {
  let now = { ...free(base), state: base }, left = total, seen;
  const rows = [], held = {}, blank = ticked(base).map(([id]) => id), room = (id) => (caps[id] == null ? left : Math.min(left, num(caps[id]))), open = (id) => caps[id] != null || left >= Math.max(small, 0.5);
  const move = (row, next) => { const after = next ? free(next) : null, cost = after ? now.free - after.free : row.cost; rows.push({ ...row, cost }); left -= cost; if (after) now = { ...after, state: next }; };
  const account = (a) => {
    if (a.id === "ira") seen = now.tax;
    let o = !ended(base, ...a.steps) && !a.steps.some((id) => blank.includes(id)) && open(a.id) && a.of(now.tax, now.state.profile, now.state, end); if (!o || o.to - o.from < o.step / 2) return;
    let got = room(a.id) > 0 ? fit(now.state, now, o, room(a.id)) : null;
    // held: an IRA amount kept out because the backdoor for it would be mostly taxed. An amount someone typed is theirs to choose.
    if (o.way && got && caps[a.id] == null && iraWorth(o.way, got.v) < got.v) { held[a.id] = got.v; o = { ...o, to: o.way.direct }; if (o.to - o.from < o.step / 2) return; got = fit(now.state, now, o, room(a.id)); }
    if (o.named) o = { ...o, ...o.named(got ? got.v : o.from) };
    const t = now.tax, u = got ? got.after.tax : t, all = caps[a.id] == null ? got : left > 0 ? fit(now.state, now, o, left) : null, most = all ? all.cost : 0;
    if (!got) { if (most > 0) rows.push({ ...o, id: a.id, limit: o.to, to: o.from, most, cost: 0, puts: 0, adds: 0 }); return; }
    const own = (x) => x.k401EmployeeAnnual + x.partnerK401Employee, theirs = (x) => x.k401EmployerMatch + x.partnerMatch;
    move({ ...o, id: a.id, limit: o.to, to: got.v, most, full: got.v === o.to, puts: (/Pct$/.test(o.path) ? own(u) - own(t) : got.v - o.from) / 12, adds: (theirs(u) - theirs(t)) / 12 }, got.next);
  };
  for (const a of ACCOUNTS) if (a.early) account(a);
  for (const n of needs) {
    if (!open(n.id)) continue;
    const from = num(now.state.profile.debtExtraMonthly), takes = n.left ? n.monthly : n.need * (1 - n.done) - (n.id === "debt" ? from : 0); if (takes < 1) continue;   // what already goes to a debt each month may cover it
    const most = Math.max(0, Math.min(left, takes)), cost = Math.max(0, Math.min(room(n.id), takes)), to = from + Math.floor(cost + 0.005);
    if (n.id !== "debt") move({ ...n, most, cost }); else move({ ...n, path: "debtExtraMonthly", from, to, most, cost: 0 }, put(now.state, "debtExtraMonthly", to));
  }
  for (const a of ACCOUNTS) if (!a.early) account(a);
  if (open("brokerage")) { const from = num(now.state.profile.planMonthlyContrib), add = Math.floor(room("brokerage") + 0.005); move({ id: "brokerage", label: "Brokerage account", path: "planMonthlyContrib", from, to: from + add, most: Math.floor(left), puts: add, cost: 0 }, put(now.state, "planMonthlyContrib", from + add)); }
  return { rows, held, left, seen, tax: now.tax, patch: Object.fromEntries(rows.filter((r) => r.path && Math.abs(r.to - r.from) > 0.001).map((r) => ["profile." + r.path, r.to])) };
}

/* How many months one of the things that end takes at an amount a month. A debt's own payments keep going, and its interest is counted. */
function monthsFor(state, n, amount) {
  if (n.id !== "debt") return amount > 0 ? n.need / amount : Infinity;
  const extra = num(state.profile.debtExtraMonthly) + amount, high = state.debts.filter((d) => !within(state, () => C.isMortgage(d)) && num(d.apr) >= 7 && num(d.balance) > 0).map((d) => d.id), { gone } = within(state, () => C.computeDebtPayoff(C.payoffDebts(), extra)).avalanche;
  return extra > 0 && high.every((id) => gone.some((x) => x.id === id)) ? Math.max(...gone.filter((x) => high.includes(x.id)).map((x) => x.months)) : Infinity;
}
/* The same money month after month: when something ends, what it took goes to the next line. sent: what this step already has going to
   a debt, which joins the rest once that debt is gone. short: what a month is short by, which comes out of that first. */
function stagesOf(base, total, caps, small, until, sent, short) {
  const stages = [], ends = num(base.profile.debtExtraMonthly) > 0 ? { debt: { from: 0 } } : {}; let open = needsOf(model(base)).map((n) => ({ ...n, done: 0, saved: 0 })), at = 0;
  const after = sent > 0 && put(base, "debtExtraMonthly", num(base.profile.debtExtraMonthly) - sent);
  for (;;) {
    const got = after && !open.some((n) => n.id === "debt") ? place(after, Math.max(0, total + sent - short), open, caps, small) : place(base, total, open, caps, small), cost = (n) => (got.rows.find((r) => r.id === n.id) || { cost: 0 }).cost;
    const takes = open.map((n) => (n.left ? n.left - at : monthsFor(base, n, cost(n)))), next = open.map((n, i) => (n.left ? takes[i] : takes[i] * (1 - n.done))), wait = Math.max(1, Math.ceil(Math.min(Infinity, ...next) - 0.01));
    for (const n of open) if (!ends[n.id] && cost(n) > 0) ends[n.id] = { from: at };
    if (!open.length || at + wait >= until) { stages.push({ ...got, from: at, to: Infinity, last: !open.length }); return { stages, ends }; }
    stages.push({ ...got, from: at, to: at + wait });
    at += wait;
    // A goal that couldn't be paid into on time needs more a month from here on, and whatever isn't there by its date is short.
    open = open.map((n, i) => { const behind = cost(n) < n.monthly - 0.5, saved = n.saved + cost(n) * wait; return n.left ? { ...n, saved, behind, monthly: behind && n.left > at ? (n.need - saved) / (n.left - at) : n.monthly } : { ...n, done: n.done + wait / takes[i] }; })
      .filter((n) => { const over = n.left ? n.left <= at : n.done > 0.995; if (over) ends[n.id] = { ...(ends[n.id] || { from: at }), to: at, short: !!n.behind }; return !over; });
  }
}

/* The whole split. choice: { total, caps }, what someone changed before using it. Money they said to leave alone last time
   (state.spare.kept) stays out until they ask for it, and what this step sent to a debt that's gone since comes back in (state.spare.debt),
   unless they've lowered the extra payment since, which makes the new amount their own. */
export function splitSpare(state, choice = {}) {
  const said = state.spare || {}, m0 = model(state), extra = num(state.profile.debtExtraMonthly), sent = extra >= num(said.debt) - 1 ? Math.min(extra, num(said.debt)) : 0, back = m0.totals.highAprDebt < 1 ? sent : 0, base = back > 0 ? put(state, "debtExtraMonthly", extra - back) : state;
  const m = model(base), flow = cashFlow(m), least = even(flow), kept = Math.max(0, Math.min(num(said.kept), flow.free)), room = Math.max(0, flow.free - kept), total = Math.max(0, Math.min(flow.free, choice.total ?? room)), years = m.goal.years;
  const { stages, ends } = stagesOf(base, total, choice.caps || {}, choice.total == null ? SMALL : Math.min(SMALL, total / 10), Math.max(1, years * 12), back > 0 ? 0 : sent, Math.max(0, -flow.free)), now = stages[0], own = back > 0 ? { "profile.debtExtraMonthly": extra - back } : {}, patchOf = (x) => ({ ...own, ...x.patch });
  const sum = (list) => list.reduce((a, r) => a + r.cost, 0);
  let before = 0; const rows = now.rows.map((r) => { const shown = Math.round(before + r.cost) - Math.round(before); before += r.cost; return { ...r, shown, ends: (ends[r.id] || {}).to }; });
  const out = { m, flow, back, sent, free: flow.free, kept, room, total, least, rows, left: Math.max(0, total - sum(now.rows)), patch: patchOf(now), sets: sum(now.rows.filter((r) => r.path)), holds: sum(now.rows.filter((r) => !r.path)), stages, ends, years,
    next: needsOf(m).filter((n) => ends[n.id] && (ends[n.id].from || ends[n.id].to) && !now.rows.some((r) => r.id === n.id)).map((n) => ({ ...n, ...ends[n.id] })), later: stages.length > 1 && stages[stages.length - 1].last ? stages[stages.length - 1] : null };
  // Worked out only when asked for: each stretch of months adds what its own amounts would, grown the way the projection grows money.
  let grown; Object.defineProperty(out, "projected", { get() { return (grown = grown || project(state, stages.map((x) => ({ ...x, patch: patchOf(x) })))); } });
  return out;
}
function project(state, stages) {
  const g = model(state).goal, r = g.realReturnPct / 100, goals = stages.map((x) => model(patched(state, x.patch)).goal);
  let more = 0;
  for (let y = 1; y <= g.years; y++) stages.forEach((x, i) => { const months = Math.max(0, Math.min(y * 12, x.to) - Math.max((y - 1) * 12, x.from)); if (months) more += (goals[i].contribAt(y) - g.contribAt(y)) * (months / 12) * Math.pow(1 + r, g.years - y); });
  return { now: g.projected, then: g.projected + more, more, early: goals[goals.length - 1].early };
}

/* Whether there's enough left over to ask about: everything it goes by is in, there's pay, and more is left than last time's answer covers. */
const found = new WeakMap();   // states never change in place, so each has one answer
export function spareMoney(state) {
  if (!found.has(state)) found.set(state, lookFor(state));
  return found.get(state);
}
const asks = (state) => !["taxes", "cash", "retirement"].some((k) => missing(state, k).length) && !noPay(state) && !!model(state).goal.years;
function lookFor(state) {
  if (!asks(state)) return null;
  const x = splitSpare(state);
  return x.room >= x.least ? x : null;
}

/* Once its amounts are set, the split is out of Plan, but what it sent to a debt still moves on when that debt is gone. That split, or null. */
export const movingOn = (state) => (num((state.spare || {}).debt) >= 1 && !(state.planSkip || {}).act_spare && asks(state) && !spareMoney(state) && model(state).totals.highAprDebt >= 1 ? splitSpare(state) : null);

/* Whether what's left is money they've chosen to keep spare, so no other step should ask for it either. */
export const keepsSpare = (state) => num((state.spare || {}).kept) > 0 && asks(state) && !spareMoney(state) && cashFlow(model(state)).free >= SMALL;

/* A line's name inside a sentence. */
export function called(r, x) {
  const theirs = /^their/.test(r.id), plan = theirs ? `your partner's ${x.m.tax.partnerPlanName}` : `your ${C.planName(x.m.p)}`;
  return { match: `${plan} for the full match`, theirMatch: `${plan} for the full match`, plan: `the rest of ${plan}`, theirPlan: `the rest of ${plan}`, starter: "a first month of cash", cushion: "your cash cushion", debt: "debt at 7% APR or more", hsa: "your HSA", brokerage: "a brokerage account" }[r.id] || (r.goal ? r.label : theirs ? `your ${r.label.replace("P", "p")}` : `a ${r.label.replace("Backdoor", "backdoor").replace("Traditional", "traditional")}`);
}
/* Whether a line does anything. Its cost can be nothing or less when a tax credit pays for it. */
export const used = (r) => (r.path ? r.to - r.from > 0.001 : r.cost >= 0.5);
/* What to say under a line. */
export const inMonths = (n) => new Date(new Date().getFullYear(), new Date().getMonth() + n, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
export const spell = (n) => (n < 24 ? `${n} month${n === 1 ? "" : "s"}` : `${(n / 12).toFixed(1).replace(/\.0$/, "")} years`);
/* What goes in is said only when it isn't the amount beside it. alone: nothing there says that amount is what take-home pay loses, so this does. */
export function lineNote(r, x, alone) {
  const year = x.m.tax.year, puts = Math.abs(r.puts - r.cost) < 1 ? "" : alone ? `${money(r.puts)} a month goes in${r.puts > r.cost ? ", because it skips tax" : ""}` : `${money(r.puts)} more a month goes in`;
  if (r.id === "brokerage") return x.rows.length > 1 ? (r.most - r.puts < 1 ? "Whatever's left" : "") : "No limit, and you can take it out at any age";
  if (r.id === "debt") return `${money(r.need)} owed${x.m.state.debts.filter((d) => num(d.apr) >= 7 && num(d.balance) > 0).length > 1 ? ", highest rate first" : ""}${r.ends ? `. Gone in about ${spell(r.ends)}` : ""}`;
  if (r.left) return r.cost < r.monthly - 0.5 ? `Needs ${money(r.monthly)} a month to be there by ${inMonths(r.left)}` : `${money(r.need)} to go by ${inMonths(r.left)}`;
  if (r.need) return `${r.late ? r.late + ". " : ""}${money(r.need)} to go${r.ends ? `, about ${spell(r.ends)}` : ""}`;
  if (/Pct$/.test(r.path)) return used(r) ? [`${pct(r.from, 1)} to ${pct(r.to, 1)} of pay`, r.cost < 0.5 ? `${money(r.puts)} a month goes in, and a tax credit covers it${r.adds >= 1 ? `. The employer adds ${money(r.adds)}` : ""}` : [puts, r.adds >= 1 && `${puts ? "the" : "The"} employer adds ${money(r.adds)}`].filter(Boolean).join(", and "), r.full && r.why === "employer" ? "Any more would push out money from the employer" : r.full && r.why === "pay" ? "The rest of that pay covers payroll tax, and some plans stop lower" : ""].filter(Boolean).join(". ") : `Stays at ${pct(r.from, 1)} of pay`;
  if (r.way && r.way.label === "Roth IRA" && r.way.direct < r.limit) return `${money(r.to)} a year. Your income allows ${money(r.way.direct)} straight in for ${year}`;
  return `${r.full ? `${money(r.to)} a year, the most ${r.way && r.way.pre && r.way.label === "Roth IRA" ? "your income allows " : ""}for ${year}${r.id === "hsa" ? ", with anything your employer adds" : ""}` : `${money(r.to)} a year. The most for ${year} is ${money(r.limit)}`}${puts && `. ${puts}`}`;
}
/* A backdoor is more than an amount to set, so its line says the rest of it, and any tax. */
export function backdoorNote(r, x) {
  if (!/Backdoor/.test(r.label)) return "";
  const taxed = (taxedWhy(r.way, r.id === "theirIra", r.to).match(/^about [\d.]+%/) || [""])[0];
  return `It goes in a traditional IRA, then ${r.id === "theirIra" ? "they" : "you"} convert it and file Form 8606. ${taxed ? `A${taxed.slice(1)} of it is taxed, which isn't counted here.` : "Any other pre-tax IRA money makes part of it taxed."}`;
}
/* A line that waits its turn: when it starts, and whether a goal's date comes first. */
export function waitNote(n) {
  if (n.left) return `From about ${inMonths(n.from)}. ${n.short ? `It won't all be there by ${inMonths(n.left)}` : `On time for ${inMonths(n.left)}`}`;
  if (!n.from) return `${money(n.need)}, gone by about ${inMonths(n.to)} with what you send now`;
  return `${money(n.need)}, from about ${inMonths(n.from)}${n.to ? ` to ${inMonths(n.to)}` : ""}`;
}

/* Putting more into a plan at work than the match needs, while an HSA or IRA has room: those two usually come first. */
export function pastMatch(m) {
  const t = m.tax, now = num(m.p.k401DeferralPct);
  return t.k401EmployeeAnnual > 1 && !matchUnknown(m.state) && t.matchGap <= 1 && now > t.k401FullMatchPct + 0.05 ? `You put ${pct(now, 1)} of pay into your ${C.planName(m.p)}, and ${t.k401FullMatchPct > 0 ? `${pct(t.k401FullMatchPct, 1)} gets the full match` : "there's no match on it"}.` : "";
}
/* Saving nobody has told Cairn about looks like spare money. The first of those still blank, as the place to add it. */
export const unsaidSaving = (m) => (ticked(m.state)[0] || [])[1] || (m.state.answered && ["iraAnnualContrib", "planMonthlyContrib", m.tax.hsaEligible && "hsaAnnualContrib"].find((k) => k && !m.state.answered["profile." + k])) || "";
/* Why an IRA line goes in the way it does, or isn't there, when income is over the line for a Roth. brief: what a line of the split doesn't
   already say, such as a backdoor that comes later, or that there's no IRA line at all (none). */
function iraNote(x, last, theirs) {
  const { m } = x, id = theirs ? "theirIra" : "ira", line = (rows) => rows.find((r) => r.id === id), r = line(last.rows), w = (r || {}).way || iraWay(m.tax, m.state, theirs, last.tax), whose = theirs ? " for your partner" : "", plan = theirs ? m.tax.partnerPlanType : m.tax.planType, share = (why) => why.replace(/, because.*/, "");
  if (r && /Backdoor/.test(r.label)) { const why = taxedWhy(w, theirs, r.to), first = line(x.rows), now = first && /Backdoor/.test(first.label);
    const say = [w.direct > 0 && w.direct < w.cap && `Your income allows only ${money(w.direct)} straight into a Roth IRA${whose}, so ${first && !now ? "once more than that goes in, " : ""}the split uses the backdoor, which has no income limit.`, why && `The backdoor${whose} would be ${why}. That tax isn't counted here.`].filter(Boolean).join(" ");
    return say && { say, brief: why && !now ? `The backdoor Roth IRA that comes later${whose} would be ${share(why)}. That tax isn't counted here.` : "" }; }
  if (!(w.pre && w.direct < w.cap && (last.held[id] || w.pre >= w.cap)) || num(m.p[theirs ? "partnerIraAnnualContrib" : "iraAnnualContrib"]) >= w.cap) return null;
  const why = taxedWhy(w, theirs, last.held[id]);
  return { none: !(w.direct > 0), brief: line(x.rows) ? "" : w.direct > 0 ? `Your income allows ${money(w.direct)} in a Roth IRA${whose} this year. A backdoor for more would be ${share(why)}.` : `There's no Roth IRA${whose} here. Your income is over the limit, and a backdoor would be ${share(why)}.`,
    say: `${w.direct > 0 ? `Your income allows ${money(w.direct)} in a Roth IRA${whose} this year. A backdoor for more` : `Your income is over the limit for a Roth IRA${whose}, and a backdoor`} would be ${why}.${["401k", "403b", "tsp", "457b"].includes(plan) ? ` If ${theirs ? "their" : "your"} plan at work takes rollovers, moving it there first clears the way.` : ""}` };
}
/* What someone should know before using the split, only when it's true for them. say: the whole of it, for Pebble. brief: the line that stays
   in sight on Plan, or nothing when a line of the split already says it. why: what more there is to read behind "Why, and the math". */
function notesOf(x) {
  const { m } = x, t = m.tax, last = x.later || x.stages[x.stages.length - 1], blank = ticked(m.state), off = (...ids) => ended(m.state, ...ids) || blank.some(([id]) => ids.includes(id)), short = (id, gap) => gap > 1 && !(last.rows.find((r) => r.id === id) || {}).full, match = x.rows.some((r) => /match$/i.test(r.id)), more = x.rows.some((r) => !/match$/i.test(r.id) && (/Pct$/.test(r.path) || r.way) && used(r)), past = pastMatch(m), under = m.goal.targetNestEgg - x.projected.then;
  const room = [t.hsaEligible && !off("act_hsa") && short("hsa", t.hsaGap) && "HSA", !off("act_ira") && !last.held.ira && short("ira", iraWay(t, m.state, false, last.tax).to - num(m.p.iraAnnualContrib)) && "IRA"].filter(Boolean);
  const iras = [off("act_ira") ? null : iraNote(x, last, false), t.partnerIraLimit > 0 ? iraNote(x, last, true) : null].filter(Boolean).map((n) => ({ ...n, why: true }));
  if (iras.length > 1 && iras.every((n) => n.none)) { iras[0].brief = "There's no Roth IRA here for either of you. Your income is over the limit, and a backdoor would be mostly taxed."; iras[1].brief = ""; }
  const it = blank.length > 1 ? "them" : "it", ticks = blank.map(([id]) => (id === "act_ira" ? "IRA" : "HSA")).join(" and "), kinds = `an IRA${t.hsaEligible ? ", an HSA" : ""} or a brokerage account`, first = `The ${room.join(" and ")} usually ${room.length > 1 ? "come" : "comes"} before the rest`;
  return [
    blank.length ? { say: `You ticked off your ${ticks} before, but there's no amount for ${it} here, so the split leaves ${it} out. Add what you put in, or that money looks spare.`, brief: `You ticked off your ${ticks} before, with no amount. Add what you put in, or it looks spare.` }
      : unsaidSaving(m) && { say: `You haven't said if you already put money in ${kinds}. If you do, add it first, or it looks like spare money here.`, brief: `Already putting money in ${kinds}? Add it first, or it looks spare.` },
    matchUnknown(m.state) && { say: "If your employer matches what you put in, getting all of it comes before the rest. Cairn doesn't know yet if yours does.", brief: "If your employer matches what you put in, that comes first." },
    past && room.length > 0 && { say: `${past} ${first} of it, so you could lower it to make room.`, brief: `${past} ${first}.` },
    ...iras,
    t.seNet > 0 && t.seType === "none" && { say: "You have income from your own business, so a solo 401(k) or a SEP IRA could take far more than an IRA. The split doesn't count on one.", brief: "With your own business, a solo 401(k) or a SEP IRA could take far more than an IRA." },
    under >= 1000 && m.goal.shortfall >= 1000 && { say: `Even with this you'd be about ${brief(under)} short of enough at ${m.goal.retireAge}. Working longer or spending less in retirement closes the rest.`, brief: `Still about ${brief(under)} short of enough at ${m.goal.retireAge}. Working longer or spending less in retirement closes the rest.` },
    x.projected.early && { say: `You plan to stop at ${m.goal.retireAge}, and most money in a 401(k) or IRA can't come out before 59½ without a 10% tax. Brokerage has no age limit${more ? `, and lowering ${match ? "the amounts past the match" : "the other amounts"} moves more there` : ""}.`, brief: "Most 401(k) and IRA money can't come out before 59½ without a 10% tax. Brokerage money can.", why: more }].filter(Boolean);
}
export const spareNotes = (x) => notesOf(x).map((n) => n.say);
export const spareBriefs = (x) => notesOf(x).map((n) => n.brief).filter(Boolean);
/* What waits behind "Why, and the math": how the order goes, why the boxes are smaller than what goes in, and any reason a short line leaves out. */
export const spareWhy = (x) => ["The order goes by how sure the return is. A match comes first, then cash, costly debt and goals with a date, and investing after those.", x.rows.some((r) => r.puts - r.cost >= 1) && "Some of this lowers your tax, so more goes in than your take-home pay drops. The boxes show the drop.", ...notesOf(x).filter((n) => n.why).map((n) => n.say)].filter(Boolean);
export const spareMath = (x) => { const { retireAge: age, targetNestEgg: enough } = x.m.goal, more = x.projected.more; return [more >= 1 && [`more by ${age}, on an average path`, brief(more)], enough >= 1 && [`is about enough at ${age}`, brief(enough)]].filter(Boolean); };
/* What to go and do for each line, in one sentence. */
export function spareSteps(x) {
  const of = (...ids) => x.rows.filter((r) => ids.includes(r.id) && used(r)), sum = (list) => money(list.reduce((a, r) => a + r.shown, 0)), goes = (r) => (Math.abs(r.puts - r.cost) < 1 ? money(r.shown) : money(r.puts)), out = [];   // the same dollars as in its box
  const plan = of("match", "plan"), theirs = of("theirMatch", "theirPlan"), cash = of("starter", "cushion"), goals = x.rows.filter((r) => r.goal && r.cost > 0), [debt] = of("debt"), [hsa] = of("hsa"), [bro] = of("brokerage");
  if (plan.length) out.push(["plan", `Change your ${C.planName(x.m.p)} from ${pct(plan[0].from, 1)} to ${pct(plan[plan.length - 1].to, 1)} of pay${x.m.tax.k401RothContribShare === 1 ? ", as Roth" : ""}`]);
  if (theirs.length) out.push(["theirs", `Change your partner's ${x.m.tax.partnerPlanName} from ${pct(theirs[0].from, 1)} to ${pct(theirs[theirs.length - 1].to, 1)} of pay`]);
  if (cash.length) out.push(["cash", `Send ${sum(cash)} a month to savings automatically`]);
  if (debt) out.push(["debt", `Send ${money(debt.to)} a month past the minimums to the highest rate`]);
  if (goals.length) out.push(["goals", `Set aside ${sum(goals)} a month for ${goals.map((r) => r.label).join(" and ")}`]);
  if (hsa) out.push(["hsa", `Set your HSA to ${money(hsa.to)} a year in payroll`]);
  for (const r of of("ira", "theirIra")) out.push([r.id, /Backdoor/.test(r.label) ? `${r.id === "ira" ? "IRA" : "Partner's IRA"}: ${taxedWhy(r.way) ? "" : "check there's no other pre-tax IRA money, "}put ${goes(r)} a month in a traditional IRA, convert it to Roth soon after, and file Form 8606` : `Set up ${goes(r)} a month into ${r.id === "ira" ? "your" : "your partner's"} ${r.label.replace("Partner's ", "")}`]);
  if (bro) out.push(["brokerage", `Set up ${money(bro.puts)} a month into a brokerage account`]);
  if (bro || of("ira", "theirIra").length) out.push(["invest", "Choose what the new money is invested in"]);
  return out;
}
