/* The monthly check-in: every balance typed again, then where the investments stand next to the forecast.
   Each one is kept in state.checkins (CheckIn in engine/types.ts). The first is only a starting point, taken from the balances
   already entered. From there the plan's line moves forward one check-in at a time: what it had, grown at the plan's own rate
   with prices rising (statements aren't in today's dollars), plus the money the plan had going in. What's already on the line
   never changes, so a later change of plan, or of Cairn's math, only bends it from then on.
   Cairn knows what was meant to go in, not what did. So that amount is an estimate until the person says, and everything it
   doesn't explain is put down to the market and anything else. */
import { C, model, within, num, money, pct, plural, clone, lay } from "./engine.js";
import { inWords, missing, stopped } from "./fields.js";
import { cashFlow } from "./extras.js";
import { matchUnknown } from "../plans/directory.js";
import { ticker, pricesOn, typePrice, bare } from "./prices.js";
import { LUMP, atCheckIn, fileTook, totalSaid, worthOf } from "./fit.js";

const DAY = 864e5, YEAR = 365.25, FIX = 10;   // within this many days, checking in again corrects the last one
const sum = (all) => all.reduce((a, v) => a + v, 0), last = (all) => all[all.length - 1], up = (v, step) => Math.ceil(v / step) * step;
export const list = (s) => s.checkins || [];
export const dayOf = (ms) => { const d = new Date(ms); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }); };

/* ---------- The balances ---------- */
/* One row for each balance to type. boxes: [key, label, kind, today's number, or null when it was never entered].
   invest: part of what's compared with the forecast. id: its name in a check-in, where every holding is under brokerage.
   also: keys of accounts to ask for that Cairn doesn't have yet, which a broker's file can bring (positions.js). */
export function rowsFor(s, also = []) {
  const p = s.profile, joint = p.filingStatus === "mfj", out = [], said = (k) => num(p[k]) > 0 || !s.answered || !!s.answered["profile." + k];
  const own = (k, title, when, sub = "") => { if (when || num(p[k]) > 0 || also.includes("p|" + k)) out.push({ id: k, title, sub, invest: k !== "cash", worth: Math.max(0, num(p[k])), known: said(k), boxes: [["p|" + k, title, "money", said(k) ? num(p[k]) : null]] }); };
  const roth = (k) => p[k] !== "traditional", puts = num(p.iraAnnualContrib) > 0, theirs = num(p.partnerIraAnnualContrib) > 0;
  own("cash", "Cash", true, "Checking, savings and money market");
  own("k401Balance", p.planType === "none" ? "Plan at work" : "Your " + C.planName(p), p.planType !== "none", s.planName || "");
  own("k457Balance", "Your 457(b)", num(p.k457DeferralPct) > 0);
  own("iraRothBalance", "Roth IRA", puts && roth("iraContribType")); own("iraBalance", "Traditional IRA", puts && !roth("iraContribType"));
  own("hsaBalance", "HSA", p.hsaType !== "none" && num(p.hsaAnnualContrib) > 0);
  if (joint) {
    own("partnerK401Balance", "Partner's plan at work", p.partnerPlanType !== "none" && num(p.partnerDeferralPct) > 0);
    own("partnerIraRothBalance", "Partner's Roth IRA", theirs && roth("partnerIraContribType")); own("partnerIraBalance", "Partner's traditional IRA", theirs && !roth("partnerIraContribType")); own("partnerHsaBalance", "Partner's HSA");
  }
  for (const a of s.extraAccounts) if (joint || a.owner !== "partner") out.push({ id: "x|" + a.id, title: a.label || "Old account", sub: "", invest: true, worth: num(a.balance), known: num(a.balance) > 0, boxes: [["x|" + a.id, a.label || "Old account", "money", num(a.balance) || null]] });
  s.holdings.forEach((h, i) => {
    const name = h.label || h.symbol, live = pricesOn(s) && ticker(h) && !h.priceOwn && num(h.price) > 0, price = num(h.price || h.avgCost);
    out.push({ id: "brokerage", title: name, sub: live ? `${money(price)} a share, a live price` : "", invest: true, worth: num(h.shares) * price, known: true,
      boxes: h.cls && num(h.shares) === 1 ? [[`h|${i}|price`, name, "money", price]] : [[`h|${i}|shares`, "Shares", "count", num(h.shares)], ...(live ? [] : [[`h|${i}|price`, "Price", "money", price]])] });
  });
  for (const d of s.debts) if (num(d.balance) > 0) out.push({ id: "d|" + d.id, title: d.name || "Debt", sub: "", owe: true, worth: num(d.balance), known: true, boxes: [["d|" + d.id, d.name || "Debt", "money", num(d.balance)]] });
  return out;
}
/* Puts typed balances into a copy of the state. typed: { key: number }. out: what a file takes from "Everything else", in place of a number
   they typed for it. What this does to the brokerage total is rules 3 and 6 in core/fit.js. */
