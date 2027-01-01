/* Does what you hold fit your risk level? Everything together is the answer that counts, since one bold account is fine when the rest
   balance it. Each account gets the same comparison under it. The target is the engine's: risk level, age and retirement age.
   Stocks here means anything that can fall hard, so crypto counts as stocks, and cash inside an account counts with bonds.
   Target-date funds: DOL and SEC say to weigh the fund's mix against your own risk and your other accounts, as well as its date. */
import { C, within, model, num, money } from "./engine.js";
import { known } from "./store.js";

/* THE BROKERAGE TOTAL, in one place. Setup asks only what the account is worth, kept as one holding with the id below. They can list what's
   in it on Accounts, and "Everything else" is what isn't listed yet.
   1. Listed for the first time: it comes out of "Everything else", so the account is worth the same. That goes for a ticker's first price too.
   2. A live price: the account moves with it, and "Everything else" doesn't.
   3. A broker's file has more than was listed: that much comes out of "Everything else", never below 0, less what went in since (extraIn in
      core/positions.js).
   4. A listed holding changed or taken off by hand: a mistake put right, so the total stands, or news, so the total moves. Only they know, so
      Accounts asks if the total is still the same. Until they answer, it is.
   5. More listed than the total: Accounts says by how much, until a holding is put right or they say that's the total.
   6. A check-in: its numbers are today's, so the account moves with them. A new amount for "Everything else" is the total said again, which
      ends 4 and 5. Same doesn't, and neither does what a file leaves. Shares or amounts put right in one while 5 is open are 4.
   Once "Everything else" is used up and nothing is unanswered, the list is the account. There's nothing to ask, so Accounts says what it's
   worth after each change by hand.
   unsure: { over: how far the list is past the total, rest: "Everything else" if the total has moved, moved: the total isn't the one shown before }.
   tookAt: the price a holding came out of "Everything else" at, so shares typed by mistake give back what they took and nothing they gained. */
export const LUMP = "h_all", lumped = (s) => s.holdings.length === 1 && s.holdings[0].id === LUMP, unlisted = (s) => s.holdings.some((h) => h.id === LUMP);
const priceOf = (h) => num(h.price || h.avgCost), lumpOf = (s) => s.holdings.find((h) => h.id === LUMP);
export const worthOf = (h) => num(h.shares) * priceOf(h), brokerage = (s) => s.holdings.reduce((a, h) => a + worthOf(h), 0);
/* The names in a row. "Everything else" keeps its capital only when it comes first. */
export const named = (all) => all.map((h, i) => (i && h.id === LUMP ? "everything else" : h.label || h.symbol));
/* Nobody has said what's in "Everything else". The math has to count it as something, so it's US stocks until they list what it holds, and
   the form says so. It's marked as a fund, so it's never taken for a lot of money in one company. */
