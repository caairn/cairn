/* Editable lists: debts, brokerage holdings, goals, extra accounts. Each one is a line of boxes. */
import { Fragment, useEffect, useRef, useState } from "react";
import { C, num, money } from "../core/engine.js";
import { edit, getState } from "../core/store.js";
import { DEBTS } from "../core/setup.js";
import { toast, useUI, openModal } from "../core/ui.js";
import { isDesktop } from "../core/desktop.js";
import { answerTotal, brokerage, listed, lumped, recount, totalAsk, unlisted } from "../core/fit.js";
import { ticker, wanted, pricesOn, refreshPrices, typePrice, when } from "../core/prices.js";
import { Pill } from "../ui/charts.jsx";
import { Add, Aside, Boxes, Btn, Cell, Link, MonthBox, N, NumberBox, P, Remove, Seg, Select, T, TextBox, addOnEnter, cx, lower, useBetweenClicks } from "../ui/kit.jsx";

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
    <Aside role="status" id="total-ask">
      <P size="c"><T>{x.over >= 1 ? `You've listed ${money(x.over)} more than the total you typed for this account. If one is wrong, change it in the list.` : `Is your brokerage total ${x.still ? "still " : ""}${money(x.total)}?`}</T>{x.over < 1 && unlisted(s) && " If it's neither, set Everything else to what the rest is worth, cash included."}</P>
      <div className="acts !mt-3">{x.over < 1 && <Btn small onClick={() => say(true)}>Yes</Btn>}<Btn small onClick={() => say(false)}>{x.over >= 1 ? `The total is ${money(x.other)}` : `No, it's ${money(x.other)}`}</Btn></div>
    </Aside>
  );
}

export function DebtRows({ s }) {
  const put = (d, k, flag) => (v, emptied) => edit((x) => { const y = x.debts.find((z) => z.id === d.id); y[k] = v; if (v || emptied) delete y[flag]; else y[flag] = true; }, "Change " + (d.name || "debt"), "debts" + d.id + k);
  return (
    <div className="lines">
      {s.debts.map((d) => (
        <div key={d.id} className="line" role="group" aria-label={d.name || "Debt"}>
          <Cell className="cell-name" label="Debt"><TextBox aria-label="Debt" value={d.name} placeholder="Name" onChange={(v) => change("debts", d.id, "name", v)} /></Cell>
          <Cell label="Balance"><NumberBox label={d.name + " balance"} value={d.balance} blank={!num(d.balance) && !d.paid} onChange={put(d, "balance", "paid")} /></Cell>
          <Cell label="Interest rate"><NumberBox label={d.name + " APR"} kind="pct" max={99} value={d.apr} blank={!num(d.apr) && !d.noInterest} onChange={put(d, "apr", "noInterest")} /></Cell>
          <Cell label="Minimum" unit="a month"><NumberBox label={d.name + " minimum payment"} value={d.minPayment} blank={!num(d.minPayment)} onChange={(v) => change("debts", d.id, "minPayment", v)} /></Cell>
          <Remove what={d.name || "debt"} act={() => drop("debts", d.id, d.name || "Debt")} />
        </div>
      ))}
      <div className="adds">{DEBTS.map(([label, name]) => <Add key={label} onClick={() => edit((d) => { const id = uid("d"); d.debts.push({ id, name, balance: 0, apr: 0, minPayment: 0 }); if (name === "Mortgage") d.profile.mortgageDebtId = id; }, "Add " + label)}>{label}</Add>)}</div>
    </div>
  );
}