export function withBalances(s, typed, out) {
  const d = clone(s), all = [...d.holdings]; if (!d.unsure) totalSaid(d);
  for (const [key, v] of Object.entries(typed)) {
    const [kind, id, part] = key.split("|");
    if (kind === "p") lay(d, { ["profile." + id]: v });
    else if (kind === "h") {
      const h = all[id], shares = part === "shares", put = (x) => { if (shares) x.shares = v; else typePrice(x, v); };
      if (v === num(shares ? h.shares : h.price || h.avgCost) || (h.id === LUMP && out !== undefined)) continue;
      if (h.id === LUMP) { put(h); totalSaid(d); } else atCheckIn(d, h, put, !shares && !(h.cls && num(h.shares) === 1));
    }
    else { const x = d[kind === "x" ? "extraAccounts" : "debts"].find((y) => y.id === id); x.balance = v; if (kind === "d" && !v) x.paid = true; }
  }
  if (out) fileTook(d, out);
  if (d.holdings.length > 1) d.holdings = d.holdings.filter((h) => h.id !== LUMP || worthOf(h) >= 1);
  return d;
}

/* ---------- What the plan has going in ---------- */
/* What has to be known before there's a forecast to compare with. */
export const waitsFor = (s) => { const need = missing(s, "retirement"); return stopped(s) ? need : need.filter((k) => ["income", "planType", "k401Balance", "k401DeferralPct"].includes(k)); };
/* The same in words, and where to fill it in. */
export function gaps(s) {
  const need = waitsFor(s), words = need.map((k) => inWords(k, s.profile).replace(/^your /, ""));
  return need.length ? { words: "your " + (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ` : "") + words[words.length - 1], go: [need.length > 1 ? "Add them" : "Add it", "setup:" + need[0]] } : null;
}
/* Dollars a year into investments, the employer's share too. Below zero once savings are being lived on. Null when it isn't known. */
export function flow(s) {
  if (waitsFor(s).length) return null;
  const m = model(s);
  return stopped(s) ? -m.goal.drawForAge(m.goal.age) : m.totals.totalAnnualSaved;
}
/* The same between two times. The daily history remembers each day's rate, so a raise in what you put in counts from the day it was made. */
export function goingIn(s, from, to) {
  const now = flow(s); if (now == null) return null;
  const at = (d) => { const [y, m, day] = d.split("-").map(Number); return new Date(y, m - 1, day).getTime(); };
  const log = (s.history || []).filter((h) => Number.isFinite(h.in)).map((h) => [at(h.d), h.in]).sort((a, b) => a[0] - b[0]);
  let pace = (last(log.filter(([t]) => t <= from)) || log[0] || [0, now])[1], t = from, total = 0;
  for (const [day, rate] of log) if (day > from && day < to) { total += pace * (day - t); t = day; pace = rate; }
  return (total + pace * (to - t)) / DAY / YEAR;
}
const rate = (s) => (1 + within(s, () => C.netReturn(s.profile))) * (1 + C.INFLATION_PCT / 100) - 1, grown = (s, v, days) => v * Math.pow(1 + rate(s), days / YEAR);

/* ---------- Keeping them ---------- */
function snap(s, at) {
  const t = model(s).totals, b = {};
  for (const r of rowsFor(s)) if (r.known) b[r.id] = Math.round((b[r.id] || 0) + r.worth);
  return { at, inv: Math.round(t.totalInvestments), cash: Math.round(t.cash), owe: Math.round(t.totalDebt), b, odds: missing(s, "retirement").length ? null : Math.round(model(s).mc.successRatePct * 10) / 10 };
}
/* Where the line starts: the balances as first entered. While they're still being put in, over the first days, it moves with them. */
export function startPoint(s, now = Date.now()) {
  const have = list(s), first = have[0], same = C.balanceSig(s) === s.balanceSig;
  if (have.length > 1 || (first && (same || now - first.at > FIX * DAY))) return have;
  const start = snap(s, same && num(s.balancesAt) > 1.5e12 ? Math.min(now, num(s.balancesAt)) : now);
  return Object.keys(start.b).length ? [start] : have;
}
/* An account that wasn't there last time was mostly there all along, so it isn't growth. Money that left another account for it,
   and grew a little on the way, doesn't count as new, and neither does one small enough to have been opened with this month's savings.
   found: the same for holdings in a brokerage account that was there already. */
function newlyAdded(was, now, due, found) {
  const own = (k) => k !== "cash" && !k.startsWith("d|"), fresh = ("brokerage" in was ? Math.max(0, found) : 0) + sum(Object.keys(now).filter((k) => own(k) && !(k in was)).map((k) => now[k])), left = sum(Object.keys(was).filter((k) => own(k) && !now[k]).map((k) => was[k]));
  return fresh - left > Math.max(0, num(due)) + left / 10 ? fresh - left : 0;
}
/* The check-ins a new one follows. One from the last few days gets corrected, so it isn't among them. */
export const isFix = (s, now = Date.now()) => list(s).length > 1 && now - last(list(s)).at < FIX * DAY;
export const before = (s, now) => (isFix(s, now) ? list(s).slice(0, -1) : list(s));
/* What a broker's file brought in that Cairn didn't have, less what was sold to buy it. */
function foundIn(was, s) {
  const held = (x) => { const out = {}; for (const h of x.holdings) if (!h.cls) { const t = bare(h.symbol), y = out[t] || (out[t] = { shares: 0, price: 0 }); y.shares += num(h.shares); y.price = num(h.price || h.avgCost); } return out; };
  const old = held(was), now = held(s), gained = (k) => (k in old ? Math.min(0, num((now[k] || {}).shares) - old[k].shares) * (now[k] || old[k]).price : now[k].shares * now[k].price);
  const lump = (x) => sum(x.holdings.filter((h) => h.id === LUMP).map(worthOf));   // the part Cairn only had as one total isn't new when the file lists it
  return Math.round(sum([...new Set([...Object.keys(old), ...Object.keys(now)])].map(gained)) - Math.max(0, lump(was) - lump(s)));
}
/* here, with the plan's line moved forward to it. by: how much more (or, below zero, less) went in than planned, in dollars that
   stayed invested. said: "yes", "less" or "more", or "" when nobody said. found: holdings from a file, less any said to be new money. */
export function follow(s, prev, here, { said = "", by = 0, found = 0 } = {}) {
  const due = goingIn(s, prev.at, here.at), added = newlyAdded(prev.b, here.b, due, found - Math.max(0, by)), known = due != null;
  return { ...here, said, ...(found > 0 && { found }), by: Math.round(by), added, due: known ? Math.round(due) : null, plan: known ? Math.round(grown(s, prev.plan ?? prev.inv, (here.at - prev.at) / DAY) + due + added) : null };
}
/* The check-ins with today's added, for a state that already has the new balances. was: the state before them. */
export function checkedIn(s, went, now = Date.now(), was = s) {
  const past = before(s, now), here = snap(s, now), found = Math.max(0, foundIn(was, s) + (isFix(s, now) ? num(last(list(s)).found) : 0));
  return past.concat(past.length ? follow(s, last(past), here, { ...went, found }) : here);
}

/* ---------- What it says ---------- */
export const nextDay = (s) => { const x = last(list(s)); if (!x) return null; const d = new Date(x.at); const m = d.getMonth() + 1; return new Date(d.getFullYear(), m, Math.min(d.getDate(), new Date(d.getFullYear(), m + 1, 0).getDate())).getTime(); };
export const isDue = (s, now = Date.now()) => !!last(list(s)) && now >= nextDay(s);
export const canCheck = (s, now = Date.now()) => list(s).length > 1 || (list(s).length === 1 && now - list(s)[0].at >= FIX * DAY);

/* What moved the investments from one check-in to the latest: a balance, then parts that add up to today's. */
function parts(s, from) {
  const all = list(s), here = last(all), start = all[from], later = all.slice(from + 1), due = sum(later.map((k) => k.due)), by = sum(later.map((k) => k.by)), added = sum(later.map((k) => k.added)), t = model(s).tax;
  const put = due + by, market = here.inv - start.inv - put - added, hoped = here.plan - (start.plan ?? start.inv) - due - added, helped = t.k401EmployerMatch + t.profitSharing + t.partnerMatch + t.partnerProfitSharing > 0;
  const rows = [{ label: `Invested on ${dayOf(start.at)}`, v: start.inv },
    (put || due) && { label: put < 0 ? "You took out" : helped ? "You and your employer put in" : "You put in", v: put, sub: by ? `${money(Math.abs(by))} ${(by < 0) === (due >= 0) ? "less" : "more"} than planned` : later.every((k) => k.said) ? "As planned" : "Estimated from your plan" },
    added && { label: later.some((k) => k.found) ? "Holdings Cairn didn't have before" : "Accounts you entered for the first time", v: added, sub: "Added to the plan too, so it isn't counted as growth" },
    { label: "The market and anything else", v: market, sub: `Your plan counted on about ${money(hoped)}` }].filter(Boolean);
  return { rows, put, market, hoped };
}
/* Where the plan's line has run from without a break. A check-in made while something was missing breaks it. */
const lineFrom = (s) => Math.max(0, list(s).findLastIndex((k) => k.plan == null));
export const sinceStart = (s) => { const from = lineFrom(s); return list(s).length - from > 2 ? { since: dayOf(list(s)[from].at), rows: parts(s, from).rows } : null; };

/* The latest check-in against the one before it and the plan, or null while there's only a starting point. */
export function outcome(s) {
  const all = list(s), here = last(all), prev = all[all.length - 2]; if (!prev) return null;
  const days = Math.max(1, Math.round((here.at - prev.at) / DAY)), since = dayOf(prev.at), out = { here, prev, days, since, rows: [], notes: [] };
  out.cash = here.cash - prev.cash; out.owe = here.owe - prev.owe;
  out.rose = s.debts.filter((d) => d.id !== s.profile.mortgageDebtId && here.b["d|" + d.id] - prev.b["d|" + d.id] >= 25).map((d) => ({ ...d, by: here.b["d|" + d.id] - prev.b["d|" + d.id] })).sort((a, b) => b.by - a.by)[0];
  if (!here.inv && !prev.inv && !here.due) return say(s, Object.assign(out, { kind: "plain", by: out.cash - out.owe }));
  if (here.plan == null) return say(s, Object.assign(out, { kind: "wait", by: here.inv - prev.inv, needs: gaps(s) }));
  const { rows, put, market, hoped } = parts(s, all.length - 2), gap = here.inv - here.plan;
  // How far apart the two can be and still be the same: 1% of the plan, or half a month of savings, since payday moves around.
  const near = Math.max(50, here.plan * 0.01, (Math.abs(here.due) / days) * 15), swing = prev.inv * (0.04 + 0.13 * C.modelStockPct(s.profile, model(s).goal.age) / 100) * Math.sqrt(days / YEAR);   // a year's usual swing for the plan's mix, as in the simulation
  Object.assign(out, { kind: "plan", rows, put, market, hoped, gap, verdict: Math.abs(gap) <= near ? "near" : gap > 0 ? "ahead" : "behind", odd: Math.abs(market - hoped) > 3 * swing + Math.abs(here.due) / 2 + 100 });   // odd: more likely a typo, or money that moved
  if (matchUnknown(s)) out.notes.push("Your employer's match isn't counted, since you haven't said if there is one.");
  return say(s, out);
}

/* The words: a headline, and the one thing to do. */
function say(s, x) {
  const { here, prev, since } = x, off = Math.abs(x.gap), signed = (v) => `${money(Math.abs(v))} ${v < 0 ? "down" : "up"}`;
  x.title = x.kind !== "plan" ? (Math.abs(x.by) < 1 ? `Nothing has moved since ${since}` : `You're ${signed(x.by)} since ${since}`) : x.verdict === "near" ? "You're right on your plan" : `You're ${money(off)} ${x.verdict} ${x.verdict === "ahead" ? "of " : ""}your plan`;
  x.sub = x.kind === "plan" ? `You have ${money(here.inv)} invested. Your plan expected ${money(here.plan)} by now.` : x.kind === "wait" ? `You have ${money(here.inv)} invested.` : "Counting your cash and what you owe.";
  x.todo = todo(s, x);
  return x;
}
function todo(s, x) {
  const { here, prev, since } = x, out = stopped(s), step = (title, text, go) => ({ title, text, go });
  if (x.kind === "wait") return x.needs ? step("Fill in what's missing", `Cairn can compare your balances with your plan once you add ${x.needs.words}.`, x.needs.go) : step("Nothing to change", "Your plan has the numbers it needs now, so your next check-in will be compared with it.");
  if (x.odd) return step("Check for money that moved", `This is further from your plan than the market usually takes it. If money moved in or out, pick More or Less in the check-in so it isn't counted as growth. If none did, there's nothing to change.`);
  // Money that didn't go in, as far as the market hasn't made up for it.
  const missed = Math.min(-sum(list(s).map((k) => num(k.by))), -num(x.gap));
  if (x.verdict === "behind" && missed >= 50) {
    if (out) return step("Check what you're taking out", `${money(missed)} more has come out than your plan has. If that will go on, change your yearly spending so your odds stay right.`, ["Change your spending", "setup:goalAnnualSpend"]);
    if (model(s).totals.highAprDebt > 0) return step("Get back to your usual amount", `${money(missed)} your plan counted on didn't go in. Paying off debt above 7% APR comes before extra investing on your Plan, so clear that before you make this up.`, ["See your debts", "goals"]);
    const each = up(missed / 12, 5), free = missing(s, "cash").length ? null : Math.floor(cashFlow(model(s)).free / 5) * 5, more = free == null ? each : Math.min(each, free), orElse = "If less will go in from now on, change that too so your forecast stays right.", go = ["Change what goes in", "setup:k401DeferralPct"];
    return more < 5 ? step("Get back to your usual amount", `${money(missed)} your plan counted on didn't go in, and nothing is left over in your month to make it up with. ${orElse}`, go)
      : step(`Put in ${money(more)} more a month`, `${money(missed)} your plan counted on didn't go in. This makes it up in ${plural(Math.ceil(missed / more), "month")}${free == null ? "" : " and fits what you have left each month"}. ${orElse}`, go);
  }
  if (x.rose) return step("Stop a debt from growing", `${x.rose.name || "A debt"} went up ${money(x.rose.by)} since ${since}.${num(x.rose.apr) > 0 && num(x.rose.apr) * x.rose.by >= 100 ? ` At ${pct(x.rose.apr, 1)}, that adds about ${money(x.rose.by * num(x.rose.apr) / 100)} of interest a year.` : ""}`, ["See your debts", "goals"]);
  if (prev.odds >= 80 && here.odds != null && here.odds < 80) return step("See what gets you back to 80%", `The odds your money lasts went from ${pct(prev.odds, 1)} to ${pct(here.odds, 1)} since ${since}. Retirement shows which change helps most.`, ["See what helps most", "retirement"]);
  if (x.kind === "plain") return step("Nothing to change", "Nothing is going into investments yet, so there's no forecast to compare with. Your next step is at the top of Overview.");
  const keep = out ? "Keep to the spending you planned." : here.due > 0 ? "Keep going with the steps on your Plan." : "", extra = sum(list(s).map((k) => num(k.by)));
  const why = x.verdict === "near" ? "What you have is about what your plan expected."
    : x.verdict === "ahead" ? (extra >= x.gap / 2 ? "You put in more than you planned." : "The market did better than your plan counts on, and it won't every year.")
    : `${here.said ? "The gap is" : `If ${out ? "you took out" : "you put in"} what you planned, the gap is`} the market.${here.odds != null ? " Your odds already allow for bad stretches." : ""}`;
  return step("Nothing to change", [why, keep].filter(Boolean).join(" "));
}

/* The two lines for the chart: what you had at each check-in, and the plan, carried on past today. */
export function progress(s) {
  const all = list(s), end = last(all), pace = flow(s);
  if (all.length < 2 || end.plan == null || pace == null) return null;
  const shown = all.slice(lineFrom(s)), days = Math.min(365, Math.max(61, (end.at - shown[0].at) / DAY / 3)), next = grown(s, end.plan, days) + (pace * days) / YEAR;
  return { points: shown.map((k) => ({ at: k.at, day: dayOf(k.at), you: k.inv, plan: k.plan ?? k.inv })), next: { at: end.at + days * DAY, plan: Math.max(0, Math.round(next)) }, rate: rate(s) * 100 };
}