export function lumpIn(d) {
  if (!lumpOf(d)) { d.holdings.push({ id: LUMP, symbol: "BROKERAGE", label: "Brokerage", cls: "us", shares: 1, price: 0, avgCost: 0 }); d.symbolMeta.BROKERAGE = { type: "fund" }; }
  return lumpOf(d);
}
/* The total has just been said, so nothing is open, and what each holding took counts from today's prices. */
export function totalSaid(d) { delete d.unsure; for (const h of d.holdings) delete h.tookAt; }
/* What's left to list if the total stands, below zero once it's past, and what would be if it has moved. Null when the list is the account. */
function room(d) {
  const h = lumpOf(d), q = d.unsure;
  return (h && num(h.price) >= 1) || q ? { left: h ? num(h.price) : -num(q.over), rest: q ? num(q.rest) : num(h.price), moved: !!q && !!q.moved } : null;
}
function leave(d, left, rest, moved) {
  if (left >= 1) { const h = lumpIn(d); h.price = left; h.label = lumped(d) ? "Brokerage" : "Everything else"; } else d.holdings = d.holdings.filter((h) => h.id !== LUMP);   // under a dollar is rounding
  if (left <= -1 || Math.abs(Math.max(0, left) - rest) >= 1) d.unsure = { over: Math.max(0, -left), rest, ...(moved && { moved: 1 }) }; else delete d.unsure;
}
/* Rule 1, once h is on the list. Returns what's left, or null when there's no total to keep to. */
export function listed(d, h) {
  const x = room(d), worth = worthOf(h); if (!x) return null;
  if (worth) h.tookAt = priceOf(h);
  leave(d, x.left - worth, Math.max(0, x.rest - worth), x.moved);
  return x.left - worth;
}
/* Rule 4. change: changes h, or returns true to take it off the list. */
export function recount(d, h, change) {
  const x = room(d), was = worthOf(h), shares = num(h.shares), at = num(h.tookAt) || priceOf(h), gone = change(h) === true;
  if (gone) d.holdings = d.holdings.filter((y) => y !== h);
  if (h.id === LUMP) { totalSaid(d); if (worthOf(h) < 1) d.holdings = d.holdings.filter((y) => y !== h); return; }   // "Everything else" typed by hand says what the total is
  if (!x) return;
  if (!gone && !was) { listed(d, h); return; }
  const left = gone ? 0 : num(h.shares), back = left !== shares ? (shares - left) * at : was - worthOf(h);
  if (left === shares) h.tookAt = priceOf(h);
  leave(d, x.left + back, x.rest, x.moved || Math.abs(back - (was - (gone ? 0 : worthOf(h)))) >= 1);
}
/* Rule 2. The first price is rule 1, and one they asked for in place of their own (swap) is a change by hand. */
export function livePrice(d, h, price) {
  const put = (x) => { x.price = price; }, swap = h.swap; delete h.swap;
  if (!worthOf(h) || swap) recount(d, h, put); else { if (room(d) && !h.tookAt) h.tookAt = priceOf(h); put(h); }
}
/* Rule 6, for one listed holding. quote: it's a ticker's price that changes. */
export function atCheckIn(d, h, change, quote) {
  const q = d.unsure, worth = worthOf(h);
  if (q && q.over && !(quote && worth)) recount(d, h, change); else { if (q && worth && !h.tookAt) h.tookAt = priceOf(h); change(h); }
}
/* Rule 3: out goes from "Everything else", whichever way an open question is answered. */
export function fileTook(d, out) { const x = lumpOf(d) && room(d); if (x) leave(d, Math.round(Math.max(0, x.left - out)), Math.max(0, x.rest - out), x.moved); }
/* What Accounts asks, or null: over, or the total if it stands (still: it's the one they saw before) and the other it could be. */
export function totalAsk(s) {
  const q = s.unsure; if (!q) return null;
  const total = brokerage(s), h = lumpOf(s);
  return { over: num(q.over), total, still: !q.moved, other: total - (h ? num(h.price) : 0) + num(q.rest) };
}
export function answerTotal(d, same) { if (!d.unsure) return; const rest = num(d.unsure.rest); if (!same) leave(d, rest, rest); totalSaid(d); }
/* What to add (above zero) and trim to reach the target, in dollars. Once any of it is worth doing it's all here, so the two sides add up. */
export function trades(port) {
  const { bond, ...rest } = port.deltas, all = Object.entries({ ...rest, crypto: -port.crypto, bond }).filter(([, v]) => Math.abs(v) >= 1);
  return all.some(([, v]) => Math.abs(v) > port.investedTotal * 0.02) ? all : [];
}
const CLOSE = 5;   // points either way. Markets move a mix this far on their own
const side = (off) => (Math.abs(off) < CLOSE ? "close" : off > 0 ? "bolder" : "calmer");
const share = (mix) => Math.round((mix.us + mix.intl + (mix.crypto || 0)) * 100);
const times = (mix, v) => ({ us: mix.us * v, intl: mix.intl * v, bond: mix.bond * v, cash: mix.cash * v, crypto: (mix.crypto || 0) * v });
/* What the riskier part is called. */
export const riskName = (port) => (port.cryptoPct >= 0.5 ? "stocks and crypto" : "stocks");
export const WORDS = { close: "Close to your target", bolder: "Bolder than your target", calmer: "Calmer than your target" };

/* {target, stocks, what, off, side, worth, known, unsaid, rows, move}. unsaid: the row on Investing to open first, for the first account
   nobody has said the contents of. rows: {key, name, mine, worth, mix, what, stocks, off, side, known, flag, holds, lost, parts, year}.
   known: someone has said what it holds. flag: it's part of why everything together is off. lost: dollars gone in a year like 2008.
   parts: a plan's own funds and its brokerage window. */
