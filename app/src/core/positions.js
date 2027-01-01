/* Balances from a file a broker lets you download: Fidelity's Positions download and Schwab's Positions export.
   readPositions turns the text into accounts, matchUp says which of your accounts each one is, and fillFrom gives the check-in its numbers.
   Everything happens on this page. An account number is only used to tell two accounts apart, and no more than its last digits are shown or kept.
   Columns are found by their headings, since both brokers have changed them, and another broker's file with the same kind of headings may work too. */
import { num } from "./engine.js";
import { bare } from "./prices.js";
import { LUMP, listed, worthOf } from "./fit.js";
import { parseCsv } from "../plans/csv.js";

const HEAD = { symbol: /^symbol/, name: /^(description|investment name|security name)/, shares: /^(quantity|qty|shares)\b/, price: /^(last price|share price|current price|price)( \(|$)/, value: /^(current value|market value|mkt val|total value)\b/, cost: /^cost basis( total)?( \(|$)/, account: /^account name/, number: /^account (number|#)/, kind: /^security type/ };
const amount = (t) => { const s = String(t || "").trim(), v = /\d/.test(s) && !/%/.test(s) ? Number(s.replace(/[^\d.]/g, "")) : NaN; return /^\(|-/.test(s) ? -v : v; };
/* "Cash & Cash Investments", a money market fund, or trades that haven't settled. Fidelity stars the fund your cash sits in. */
const isCash = (symbol, name, kind) => /\*\*$/.test(symbol) || /^cash\b|money market/i.test(kind) || /^cash\b|money market|^pending activity|fdic.insured|bank (sweep|deposit)|\bheld in (fcash|money)/i.test(name || symbol) || /^(pending activity|cash)\b/i.test(symbol);
const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";
function dayIn(text) {
  let m, d = null;
  if ((m = text.match(/\b(20\d\d)[/-](\d{1,2})[/-](\d{1,2})\b/))) d = [m[1], m[2] - 1, m[3]];
  else if ((m = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/))) d = [m[3], m[1] - 1, m[2]];
  else if ((m = text.match(/\b([a-z]{3})[a-z]*[- ](\d{1,2}),?[- ](20\d\d)\b/i)) && MONTHS.includes(m[1].toLowerCase())) d = [m[3], MONTHS.indexOf(m[1].toLowerCase()) / 3, m[2]];
  return d ? new Date(d[0], d[1], d[2], 12).getTime() : 0;
}
/* "Individual ...123" as "Individual, ending 123". A longer number is dropped. */
const tidyName = (t) => t.replace(/\b[A-Z]?\d{5,}\b/g, "").replace(/[ .·*xX-]*(\.{2,}|x{2,}|\*{2,})[- ]*(\d{3,4})$/i, ", ending $2").replace(/\s+/g, " ").replace(/^[\s,-]+|[\s,-]+$/g, "").replace(/^ending /, "Account ending ");

const shareClass = (t) => t.replace(/\//g, ".").replace(/^(BRK|BF)([AB])$/, "$1.$2");
const LINK = /brokerage ?link/i, TOTAL = /^(account|positions|grand) total\b|^total$/i;
/* {from, at, accounts, problem}. An account: {id, name, total, cash, odd, cost, holds: [{symbol, name, shares, price, value, cost}]}.
   odd is what's in something without a plain ticker, such as an option or a single bond. cost is what was paid, or NaN when the file doesn't say. */
export function readPositions(text) {
  const raw = String(text || ""), rows = parseCsv(raw), map = new Map();
  if (/^PK/.test(raw) || raw.includes("\u0000")) return { accounts: [], problem: "That's a spreadsheet. Open it, save it as CSV, and choose that file." };
  let col = null, title = "", at = "", from = "", day = 0;
  for (const r of rows) {
    const low = r.map((c) => c.toLowerCase()), line = r.filter(Boolean).join(", ");
    if (low.some((c) => HEAD.symbol.test(c))) {   // the headings over an account, or over a list of trades, which isn't read
      col = low.some((c) => HEAD.value.test(c)) ? Object.fromEntries(Object.entries(HEAD).map(([k, re]) => [k, low.findIndex((c) => re.test(c))])) : null;
      if (col) { at = title; from = from || (low.some((c) => /^mkt val/.test(c)) ? "Schwab" : col.account >= 0 && low.includes("current value") ? "Fidelity" : ""); }
      continue;
    }
    if (/^positions for\b/i.test(line)) { from = "Schwab"; day = dayIn(line) || day; title = line.replace(/^positions for (account )?/i, "").replace(/,? as of .*$/i, ""); continue; }
    if (/^date downloaded/i.test(line)) { from = from || "Fidelity"; day = dayIn(line) || day; continue; }
    const get = (k) => (col && col[k] >= 0 ? r[col[k]] || "" : ""), value = amount(get("value"));
    if (!col || !Number.isFinite(value)) { if (r.filter(Boolean).length === 1 && line.length < 80) title = line; continue; }   // the name of the next account, or small print
    const symbol = get("symbol").toUpperCase(), name = get("name"), number = get("number"), label = get("account") || (number ? "" : at), key = number || label;
    if (!map.has(key)) map.set(key, { number: number.replace(/\D/g, "").slice(-3), name: tidyName(label), sum: 0, total: null, cash: 0, odd: 0, cost: 0, link: 0, holds: [] });
    const a = map.get(key);
    if (TOTAL.test(symbol || name)) { a.total = value; continue; }
    a.sum += value;
    if (LINK.test(symbol + " " + name)) a.link += value;
    const ticker = shareClass(symbol.replace(/\*+$/, "")), shares = amount(get("shares")), price = amount(get("price")), cost = amount(get("cost")), cash = isCash(symbol, name, get("kind")), plain = /^[A-Z][A-Z.]{0,5}$/.test(ticker) && shares > 0;
    if (plain && (!cash || ticker.length === 5)) a.holds.push({ symbol: ticker, name, shares, price: price > 0 ? price : value / shares, value, cost, cash });
    a.cost += cash ? value : cost;   // not a number once anything in the account has no cost listed
    if (cash) a.cash += value; else if (!plain) a.odd += value;
  }
  // A 401(k) counts its BrokerageLink in one line, and Fidelity lists the same money again as an account of its own.
  const all = [...map.values()], linked = all.some((a) => a.link), accounts = all.filter((a) => !(linked && !a.link && LINK.test(a.name))), seen = {};
  const named = accounts.map((a) => (a.name && accounts.filter((x) => x.name === a.name).length < 2 ? a.name : (a.name || "Account") + (a.number ? `${a.name ? "," : ""} ending ${a.number}` : "")));
  const problem = accounts.length ? "" : rows.some((r) => r.some((c) => /^(run date|action|transaction)\b/i.test(c))) ? "That looks like a list of transactions. Download your positions instead." : "Cairn couldn't find any balances in that file. It reads the positions file you download from Fidelity or Schwab, which ends in .csv.";
  return { from, at: day, problem, accounts: accounts.map(({ sum, total, cash, odd, cost, holds }, i) => {
    seen[named[i]] = (seen[named[i]] || 0) + 1;
    const name = named[i] + (seen[named[i]] > 1 ? ` (${seen[named[i]]})` : "");
    return { id: `${from || "File"}: ${name}`, name, total: Math.max(0, total ?? sum), cash, odd, cost, holds };
  }) };
}

/* ---------- Which of your accounts it is ---------- */
/* What an account's name says it is, or "" when it doesn't say, or when it isn't yours to plan with. */
export function kindOf(name) {
  const t = name.toLowerCase().replace(/designated bene\w* plan/, "individual");   // Schwab's name for a taxable account that goes to someone you named
  if (/inherit|benefici|\bbda\b|\b529\b|college|custodia|\bu[gt]ma\b|youth|trust|charitable|giving|stock plan|equity award|cash management|checking|savings account/.test(t) && !/health/.test(t)) return "";
  if (/\bhsa\b|health savings/.test(t)) return "hsa";
  if (/\b457/.test(t)) return "p457";
  if (/\b40[13]\s?\(?[ab(k]|brokerage ?link|\bpcra\b|personal choice|\btsp\b|(retirement|savings|investment|contribution|sharing|deferred)( and investment)? plan|deferred comp/.test(t)) return "plan";
  if (/\bira\b/.test(t)) return /roth/.test(t) ? "roth" : "trad";
  return /individual|joint|brokerage|taxable|\btod\b|tenants|community property/.test(t) ? "taxable" : "";
}
const KIND = { "p|k401Balance": "plan", "p|partnerK401Balance": "plan", "p|k457Balance": "p457", "p|iraRothBalance": "roth", "p|partnerIraRothBalance": "roth", "p|iraBalance": "trad", "p|partnerIraBalance": "trad", "p|hsaBalance": "hsa", "p|partnerHsaBalance": "hsa" };
const EXTRA = { k401: "plan", trad_ira: "trad", roth_ira: "roth" };
/* Where a file's account can go: {to, title, kind, worth, fresh}. rows are the check-in's own (rowsFor in checkin.js). Holdings with a ticker
   share one place, a holding added by value is its own, and an IRA or HSA Cairn doesn't have yet can be started. Cash isn't among them,
   since one balance there covers every bank account. */
export function placesFor(s, rows) {
  const out = [], value = (h) => h.cls && num(h.shares) === 1, tickers = s.holdings.filter((h) => !value(h));
  for (const r of rows) if (!r.owe && r.id !== "brokerage" && r.id !== "cash") { const key = r.boxes[0][0], x = key[0] === "x" && s.extraAccounts.find((a) => "x|" + a.id === key); out.push({ to: key, title: r.title, kind: x ? EXTRA[x.type] : KIND[key], worth: r.known ? r.worth : 0, fresh: !r.known && !x }); }
  if (tickers.length || !s.holdings.length) out.push({ to: "brokerage", title: tickers.length < s.holdings.length ? "Brokerage, by ticker" : "Brokerage", kind: "taxable", worth: tickers.reduce((a, h) => a + num(h.shares) * num(h.price || h.avgCost), 0), fresh: !tickers.length, symbols: tickers.map((h) => bare(h.symbol)) });
  s.holdings.filter(value).forEach((h) => out.push({ to: "v|" + (h.label || h.symbol), title: h.label || h.symbol, kind: "taxable", worth: num(h.price) }));
  for (const [to, title] of [["p|iraRothBalance", "Roth IRA"], ["p|iraBalance", "Traditional IRA"], ["p|hsaBalance", "HSA"]].concat(s.profile.filingStatus === "mfj" ? [["p|partnerIraRothBalance", "Partner's Roth IRA"], ["p|partnerIraBalance", "Partner's traditional IRA"], ["p|partnerHsaBalance", "Partner's HSA"]] : [])) if (!out.some((x) => x.to === to)) out.push({ to, title, kind: KIND[to], worth: 0, fresh: true });
  return out;
}
/* {account id: place, or "" for leave it out}, with nothing for one Cairn can't place. What was picked just now, or last time, wins. Then the name
   decides, and where two of your accounts fit it, such as yours and a partner's Roth IRA, the one with the closest last balance, each used once. */
export function matchUp(s, accounts, places, chosen) {
  const to = {}, before = { ...s.fileAccounts, ...chosen }, has = (x) => places.some((p) => p.to === x), used = new Set();
  for (const a of accounts) if (before[a.id] === "" || has(before[a.id])) { to[a.id] = before[a.id]; if (before[a.id]) used.add(before[a.id]); }
  const pairs = [];
  for (const a of accounts) {
    if (a.id in to) continue;
    const kind = kindOf(a.name), fits = places.filter((p) => p.kind === kind), mine = fits.filter((p) => !p.fresh), held = (p) => (p.symbols || []).some((x) => a.holds.some((h) => bare(h.symbol) === x));
    if (!kind || !fits.length) continue;
    if (mine.length < 2) to[a.id] = (mine[0] || fits[0]).to;
    else if (mine.some(held)) to[a.id] = mine.find(held).to;
    else for (const p of mine) if (p.worth > 0 && a.total > 0) pairs.push([Math.abs(Math.log(a.total / p.worth)), a.id, p.to]);
  }
  for (const [off, id, place] of pairs.sort((a, b) => a[0] - b[0])) if (!to[id] && !used.has(place) && off < Math.log(1.6)) { to[id] = place; used.add(place); }
  return to;
}

/* ---------- The numbers ---------- */
/* {typed, adds, gone, cash, odd}: the boxes the file fills, holdings it has that Cairn doesn't, the boxes of holdings it doesn't have, and
   what's in a brokerage account but in none of them. An account goes in as its total, in whole dollars. A holding goes in as its shares and price. */
export function fillFrom(s, accounts, to, rows) {
  const typed = {}, sums = {}, held = new Map(), boxes = new Set(rows.flatMap((r) => r.boxes.map(([key]) => key))), byTicker = (h) => !(h.cls && num(h.shares) === 1);
  let cash = 0, odd = 0;
  for (const a of accounts) {
    const place = to[a.id]; if (!place) continue;
    if (place !== "brokerage") { sums[place] = num(sums[place]) + a.total; continue; }
    for (const h of a.holds) { const x = held.get(bare(h.symbol)); if (x) { x.shares += h.shares; x.value += h.value; x.cost += h.cost; } else held.set(bare(h.symbol), { ...h }); }
    cash += a.cash; odd += a.odd;
  }
  for (const [place, v] of Object.entries(sums)) {
    const i = place.startsWith("v|") ? s.holdings.findIndex((h) => h.cls && num(h.shares) === 1 && (h.label || h.symbol) === place.slice(2)) : -1;
    typed[i >= 0 ? `h|${i}|price` : place] = Math.round(v);
  }
  const done = new Set();
  for (const [k, x] of held) {
    const same = s.holdings.map((h, i) => [h, i]).filter(([h]) => byTicker(h) && bare(h.symbol) === k).sort((a, b) => Math.abs(num(a[0].shares) - x.shares) - Math.abs(num(b[0].shares) - x.shares));
    if (!same.length) continue;
    const i = same[0][1]; done.add(k);
    typed[`h|${i}|shares`] = x.shares; if (boxes.has(`h|${i}|price`)) typed[`h|${i}|price`] = x.price;
    if (x.cash) cash -= x.value;
  }
  const gone = Object.values(to).includes("brokerage") ? s.holdings.flatMap((h, i) => (byTicker(h) && typed[`h|${i}|shares`] === undefined ? [`h|${i}|shares`] : [])) : [];
  return { typed, adds: [...held].filter(([k, x]) => !done.has(k) && !x.cash).map(([, x]) => x).sort((a, b) => b.value - a.value), gone, cash: Math.round(cash), odd: Math.round(odd) };
}
/* What the file has that wasn't listed, and so may be part of "Everything else": { extra, out, left }, or null when there's none. New
   holdings count, and more shares of an old one, less any sold and what they meant to buy since. One kept as an amount says nothing, since
   the market moves it too. typed: every box, filled in by the file or by hand. told: money they say went in on top of the plan, which is what
   bought it, so only out comes out of "Everything else". left: what that leaves there. */
export function extraIn(s, typed, adds, planned, told = 0) {
  const lump = s.holdings.filter((h) => h.id === LUMP).reduce((a, h) => a + worthOf(h), 0), more = (h, i) => { const shares = typed[`h|${i}|shares`]; return shares === undefined ? 0 : (shares - (worthOf(h) ? num(h.shares) : 0)) * num(typed[`h|${i}|price`] ?? (h.price || h.avgCost)); };
  const extra = s.holdings.reduce((a, h, i) => a + more(h, i), 0) + adds.reduce((a, x) => a + x.value, 0) - planned, out = Math.max(0, extra - told);
  return extra >= 1 ? { extra, out, left: Math.round(Math.max(0, lump - out)) } : null;
}
/* "VANGUARD TOTAL INTL STOCK ETF" as a name to read. */
const nice = (t) => (/[a-z]/.test(t) ? t : t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(Etf|Usd|Us|Reit|Esg|S&p|Msci|Ii|Iii|Adr)\b/g, (w) => w.toUpperCase()).replace(/&P\b/i, "&P").replace(/\bIshares\b/, "iShares"));
/* The holdings after a check-in from a file: those sold are gone, and so is what was one total once the file lists it. The new ones
   are added as Accounts would. */
export function settle(d, adds) {
  d.holdings = d.holdings.filter((h) => num(h.shares) > 0 && (h.id !== LUMP || num(h.price) > 0));
  for (const x of adds) {
    const h = { id: "h_" + Math.random().toString(36).slice(2, 9), symbol: x.symbol, shares: x.shares, price: x.price, avgCost: x.price };
    d.holdings.push(h); if (d.unsure && d.unsure.over) listed(d, h);
    if (x.name && !d.symbolMeta[x.symbol]) d.symbolMeta[x.symbol] = { name: nice(x.name) };
  }
  if (adds.length) d.profile.activeAccounts.brokerage = true;
}
/* What was paid for everything in the brokerage account, from the file's cost basis. d: the state with the file's numbers in it.
   Null unless the file has a cost for every holding, since part of it would make the gain look bigger than it is. */
export function basisFrom(d, accounts, to) {
  let paid = 0;
  const cost = {}, add = (k, v) => { cost[k] = k in cost ? cost[k] + v : v; }, key = (h) => (h.cls && num(h.shares) === 1 ? "v|" + (h.label || h.symbol) : bare(h.symbol));
  for (const a of accounts) if (to[a.id] === "brokerage") a.holds.forEach((h) => add(bare(h.symbol), h.cash ? h.value : h.cost)); else if (String(to[a.id]).startsWith("v|")) add(to[a.id], a.cost);
  for (const k of new Set(d.holdings.filter((h) => num(h.shares) > 0).map(key))) paid += k in cost ? cost[k] : NaN;
  return paid > 0 ? Math.round(paid) : null;
}
/* The same after a check-in without one: shares bought since add their price, and shares sold take their part of it away. Nothing until it's been said. */
export function basisAfter(was, now) {
  const paid = num(was.profile.brokeragePaid), worth = (h) => num(h.shares) * num(h.price || h.avgCost), all = was.holdings.reduce((a, h) => a + worth(h), 0); if (!(paid > 0 && all > 0)) return paid;
  const shares = (s) => { const out = {}; for (const h of s.holdings) if (!h.cls) { const k = bare(h.symbol), x = out[k] || (out[k] = { n: 0, price: 0 }); x.n += num(h.shares); x.price = num(h.price || h.avgCost); } return out; }, old = shares(was), next = shares(now);
  let bought = 0, sold = 0;
  for (const k of new Set([...Object.keys(old), ...Object.keys(next)])) { const a = old[k] || { n: 0 }, b = next[k] || { n: 0 }; if (b.n > a.n) bought += (b.n - a.n) * b.price; else sold += (a.n - b.n) * a.price; }
  return bought || sold ? Math.round(paid * Math.max(0, 1 - sold / all) + bought) : paid;
}
