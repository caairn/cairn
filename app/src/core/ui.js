/* What's on screen: the tab, a part of it that's open in its place (sub), an open dialog, Pebble's drawer, a highlighted card, a toast,
   changes being tried and the amounts typed on the spare money step (core/trying.js), a check-in half typed (views/CheckIn.jsx), how the last price check went, and which stop "Show me around" is at. Not saved. */
import { useSyncExternalStore } from "react";
import { undo, lastStep } from "./store.js";

let ui = { tab: "overview", sub: "", modal: null, pebble: false, lit: "", toast: null, seed: "", find: "", cheer: 0, guide: 0, sealed: null, trying: null, spare: null, checkin: null, windows: 0, prices: { busy: false, at: 0, source: "", failed: false, missing: [], other: [] } };
const subs = new Set();
export const getUI = () => ui;
export const useUI = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getUI);
export const show = (change) => { ui = Object.assign({}, ui, change); subs.forEach((f) => f()); };

let litTimer, toastTimer, cheerTimer;
/* Something got finished: stones land on Pebble, wherever it is on screen. */
export function cheer() { clearTimeout(cheerTimer); show({ cheer: ui.cheer + 1 }); cheerTimer = setTimeout(() => show({ cheer: 0 }), 2600); }
/* Inputs setup doesn't ask for are typed on the page with the one result they feed. */
export const HOME = Object.fromEntries([
  ["investing", "fees", "feePct"], ["investing", "window", "planWindow"], ["taxes", "earned", "interestIncome dividendIncome qualifiedDividends shortGains longGains"],
  ["retirement", "assumptions", "planReturnPct planToAge withdrawalRatePct preMedicareYearly"], ["retirement", "risks", "ssCutPct survivorAge survivorSpendPct pensionSurvivorPct"],
  ["goals", "cover", "lifeCoverWork lifeCoverOwn lifeYears ltdWorkPct ltdOwnMonthly"], ["goals", "debts", "debtExtraMonthly"], ["goals", "mortgage", "mortgageExtraMonthly"], ["taxes", "deductions", "charityYearly"],
].flatMap(([tab, card, names]) => names.split(" ").map((k) => [k, [tab, card]])));
/* Opens the one place an input can be typed. For anything setup asks, that's the form, over whatever page is open.
   at: a field, a list ("debts", "extraAccounts", "holdings") or a group ("have"). */
export const editAnswer = (at) => (at === "name" ? show({ modal: "settings" }) : HOME[at] ? go(...HOME[at]) : show({ modal: "setup:" + at }));
/* Parts of a page that open in its place, by what's in them, so a link to any of it opens the right one. */
const PARTS = { offer: "offer", brokerage: "holdings", "total-ask": "holdings", earned: "earned", deductions: "deductions", window: "window", fees: "fees", risks: "risks", assumptions: "assumptions", cover: "cover", mortgage: "mortgage", college: "college", "add-plan": "add-plan", risk: "risk" };
export const isLit = (lit, id) => !!lit && lit.split(" ").includes(id);
const partOf = (card = "") => PARTS[card] || (card.startsWith("step-") ? card : card.startsWith("holds-") ? "holds" : "");
export const openPart = (sub) => { show({ sub, lit: "" }); window.scrollTo(0, 0); };
/* Opens a tab, and can scroll to and light up one card on it, or several with a space between their names. "setup:cash" opens the form at that field and leaves the page alone. */
export function go(tab, card) {
  if (tab.startsWith("setup:")) return editAnswer(tab.slice(6));
  const sub = partOf(card), same = ui.tab === tab && ui.sub === sub;
  show({ tab, sub, modal: null, lit: card || "" });
  setTimeout(() => {
    const el = card && document.getElementById(card.split(" ")[0]);
    if (el && !el.dataset.part) { for (let d = el.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true; el.scrollIntoView({ block: el.offsetHeight > innerHeight - parseFloat(getComputedStyle(el).scrollMarginTop) ? "start" : "center", behavior: "smooth" }); }   // one that's too long to center starts at its title
    else if (!same) window.scrollTo(0, 0);
  }, 30);
  clearTimeout(litTimer);
  if (card) litTimer = setTimeout(() => show({ lit: "" }), 2600);
}
/* action: ["Set it to 6%", fn] adds a second button. Undo takes back the change the message is about, so it goes once something else is
   changed: see Toast in ui/kit.jsx. */
export function toast(text, canUndo, action) {
  clearTimeout(toastTimer);
  const shut = (fn) => () => { show({ toast: null }); fn(); };
  show({ toast: { text, buttons: [action && [action[0], shut(action[1])], canUndo && ["Undo", shut(undo), lastStep()]].filter(Boolean) } });
  toastTimer = setTimeout(() => show({ toast: null }), canUndo || action ? 8000 : 3200);
}
/* figure: the number that was pressed, by its name in core/explain.js, so Pebble knows which one is meant. */
export const askPebble = (text, figure) => show({ pebble: true, seed: text || "", figure: figure || "" });
export const openModal = (modal) => show({ modal });