export function fitOf(s) {
  const m = model(s), port = m.port, p = s.profile, target = port.target.stocks;
  const row = (key, name, mine, worth, mix, more) => { const stocks = share(mix), off = stocks - target; return { key, name, mine, worth, mix, what: riskName({ cryptoPct: (mix.crypto || 0) * 100 }), stocks, off, side: side(off), known: mix.kind !== "assumed", lost: -within(s, () => C.stressTest(times(mix, worth)))[0].dollars, ...more }; };
  const plan = C.planName(p), names = { k401: [plan, `your ${plan}`], pk401: ["Partner's plan", "your partner's plan"], ira: ["IRA", "your IRA"], hsa: ["HSA", "your HSA"] };
  const rows = Object.entries(port.accounts).map(([k, a]) => {
    const w = a.mix.windowShare, fund = fundIn((p.acctMix || {})[k], w || 0);
    return row(k, ...names[k], a.balance, a.mix, { holds: saidOf((p.acctMix || {})[k], a.mix), year: fund && yearFit(s, k, fund, target),
      parts: w ? [["The plan's own funds", a.mix.inPlan, 1 - w], ["Your brokerage window", a.mix.inWindow, w]].map(([label, mix, x]) => ({ label, worth: a.balance * x, stocks: share(mix), known: mix.kind !== "assumed" })) : null });
  });
  if (port.brokerage) {
    const all = m.totals.pricedHoldings.slice().sort((a, b) => b.value - a.value), top = all[0], tdf = top && top.value >= 0.8 * port.brokerage.balance && C.tdfTicker(top.symbol);
    rows.push(row("brokerage", "Brokerage", "your brokerage account", port.brokerage.balance, port.brokerage.mix, { known: !unlisted(s), holds: lumped(s) ? "" : some(named(all)), year: tdf && yearFit(s, "brokerage", { sid: tdf.series, year: tdf.key === "income" ? "income" : num(tdf.key) }, target) }));
  }
  const stocks = Math.round(port.riskPct), off = stocks - target, out = { target, stocks, what: riskName(port), off, side: side(off), worth: port.investedTotal, known: rows.length > 0 && rows.every((r) => r.known), unsaid: "holds-" + (rows.find((r) => !r.known) || rows[0] || {}).key };
  out.rows = rows.map((r) => ({ ...r, flag: out.known && out.side !== "close" && r.side === out.side }));
  return { ...out, move: out.known && out.side !== "close" ? moveFor(out, Math.abs(port.deltas.bond)) : "" };
}

/* What an account holds, in a few words. */
const some = (names) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
function saidOf(held, mix) {
  const x = mix.inPlan || mix;
  if (x.kind === "assumed") return "";
  return (x.kind === "funds" ? some(held.funds.filter((f) => num(f.pct) > 0).map((f) => f.name || "A fund")) : x.kind === "mix" ? "The mix you entered" : x.label) + (mix.inPlan ? " and your brokerage window" : "");
}

/* Where to change it: the account furthest out that has room for it all, among those where moving money isn't taxed. An HSA comes
   last, since that money may be needed soon. A target-date fund that's already its family's closest year can't help. */
function moveFor({ off, rows }, sum) {
  const about = (v) => "about " + money(Math.round(v / 100) * 100), room = (r) => (r.worth * (off > 0 ? r.stocks : 100 - r.stocks)) / 100, way = off > 0 ? "from stocks to bonds" : "from bonds or cash to stocks";
  const fund = (r) => r.year && !r.parts, stuck = (r) => fund(r) && r.year.best && r.year.best.stocks === r.year.held.stocks, free = rows.filter((r) => r.key !== "brokerage" && room(r) > 0 && !stuck(r)).sort((a, b) => (a.key === "hsa") - (b.key === "hsa") || (off > 0 ? b.off - a.off : a.off - b.off));
  const whole = free.find((r) => room(r) >= sum), at = whole || free.filter((r) => r.key !== "hsa").sort((a, b) => room(b) - room(a))[0] || free[0], tax = at && at.key === "hsa" ? "aren't federally taxed" : "aren't taxed";
  if (!at) return rows.some((r) => r.key === "brokerage") ? `Selling in a brokerage account can be taxed, so put new money into ${off > 0 ? "bonds" : "stocks"} first.` : "You're in the family's closest target-date year already, so getting closer would take other funds.";
  if (fund(at)) return `Start with ${at.mine}, where moves ${tax}. ${at.year.best ? `The ${called(at.year.best)} in the same family is closer to your target.` : "Another year of its target-date fund may be closer."}`;
  return `Moving ${about(whole ? sum : room(at))} ${way} inside ${at.mine} would ${whole ? "bring everything to your target" : "get you part of the way"}. Moves there ${tax}.`;
}

