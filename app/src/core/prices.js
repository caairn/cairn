/* Live prices: delayed quotes through Cairn.exe for the holdings added by ticker. Off until turned on in Menu.
   Only ticker symbols are sent. A price someone types stays theirs until they ask for the live one again. */
import { C, num } from "./engine.js";
import { edit, getState } from "./store.js";
import { getUI, show } from "./ui.js";
import { getJson, isDesktop } from "./desktop.js";
import { livePrice } from "./fit.js";

const EVERY = 15 * 60000;
/* A holding added by value has a name someone chose, which is never sent. */
export const ticker = (h) => (!h.cls && !h.label && /^[A-Z0-9][A-Z0-9.=-]{0,14}$/.test(h.symbol || "") ? h.symbol : "");
/* BRK.B, BRK/B and BRKB are the same. */
export const bare = (t) => String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const pricesOn = (s) => isDesktop() && s.livePrices === true;
export const wanted = (s) => (pricesOn(s) ? [...new Set(s.holdings.filter((h) => !h.priceOwn).map(ticker).filter(Boolean))].sort() : []);
// Yahoo writes share classes with a dash: BRK-B.
const theirs = (t) => t.replace(/\.([AB])$/, "-$1");

export async function refreshPrices(fresh) {
  const list = wanted(getState()), was = getUI().prices;
  if (!list.length || was.busy) return;
  show({ prices: { ...was, busy: true } });
  const quotes = {};
  let failed = false;
  try {
    // Cairn.exe takes 40 at a time and stops waiting for the sites after 9 seconds.
    for (let i = 0; i < list.length; i += 40) Object.assign(quotes, (await getJson(`/api/quotes?symbols=${encodeURIComponent(list.slice(i, i + 40).map(theirs).join(","))}${fresh ? "&nocache=1" : ""}`, 15000)).quotes);
  } catch { failed = true; }
  const now = Date.now(), found = {}, other = [];
  for (const t of list) {
    const q = quotes[theirs(t)];
    if (!q || !(q.price > 0)) continue;
    // A price in another currency would be counted as dollars.
    if (q.currency && q.currency !== "USD") other.push(`${t} (${q.currency})`); else found[t] = q;
  }
  fill(found, now);
  const got = Object.keys(found);
  show({ prices: { busy: false, at: got.length ? now : was.at, source: got.length ? [...new Set(got.map((t) => found[t].source))].join(" and ") : was.source, failed: failed || !(got.length || other.length), missing: list.filter((t) => !found[t] && !other.some((x) => x.startsWith(t + " "))), other } });
}
/* The switch, the holdings and the person's own prices may all have changed while the answer was on its way. */
function fill(found, now) {
  const s = getState(), live = (h) => !h.priceOwn && found[ticker(h)], at = (q) => (q.marketTime > 0 ? q.marketTime * 1000 : now);
  if (!pricesOn(s) || !s.holdings.some((h) => live(h) && (h.price !== live(h).price || h.priceAt !== at(live(h))))) return;
  edit((d) => {
    for (const h of [...d.holdings]) {
      const q = live(h);
      if (!q) continue;
      livePrice(d, h, q.price); h.priceAt = at(q);
      if (!C.POPULAR_META[h.symbol]) d.symbolMeta[h.symbol] = { name: q.name || h.symbol, exchange: q.exchange || "", type: q.type || "", assetClass: C.classifySymbol(h.symbol, q) };
    }
  }, null);
}
/* Without a price, the cost counts in its place, so a typed 0 takes both. */
export const typePrice = (h, v) => { h.price = v; if (!v) h.avgCost = 0; delete h.priceAt; if (getState().livePrices === true) h.priceOwn = 1; else delete h.priceOwn; };

/* While the window is open: every 15 minutes, and on coming back to it after longer than that. */
export function keepPricesFresh() {
  if (!isDesktop()) return;
  const due = () => { if (!document.hidden && Date.now() - (getUI().prices.at || 0) > EVERY - 5000) refreshPrices(); };
  setInterval(due, EVERY);
  document.addEventListener("visibilitychange", due);
}
/* 3:42 PM today, Dec 19 on another day, Dec 2025 in another year. */
export const when = (ms) => {
  const d = new Date(ms), now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("en-US", d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", year: "numeric" });
};
