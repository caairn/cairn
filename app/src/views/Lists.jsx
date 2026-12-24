/* Editable lists: debts, brokerage holdings, goals, extra accounts. */
import { useState } from "react";
import { C, num, money } from "../core/engine.js";
import { edit, getState } from "../core/store.js";
import { DEBTS } from "../core/setup.js";
import { toast, useUI, openModal } from "../core/ui.js";
import { isDesktop } from "../core/desktop.js";
import { answerTotal, brokerage, listed, lumped, recount, totalAsk, unlisted } from "../core/fit.js";
import { ticker, wanted, pricesOn, refreshPrices, typePrice, when } from "../core/prices.js";
import { Btn, Cross, Edit, NumberBox, Row, TextBox, Select, Link, addOnEnter, useBetweenClicks, cx } from "../ui/kit.jsx";

const uid = (p) => p + "_" + Math.random().toString(36).slice(2, 9);
const change = (list, id, field, value, label) => edit((s) => { const x = s[list].find((d, i) => (d.id || i) === id); if (x) x[field] = value; }, label, list + id + field);
const drop = (list, id, name) => { edit((s) => { s[list] = s[list].filter((d, i) => (d.id || i) !== id); }, "Remove " + name); toast(name + " removed.", true); };
/* After a change by hand: what happened, and what the account is worth now if that moved it. A question below the list says that by itself. */
const tell = (was, what = "") => { const s = getState(), now = brokerage(s), text = [what, !totalAsk(s) && Math.abs(now - was) >= 1 && `The account is now ${money(now)}.`].filter(Boolean).join(" "); if (text) toast(text, true); };
/* A listed holding, changed by hand. recipe returns true to take it off the list. What that does to the total is in core/fit.js. */
const revise = (s, h, recipe, label, key, what) => { edit((d) => recount(d, d.holdings[s.holdings.indexOf(h)], recipe), label, key); tell(brokerage(s), what); };
/* The question that leaves, and what to say once more is listed than the total they typed. It sits under the list, or under the account while
   the list is closed. */