/* ---------- Target-date years ---------- */
/* The target-date fund an account is mostly in: {sid, year}, with no sid for a family Cairn has no figures for. */
function fundIn(held, inWindow) {
  if (!held || inWindow > 0.5) return null;
  if (held.kind === "tdf") return { sid: held.series === "other" ? "" : held.series, year: held.year };
  if (held.kind !== "funds") return null;
  const all = (held.funds || []).reduce((t, f) => t + num(f.pct), 0), f = (held.funds || []).find((x) => /^tdf/.test(x.type) && num(x.pct) >= 0.8 * all);
  return f ? { sid: C.TDF[f.type.slice(4)] ? f.type.slice(4) : "", year: f.year } : null;
}
const called = (f) => (f.year === "income" ? "retirement income fund" : `${f.year} fund`);
const stocksIn = (sid, year) => share(C.tdfFundMix(sid, year));
/* When this account's owner plans to stop, as a year, or 0 when it isn't known or has passed. */
function stopYear(s, key) {
  const p = s.profile, now = new Date().getFullYear(), left = known(s, "age", "retireAge") ? num(p.retireAge) - num(p.age) : 0;
  if (key === "pk401" && num(p.partnerAge) > 0 && num(p.partnerRetireAge) > num(p.partnerAge)) return now + num(p.partnerRetireAge) - num(p.partnerAge);
  return left > 0 ? now + left : 0;
}
/* {held, stop, meant, best, text}, each fund as {year, stocks}: the one held, the one dated closest to when they plan to retire, and the
   one in the same family closest to the target today. text says how they compare. An earlier year is calmer now and turns calmer sooner. */
export function yearFit(s, key, { sid, year }, target) {
  const partner = key === "pk401", stop = stopYear(s, key), who = partner ? "your partner plans" : "you plan", Who = who[0].toUpperCase() + who.slice(1), usual = C.tdfYearForAge(num((partner && s.profile.partnerAge) || s.profile.age)), mine = year || usual;
  if (!sid) return stop ? { stop, text: `${Who} to retire around ${stop}, and this fund is dated ${mine}. Its fact sheet says how much it keeps in stocks, since families differ.` } : null;
  const one = (y) => ({ year: y, stocks: stocksIn(sid, y) }), when = (f) => (f.year === "income" ? 0 : f.year);
  const dated = C.tdfVintages(sid).map(([y]) => y), held = one(C.tdfPick(sid, mine)), meant = stop ? one(C.tdfPick(sid, stop)) : null, near = meant || held, far = (f) => Math.abs(when(f) - when(near));
  const best = dated.map(one).sort((a, b) => Math.abs(a.stocks - target) - Math.abs(b.stocks - target) || far(a) - far(b))[0], same = meant && meant.year === held.year, turns = (f) => (when(f) < when(meant) ? "sooner" : "later");
  const text = [];
  if (side(held.stocks - target) === "close") {
    text.push(`At ${held.stocks}% stocks, this ${called(held)} fits your target of ${target}%.`);
    if (same) text.push(`Its date is also the closest to when ${who} to retire, around ${stop}.`);
    else if (meant) text.push(`${Who} to retire around ${stop}, so it will turn calmer ${turns(held)} than the ${called(meant)} would.`);
  } else {
    text.push(`This ${called(held)} is ${held.stocks}% stocks against your target of ${target}%.`);
    if (same) text.push(`Its date is the closest to when ${who} to retire, around ${stop}.`);
    else if (meant) text.push(`${Who} to retire around ${stop}, and the ${called(meant)} is ${meant.stocks}% stocks.${held.year === C.tdfPick(sid, usual) ? " Many plans start people in the fund for the year they turn 65." : ""}`);
    if (best.stocks === held.stocks) text.push("No other year in this family is closer.");
    else if (meant && best.stocks === meant.stocks) text.push("That's also the family's closest to your target today.");
    else text.push(`The closest to your target today is the ${called(best)}, with ${best.stocks}%.${meant ? ` It will turn calmer ${turns(best)} than the ${called(meant)}.` : ""}`);
  }
  return { held, stop, meant, best, text: text.join(" ") };
}