const CLASSES = [["us", "US stocks"], ["intl", "International stocks"], ["bond", "Bonds"], ["cash", "Cash or money market"], ["crypto", "Crypto"]];
/* Under Brokerage: where their prices come from, and how to change that. Only Cairn.exe can fetch them. */
export function PriceLine({ s }) {
  const { prices: x } = useUI(), mine = s.holdings.filter((h) => ticker(h) && h.priceOwn).map((h) => h.symbol), held = s.holdings.some(ticker);
  if (!isDesktop() || !held) return null;
  if (!pricesOn(s)) return <p className="d">Cairn can fill in these prices. <Link onClick={() => openModal("prices")}>Turn on live prices</Link></p>;
  const names = (list) => list.join(", ");
  return (
    <div className="d" aria-live="polite">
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
  const [by, setBy] = useState("value"), [f, setF] = useState({ cls: "us" }), [adding, setAdding] = useState(false), shut = s.holdings.length > 0 && !lumped(s) && !adding, box = useRef(null), more = useRef(null), moved = useRef(false), turn = (on) => { moved.current = true; setAdding(on); };
  useEffect(() => { if (!moved.current) return; moved.current = false; const el = shut ? more.current : box.current && box.current.querySelector("button[aria-pressed=true]"); if (el) el.focus(); });   // the button pressed is gone then, so the cursor goes on to the boxes, or back
  const put = (k) => (v) => setF((x) => ({ ...x, [k]: v })), hits = by === "ticker" && f.symbol && !f.picked ? C.fundSuggest(f.symbol, { limit: 5 }) : [];
  const add = () => {
    const priced = by === "value" || num(f.price) > 0;
    let left = null;
    edit((d) => { d.holdings.push(by === "value" ? { id: uid("h"), symbol: (f.label || CLASSES.find(([k]) => k === f.cls)[1]).toUpperCase(), label: f.label || CLASSES.find(([k]) => k === f.cls)[1], cls: f.cls, shares: 1, price: num(f.value), avgCost: num(f.value) } : { id: uid("h"), symbol: f.symbol.trim().toUpperCase(), shares: num(f.shares), price: num(f.price), avgCost: num(f.price), ...(auto && num(f.price) > 0 ? { priceOwn: 1 } : {}) }); left = listed(d, d.holdings[d.holdings.length - 1]); d.profile.activeAccounts.brokerage = true; }, "Add a holding");
    setF({ cls: "us" }); setAdding(true); if (!priced) toast(`${f.symbol.trim().toUpperCase()} is on the list. It counts once its price is in.`, true); else if (left === null) tell(brokerage(s)); else toast(left >= 1 ? `${money(left)} of your ${money(brokerage(getState()))} is left to list.` : left > -1 ? "That's all of it listed." : `That's ${money(-left)} more than was left to list.`, true);
  };
  const auto = pricesOn(s) && !!ticker({ symbol: (f.symbol || "").trim().toUpperCase() });
  const ready = by === "value" ? num(f.value) > 0 : f.symbol && num(f.shares) > 0 && (num(f.price) > 0 || auto);
  const worth = (h) => num(h.shares) * num(h.price || h.avgCost);
  return (
    <div className="lines">
      {s.holdings.map((h, i) => {
        const id = h.id || i, simple = !!h.cls && num(h.shares) === 1, name = h.label || h.symbol, kind = simple ? CLASSES.find(([k, t]) => k === h.cls && t !== h.label)?.[1] : (C.POPULAR_META[h.symbol] || {}).name || (s.symbolMeta[h.symbol] || {}).name, price = (v) => revise(s, h, (x) => typePrice(x, v), "Change", "price" + id), out = <Remove what={name} act={() => revise(s, h, () => true, "Remove " + name, undefined, name + " removed.")} />;
        if (lumped(s)) return <P key={id} size="c"><N at="holdings">{money(num(h.shares) * num(h.price))}</N> in all. Nothing listed yet.</P>;
        return <div key={id} className="line" role="group" aria-label={name}>
          <div className="line-name"><strong>{name}</strong>{kind && <span>{kind}</span>}</div>
          {simple ? <Cell label="Value"><NumberBox label={h.label + " value"} value={h.price} onChange={price} /></Cell> : <>
            <Cell label="Shares"><NumberBox label={h.symbol + " shares"} kind="count" value={h.shares} onChange={(v) => revise(s, h, (x) => { x.shares = v; }, "Change", "shares" + id)} /></Cell>
            <Cell label={num(h.price) || !num(h.avgCost) ? "Price" : "Price you paid"} unit={h.priceAt ? when(h.priceAt) : ""}><NumberBox label={h.symbol + " price"} value={h.price || h.avgCost} onChange={price} /></Cell>
            <div className="line-sum"><strong>{money(worth(h))}</strong></div></>}
          {out}
        </div>;
      })}
      <TotalAsk s={s} />
      {shut ? <Add ref={more} onClick={() => turn(true)}>Add a holding</Add> : <div ref={box} onKeyDown={addOnEnter(() => ready && (add(), true))}>
        <h3 className="h3">Add a holding</h3>
        <Boxes className="mb-2"><Cell label="Add it by" className="cell-seg"><Seg label="Add it by" value={by} options={[["value", "Its value"], ["ticker", "Ticker and shares"]]} onChange={(v) => { setBy(v); setF({ cls: "us" }); }} /></Cell></Boxes>
        <div className="line">{by === "value" ? <>
          <Cell label="Kind"><Select label="Kind of investment" value={f.cls} options={CLASSES} onChange={put("cls")} /></Cell>
          <Cell label="Value"><NumberBox live label="Value" value={f.value} blank={!f.value} onChange={put("value")} /></Cell>
          <Cell label="Name, if you like"><TextBox live data-optional="1" aria-label="Name, if you like" value={f.label} onChange={put("label")} /></Cell></> : <>
          <Cell label="Ticker"><span className="pick-in"><TextBox live aria-label="Ticker" value={f.symbol} onChange={(v) => setF((x) => ({ ...x, symbol: v, picked: false }))} placeholder="Ticker or fund name" />
            {hits.length > 0 && <span className="pick-list" onMouseDown={(e) => e.preventDefault()}>{hits.map((h) => <button key={h.ticker} type="button" onClick={() => setF((x) => ({ ...x, symbol: h.ticker, picked: true }))}><strong>{h.ticker}</strong> {h.name}</button>)}</span>}</span></Cell>
          <Cell label="Shares"><NumberBox live label="Shares" kind="count" value={f.shares} blank={!f.shares} onChange={put("shares")} /></Cell>
          <Cell label="Price today"><NumberBox live label="Price" value={f.price} blank={!f.price} placeholder={auto ? "Live" : ""} onChange={put("price")} /></Cell></>}</div>
        <div className="acts !mt-3"><Btn kind="primary" small disabled={!ready} onClick={add}>Add</Btn>{adding && <Btn small onClick={() => { turn(false); setF({ cls: "us" }); }}>Close</Btn>}</div>
      </div>}
    </div>
  );
}
/* A goal is one box, like a debt: what it costs, what's saved and what it takes a month. Pressing it opens its own boxes right under it, and
   pressing it again shuts them. The boxes beside it stay where they are. */
export function GoalRows({ s, goals }) {
  const [open, setOpen] = useState(null), [f, setF] = useState({}), [adding, setAdding] = useState(false), put = (k) => (v) => setF((x) => ({ ...x, [k]: v })), form = useRef(null), more = useRef(null), back = useRef(false), its = useRef(null), shut = () => { back.current = true; setAdding(false); };
  useEffect(() => { if (back.current && more.current) { back.current = false; more.current.focus(); } });   // the boxes are gone then, so the cursor goes to the button that opened them
  useEffect(() => { if (its.current) its.current.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [open]);   // on a phone they can open past the end of the screen
  const add = () => {
    if (!f.label) return;
    const at = form.current && form.current.contains(document.activeElement) && document.activeElement.matches("input[aria-label='New goal']") && !num(f.amount);
    if (at) return form.current.querySelector("input[aria-label='Amount']").focus();   // Enter after the name goes on to the amount
    edit((d) => { d.goals.push({ id: uid("g"), label: f.label, amount: num(f.amount), saved: 0, due: f.due || "" }); d.profile.activeAccounts.goals = true; }, "Add a goal"); setF({}); shut();
  };
  const of = (g) => goals.list.find((x) => x.id === g.id) || {}, by = (g) => new Date(g.due + "-02").toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const brief = (g, r) => [num(g.saved) > 0 && !r.funded && `${money(g.saved)} saved`, r.funded ? "Fully saved" : r.pastDue ? "The date has passed" : !num(g.amount) ? "" : r.monthly != null ? `${money(r.monthly)} a month to ${by(g)}` : "Add a date"].filter(Boolean).join(", ").replace(/, (The|Add)/, ". $1");
  const saved = (g) => (num(g.amount) > 0 ? Math.min(100, (num(g.saved) / num(g.amount)) * 100) : 0);
  const inside = (g, r) => { const share = saved(g); return (
    <div ref={its} className="boxes-all opened" role="group" aria-label={g.label || "Goal"}>
      <div className="line">
        <Cell className="cell-name" label="Goal"><TextBox aria-label="Goal" value={g.label} placeholder="Name" onChange={(v) => change("goals", g.id, "label", v)} /></Cell>
        <Cell label="Amount"><NumberBox label={g.label + " amount"} value={g.amount} blank={!num(g.amount)} onChange={(v) => change("goals", g.id, "amount", v)} /></Cell>
        <Cell label="Saved so far"><NumberBox label={g.label + " saved"} value={g.saved} onChange={(v) => change("goals", g.id, "saved", v)} /></Cell>
        <Cell label="By"><MonthBox label={g.label + " date"} value={g.due} onChange={(v) => change("goals", g.id, "due", v)} /></Cell>
        <Remove what={g.label || "goal"} act={() => { setOpen(null); drop("goals", g.id, g.label || "Goal"); }} />
      </div>
      <p className="line-note"><Pill value={share} label={`${Math.round(share)}% saved`} /> <T>{r.funded ? "Fully saved." : r.pastDue ? "The date has passed. Move it, or remove the goal." : r.monthly != null ? `${money(r.monthly)} a month gets you there. Keep it in ${lower((r.hold && r.hold[1]) || "cash or T-bills")}.`.replace("in mostly", "mostly in") : "Add a date to see what it takes each month."}</T></p>
    </div>
  ); };
  const boxes = s.goals.length > 0 && s.goals.map((g) => { const r = of(g), on = g.id === open; return <Fragment key={g.id}><button type="button" className={cx("cell shown", on && "on", !num(g.amount) && "cell-blank")} aria-expanded={on} onClick={() => setOpen(on ? null : g.id)}><span className="cell-l">{g.label || "Goal"}</span><span className="cell-v">{num(g.amount) ? money(g.amount) : "Add the amount"}</span>{num(g.amount) > 0 && <Pill value={saved(g)} label={`${Math.round(saved(g))}% saved`} />}{brief(g, r) && <span className={cx("cell-s", r.pastDue && !r.funded && "text-danger")}>{brief(g, r)}</span>}</button>{on && inside(g, r)}</Fragment>; });
  const adder = s.goals.length > 0 && !adding && <Add ref={more} onClick={() => { setOpen(null); setAdding(true); }}>Add a goal</Add>;
  return (
    <div className="lines">
      {boxes && <Boxes className="goals">{boxes}{adder}</Boxes>}
      {!adder && <form ref={form} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="line">
          <Cell className="cell-name" label="New goal"><TextBox live autoFocus={adding} aria-label="New goal" value={f.label} onChange={put("label")} placeholder="A house, a trip" /></Cell>
          <Cell label="Amount"><NumberBox live label="Amount" value={f.amount} blank={!f.amount} onChange={put("amount")} /></Cell>
          <Cell label="By"><MonthBox label="Date" value={f.due} onChange={put("due")} /></Cell>
        </div>
        <div className="acts !mt-3"><button className="btn btn-primary btn-sm" disabled={!f.label}>Add</button>{adding && <Btn small onClick={shut}>Cancel</Btn>}</div>
      </form>}
    </div>
  );
}

const TYPES = [["k401", "Old 401(k) or 403(b)"], ["trad_ira", "Traditional IRA"], ["roth_ira", "Roth IRA"]];
export const addExtra = () => edit((d) => { d.extraAccounts.push({ id: uid("x"), label: "", type: "k401", owner: "you", balance: 0, feePct: 0 }); }, "Add an account");
export function ExtraRows({ s }) {
  const joint = s.profile.filingStatus === "mfj";
  return (
    <div className="lines">
      {s.extraAccounts.map((a) => (
        <div key={a.id} className="line" role="group" aria-label={a.label || "Account"}>
          <Cell className="cell-name" label="From"><TextBox aria-label="Account" value={a.label} placeholder="Old employer" onChange={(v) => change("extraAccounts", a.id, "label", v)} /></Cell>
          <Cell className="cell-wide" label="Type"><Select label="Type" value={a.type} options={TYPES} onChange={(v) => change("extraAccounts", a.id, "type", v)} /></Cell>
          {joint && <Cell label="Whose"><Select label="Owner" value={a.owner} options={[["you", "Yours"], ["partner", "Partner's"]]} onChange={(v) => change("extraAccounts", a.id, "owner", v)} /></Cell>}
          <Cell label="Balance"><NumberBox label={(a.label || "Account") + " balance"} value={a.balance} blank={!num(a.balance)} onChange={(v) => change("extraAccounts", a.id, "balance", v)} /></Cell>
          <Remove what={a.label || "account"} act={() => drop("extraAccounts", a.id, a.label || "Account")} />
        </div>
      ))}
      <Add onClick={addExtra}>{s.extraAccounts.length ? "Another old account" : "Old 401(k) or another IRA"}</Add>
    </div>
  );
}
export { uid };