export function TotalAsk({ s }) {
  const x = useBetweenClicks(totalAsk(s)); if (!x) return null;
  const say = (same) => {
    if (!getState().unsure) return;   // a number typed just before the press has settled it
    edit((d) => answerTotal(d, same), "Brokerage total"); if (!same) toast(`The account is now ${money(brokerage(getState()))}.`, true);
  };
  return (
    <div role="status" id="total-ask" className="my-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-line bg-soft px-3 py-2.5 text-sm">
      <span className="min-w-0 flex-1 basis-56">{x.over >= 1 ? `You've listed ${money(x.over)} more than the total you typed for this account. If one is wrong, change it in the list.` : `Is your brokerage total ${x.still ? "still " : ""}${money(x.total)}?`}{x.over < 1 && unlisted(s) && <span className="block text-xs text-muted">If it's neither, set Everything else to what the rest is worth, cash included.</span>}</span>
      <span className="flex gap-2">{x.over < 1 && <Btn small onClick={() => say(true)}>Yes</Btn>}<Btn small onClick={() => say(false)}>{x.over >= 1 ? `The total is ${money(x.other)}` : `No, it's ${money(x.other)}`}</Btn></span>
    </div>
  );
}
export const Box = ({ label, children }) => <label className="block min-w-0 text-2xs text-muted">{label}<span className="mt-0.5 block">{children}</span></label>;
/* cols: widths on one line. two: widths of the second line when the name sits above the rest. */
export const Line = ({ cols, two = "repeat(3, minmax(0, 1fr))", what, onRemove, plain, children }) => (
  <div className={cx("line", !cols && "line-2", !plain && "border-b border-line last:border-0")} style={{ "--cols": cols, "--two": two }}>
    {children}
    <button type="button" aria-label={"Remove " + what} title="Remove" onClick={onRemove} className="flex h-[2.45rem] items-center justify-center self-end rounded-lg text-muted hover:text-danger"><Cross /></button>
  </div>
);

export function DebtRows({ s }) {
  return (
    <div className="lines">
      {s.debts.map((d) => (
        <Line key={d.id} cols="minmax(0,1fr) 6.5rem 5rem 6rem" what={d.name || "debt"} onRemove={() => drop("debts", d.id, d.name || "Debt")}>
          <Box label="Debt"><TextBox aria-label="Debt" value={d.name} onChange={(v) => change("debts", d.id, "name", v)} /></Box>
          <Box label="Balance"><NumberBox label={d.name + " balance"} className="w-full" value={d.balance} blank={!num(d.balance) && !d.paid} onChange={(v, emptied) => edit((x) => { const y = x.debts.find((z) => z.id === d.id); y.balance = v; if (v || emptied) delete y.paid; else y.paid = true; }, "Change " + (d.name || "debt"), "debts" + d.id + "balance")} /></Box>
          <Box label="APR"><NumberBox label={d.name + " APR"} kind="pct" max={99} className="w-full" value={d.apr} blank={!num(d.apr) && !d.noInterest} onChange={(v, emptied) => edit((x) => { const y = x.debts.find((z) => z.id === d.id); y.apr = v; if (v || emptied) delete y.noInterest; else y.noInterest = true; }, "Change " + (d.name || "debt"), "debts" + d.id + "apr")} /></Box>
          <Box label="Minimum"><NumberBox label={d.name + " minimum payment"} className="w-full" value={d.minPayment} blank={!num(d.minPayment)} onChange={(v) => change("debts", d.id, "minPayment", v)} /></Box>
        </Line>
      ))}
      <div className="flex flex-wrap gap-2 pt-3">{DEBTS.map(([label, name]) => <Btn small key={label} onClick={() => edit((d) => { const id = uid("d"); d.debts.push({ id, name, balance: 0, apr: 0, minPayment: 0 }); if (name === "Mortgage") d.profile.mortgageDebtId = id; }, "Add " + label)}>+ {label}</Btn>)}</div>
    </div>
  );
}

const CLASSES = [["us", "US stocks"], ["intl", "International stocks"], ["bond", "Bonds"], ["cash", "Cash or money market"], ["crypto", "Crypto"]];
/* Under Brokerage: where their prices come from, and how to change that. Only Cairn.exe can fetch them. */
export function PriceLine({ s }) {
  const { prices: x } = useUI(), mine = s.holdings.filter((h) => ticker(h) && h.priceOwn).map((h) => h.symbol), held = s.holdings.some(ticker);
  if (!isDesktop() || !held) return null;
  if (!pricesOn(s)) return <p className="text-xs text-muted">Cairn can fill in these prices. <Link onClick={() => openModal("prices")}>Turn on live prices</Link></p>;
  const names = (list) => list.join(", ");
  return (
    <div className="space-y-1 text-xs text-muted" aria-live="polite">
      {wanted(s).length > 0 && <p>{x.busy ? "Checking prices." : x.failed ? "The price sites didn't answer, so these are the last prices Cairn has." : `Checked ${when(x.at || Date.now())} with ${x.source}. Prices run a little behind the market.`} {!x.busy && <Link onClick={() => refreshPrices(true)}>Check again</Link>}</p>}
      {!x.failed && x.missing.length > 0 && <p>No price found for {names(x.missing)}. You can type one.</p>}
      {x.other.length > 0 && <p>Not priced in dollars: {names(x.other)}. Type the dollar price.</p>}
      {mine.length > 0 && <p>You typed the price for {names(mine)}. <Link onClick={() => edit((d) => d.holdings.forEach((h) => { if (h.priceOwn) { delete h.priceOwn; h.swap = 1; } }), "Use live prices")}>Use the live price</Link></p>}
    </div>
  );
}

/* Two ways to add: a ticker with shares and today's price, or just what it is and what it's worth.
   With live prices on, a ticker needs no price. */
export function HoldingRows({ s }) {
  const [by, setBy] = useState("value"), [f, setF] = useState({ cls: "us" });
  const put = (k) => (v) => setF((x) => ({ ...x, [k]: v })), hits = by === "ticker" && f.symbol && !f.picked ? C.fundSuggest(f.symbol, { limit: 5 }) : [];
  const add = () => {
    const priced = by === "value" || num(f.price) > 0;
    let left = null;
    edit((d) => { d.holdings.push(by === "value" ? { id: uid("h"), symbol: (f.label || CLASSES.find(([k]) => k === f.cls)[1]).toUpperCase(), label: f.label || CLASSES.find(([k]) => k === f.cls)[1], cls: f.cls, shares: 1, price: num(f.value), avgCost: num(f.value) } : { id: uid("h"), symbol: f.symbol.trim().toUpperCase(), shares: num(f.shares), price: num(f.price), avgCost: num(f.price), ...(auto && num(f.price) > 0 ? { priceOwn: 1 } : {}) }); left = listed(d, d.holdings[d.holdings.length - 1]); d.profile.activeAccounts.brokerage = true; }, "Add a holding");
    setF({ cls: "us" }); if (!priced) toast(`${f.symbol.trim().toUpperCase()} is on the list. It counts once its price is in.`, true); else if (left === null) tell(brokerage(s)); else toast(left >= 1 ? `${money(left)} of your ${money(brokerage(getState()))} is left to list.` : left > -1 ? "That's all of it listed." : `That's ${money(-left)} more than was left to list.`, true);
  };
  const auto = pricesOn(s) && !!ticker({ symbol: (f.symbol || "").trim().toUpperCase() });
  const ready = by === "value" ? num(f.value) > 0 : f.symbol && num(f.shares) > 0 && (num(f.price) > 0 || auto);
  return (
    <div className="lines">
      {s.holdings.map((h, i) => {
        const id = h.id || i, simple = !!h.cls && num(h.shares) === 1;
        if (lumped(s)) return <Row key={id} label="All of it" sub="You haven't listed what's in it">{money(num(h.shares) * num(h.price))}<Edit className="ml-3" at="holdings" what="brokerage balance" /></Row>;
        return (
          <Line key={id} cols={simple ? "minmax(0,1fr) 8rem" : "minmax(0,1fr) 5rem 6.5rem 5.5rem"} two={simple ? "8rem 1fr" : undefined} what={h.label || h.symbol} onRemove={() => revise(s, h, () => true, "Remove " + (h.label || h.symbol), undefined, (h.label || h.symbol) + " removed.")}>
            <div className="min-w-0 self-center"><div className="font-medium">{h.label || h.symbol}</div><div className="truncate text-xs text-muted">{simple ? CLASSES.find(([k, t]) => k === h.cls && t !== h.label)?.[1] : (C.POPULAR_META[h.symbol] || {}).name || (s.symbolMeta[h.symbol] || {}).name || "Held by ticker"}</div></div>
            {simple ? <Box label="Worth now"><NumberBox label={h.label + " value"} className="w-full" value={h.price} onChange={(v) => revise(s, h, (x) => typePrice(x, v), "Change", "price" + id)} /></Box> : <>
              <Box label="Shares"><NumberBox label={h.symbol + " shares"} kind="count" className="w-full" value={h.shares} onChange={(v) => revise(s, h, (x) => { x.shares = v; }, "Change", "shares" + id)} /></Box>
              <Box label={h.priceAt ? "Price, " + when(h.priceAt) : h.priceOwn && pricesOn(s) ? "Your price" : num(h.price) || !num(h.avgCost) ? "Price today" : "Price paid"}><NumberBox label={h.symbol + " price"} className="w-full" value={h.price || h.avgCost} onChange={(v) => revise(s, h, (x) => typePrice(x, v), "Change", "price" + id)} /></Box>
              <Box label={<span className="block text-right">Worth</span>}><span className="flex h-[2.45rem] items-center justify-end text-sm font-medium text-ink">{money(num(h.shares) * num(h.price || h.avgCost))}</span></Box></>}
          </Line>
        );
      })}
      <TotalAsk s={s} />
      <div className="mt-3 rounded-xl bg-surface p-3" onKeyDown={addOnEnter(() => ready && (add(), true))}>
        <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_6.5rem_auto]">
          {by === "value" ? <>
            <Box label="What it is"><Select label="Kind of investment" className="w-full" value={f.cls} options={CLASSES} onChange={put("cls")} /></Box>
            <Box label="Name, if you like"><TextBox live value={f.label} onChange={put("label")} placeholder="Brokerage" /></Box>
            <Box label="Worth now"><NumberBox live label="Value" className="w-full" value={f.value} blank={!f.value} onChange={put("value")} /></Box></> : <>
            <div className="relative min-w-0"><Box label="Ticker"><TextBox live value={f.symbol} onChange={(v) => setF((x) => ({ ...x, symbol: v, picked: false }))} placeholder="Ticker or fund name" /></Box>
              {hits.length > 0 && <div className="absolute left-0 top-full z-20 mt-1 w-72 rounded-xl border border-line bg-card p-1 shadow-xl">{hits.map((h) => <button key={h.ticker} type="button" className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-surface" onClick={() => setF((x) => ({ ...x, symbol: h.ticker, picked: true }))}><strong>{h.ticker}</strong> {h.name}</button>)}</div>}</div>
            <Box label="Shares"><NumberBox live label="Shares" kind="count" className="w-full" value={f.shares} blank={!f.shares} onChange={put("shares")} /></Box>
            <Box label="Price today"><NumberBox live label="Price" className="w-full" value={f.price} blank={!f.price} placeholder={auto ? "Live" : ""} onChange={put("price")} /></Box></>}
          <Btn kind="primary" className="h-[2.45rem]" disabled={!ready} onClick={add}>Add</Btn>
        </div>
        <Link className="mt-2" onClick={() => { setBy(by === "value" ? "ticker" : "value"); setF({ cls: "us" }); }}>{by === "value" ? "Add by ticker and shares instead" : "Add by value instead"}</Link>
      </div>
    </div>
  );
}

export function GoalRows({ s, goals }) {
  const [f, setF] = useState({}), put = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="lines">
      {s.goals.map((g) => {
        const r = goals.list.find((x) => x.id === g.id) || {}, share = num(g.amount) > 0 ? Math.min(100, (num(g.saved) / num(g.amount)) * 100) : 0;
        return (
          <div key={g.id} className="border-b border-line pb-3 pt-1 last:border-0">
            <Line plain two="1fr 1fr 1.35fr" what={g.label || "goal"} onRemove={() => drop("goals", g.id, g.label || "Goal")}>
              <Box label="Goal"><TextBox aria-label="Goal" value={g.label} onChange={(v) => change("goals", g.id, "label", v)} /></Box>
              <Box label="Saved"><NumberBox label={g.label + " saved"} className="w-full" value={g.saved} blank={!num(g.saved)} onChange={(v) => change("goals", g.id, "saved", v)} /></Box>
              <Box label="Needed"><NumberBox label={g.label + " amount"} className="w-full" value={g.amount} blank={!num(g.amount)} onChange={(v) => change("goals", g.id, "amount", v)} /></Box>
              <Box label="By"><input type="month" aria-label={g.label + " date"} className="input" value={g.due} onChange={(e) => change("goals", g.id, "due", e.target.value)} /></Box>
            </Line>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-track"><div className="h-full rounded-full bg-accent" style={{ width: share + "%" }} /></div>
            <div className="mt-1 text-xs text-muted">{r.funded ? "Fully saved." : r.pastDue ? "The date has passed. Move it, or remove the goal." : r.monthly != null ? `${money(r.monthly)} a month gets you there. Until then, keep it in ${((r.hold && r.hold[1]) || "cash or T-bills").replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}.`.replace("in mostly", "mostly in") : "Add a date to see what it takes each month."}</div>
          </div>
        );
      })}
      <form className="grid grid-cols-2 items-end gap-2 pt-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_9rem_auto]" onSubmit={(e) => { e.preventDefault(); if (!f.label) return; edit((d) => { d.goals.push({ id: uid("g"), label: f.label, amount: num(f.amount), saved: 0, due: f.due || "" }); d.profile.activeAccounts.goals = true; }, "Add a goal"); setF({}); }}>
        <Box label="New goal"><TextBox live value={f.label} onChange={put("label")} placeholder="House, car, trip" /></Box>
        <Box label="Needed"><NumberBox live label="Amount" className="w-full" value={f.amount} blank={!f.amount} onChange={put("amount")} /></Box>
        <Box label="By"><input type="month" aria-label="Date" className="input" value={f.due || ""} onChange={(e) => put("due")(e.target.value)} /></Box>
        <button className="btn btn-primary h-[2.45rem]" disabled={!f.label}>Add</button>
      </form>
    </div>
  );
}

export function ExtraRows({ s }) {
  const joint = s.profile.filingStatus === "mfj";
  return (
    <div className="lines">
      {s.extraAccounts.map((a) => (
        <Line key={a.id} cols={joint ? "" : "minmax(0,1fr) 11.5rem 7rem"} two={joint ? "1.7fr 1.1fr 1fr" : "1.5fr 1fr"} what={a.label || "account"} onRemove={() => drop("extraAccounts", a.id, a.label || "Account")}>
          <Box label="Account"><TextBox aria-label="Account" value={a.label} placeholder="Old employer" onChange={(v) => change("extraAccounts", a.id, "label", v)} /></Box>
          <Box label="Type"><Select label="Type" className="w-full" value={a.type} options={[["k401", "Old 401(k) or 403(b)"], ["trad_ira", "Traditional IRA"], ["roth_ira", "Roth IRA"]]} onChange={(v) => change("extraAccounts", a.id, "type", v)} /></Box>
          {joint && <Box label="Whose"><Select label="Owner" className="w-full" value={a.owner} options={[["you", "Yours"], ["partner", "Partner's"]]} onChange={(v) => change("extraAccounts", a.id, "owner", v)} /></Box>}
          <Box label="Balance"><NumberBox label={(a.label || "Account") + " balance"} className="w-full" value={a.balance} blank={!num(a.balance)} onChange={(v) => change("extraAccounts", a.id, "balance", v)} /></Box>
        </Line>
      ))}
      <Btn small className="mt-3" onClick={() => edit((d) => { d.extraAccounts.push({ id: uid("x"), label: "", type: "k401", owner: "you", balance: 0, feePct: 0 }); }, "Add an account")}>+ Old 401(k) or another IRA</Btn>
    </div>
  );
}
export { uid };
