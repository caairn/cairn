import { useEffect, useState } from "react";
import { C, DID, lay, num, money, short, pct, oddsPct, plural } from "../core/engine.js";
import { edit } from "../core/store.js";
import { toast, askPebble, getUI, cheer, go, editAnswer } from "../core/ui.js";
import { checklist, ending, mark, results } from "../core/plan.js";
import { isTrying, tryStep, askedFor, tryingPatch, triedState, keepTrying, stopTrying } from "../core/trying.js";
import { paidThrough } from "../core/paycheck.js";
import { leftOut, missing, planOut, retired, stopped, worthGap, FIELDS } from "../core/fields.js";
import { matchUnknown } from "../plans/directory.js";
import { windowCase } from "../core/window.js";
import { splitWindfall, cashFlow, feesIn } from "../core/extras.js";
import { explain } from "../pebble/language.js";
import { Btn, Link, Row, Fold, NumberBox, TextBox, Chevron, Cross, Why, cx } from "../ui/kit.jsx";
import { Weigh, Tick, TONE } from "./PlanParts.jsx";
import { Paycheck } from "./Paycheck.jsx";
import { OfferCard } from "./Offer.jsx";
import { Finish, Finishing, Missing } from "./Unfinished.jsx";
import { unfinished } from "../core/ask.js";
import { uid } from "./Lists.jsx";

const say = (patch) => Object.entries(patch).map(([path, v]) => { const f = FIELDS[path.replace("profile.", "")]; return f.kind === "money" ? money(v) : pct(v, 2); }).join(", ");
/* Ends a step, or moves it between groups. A step with a number of its own puts that number in as well. */
function finish(s, item, what) {
  edit((d) => { mark(d, item, what === "set" ? "done" : what); if (what === "set") lay(d, item.patch, DID); }, item.title);
  if (what === "set" || what === "done") cheer();
  toast(what === "start" ? "Moved to Under way. It closes once your numbers show it." : what === "skip" ? "Moved to Not for me." : what === "open" ? "Back on your list." : "Done: " + item.title + ".", true);
}

/* One step: a number for its place, no box to tick. What closes it is inside, and it's never more than one main button. */
function Step({ s, item, n, open, onToggle, lit }) {
  const tick = (k) => edit((d) => { d.planSteps = { ...d.planSteps, [item.id]: { ...(d.planSteps || {})[item.id], [k]: !item.ticked[k] } }; }, "Small step");
  const small = item.steps.filter(([k]) => item.ticked[k]).length, end = ending(s, item), set = end === "set", trying = isTrying(s, item.id), to = item.closes, act = (what) => () => finish(s, item, what);
  const main = set ? [`${item.did || "Done"}: set it to ${say(item.patch)}`, act("set")] : end === "rate" ? ["Enter the rate", () => editAnswer("debts")] : end === "nomatch" ? ["Enter the match", () => editAnswer("k401MatchRatePct")] : end === "match" ? ["It's right", act("done")] : item.under ? [to[0], () => go(...to.slice(1))] : end === "start" ? ["I've started this", act("start")] : ["Mark done", act("done")];
  const other = set ? [item.id === "act_fees" ? "Enter another fee" : "I chose another amount", () => (item.id === "act_fees" ? go("investing", "fees") : editAnswer(item.field))] : end === "nomatch" ? ["They don't match", act("done")] : end === "match" ? ["Change the match", () => editAnswer("k401MatchRatePct")] : item.id === "act_window" ? ["Say if your plan has one", () => go("investing", "window")] : end === "start" && !item.under ? [to[0], () => go(...to.slice(1))] : null;
  return (
    <article id={"step-" + item.id} className={cx("rounded-2xl border bg-card", lit ? "lit" : "border-line")}>
      <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          {n > 0 && <span className="w-5 shrink-0 font-semibold text-muted">{n}</span>}
          <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">{item.title}{item.star && !item.under && <> <span className="badge">{TONE[windowCase(s).fit]}</span></>}</span>{item.impact && <span className="block text-[13px] text-muted">{item.impact}</span>}</span>
          {small > 0 && <span className="shrink-0 pt-0.5 text-xs text-muted">{small} of {item.steps.length}</span>}
        </button>
        {set && item.tries && !item.under && <Btn small kind={trying ? "primary" : "soft"} aria-pressed={trying} aria-label={"Try it: " + item.title} className="-my-0.5 min-w-[60px] shrink-0" onClick={() => tryStep(item)}>{trying ? "Trying" : "Try it"}</Btn>}
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={onToggle} className="shrink-0 py-1"><Chevron className={open ? "rotate-180" : ""} /></button>
      </div>
      {open && (
        <div className={cx("space-y-4 border-t border-line px-4 py-4 sm:px-5", n > 0 && "sm:!pl-[3.25rem]")}>
          {item.under && <p className="rounded-xl bg-soft px-3 py-2 text-sm">{item.was ? "You ticked this off before, and your numbers still show it isn't finished. " : ""}It closes by itself once your numbers show it.</p>}
          {item.detail && <p>{item.detail}</p>}
          {item.steps.length > 0 && <div><h4 className="mb-0.5 text-xs font-medium text-muted">How to do it</h4>{item.steps.map(([k, title]) => <Tick key={k} on={!!item.ticked[k]} onChange={() => tick(k)} title={title} />)}</div>}
          {set && paidThrough(item.patch) && <Paycheck s={s} patch={item.patch} />}
          {item.weigh && item.id === "act_window" ? <Weigh pros={item.weigh.pros} cons={item.weigh.cons} /> : null}
          {item.math && item.math.length > 0 && <details><summary className="link w-fit text-xs">Show the math</summary><dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[13px]">{item.math.map(([k, v], i) => [<dt key={k + i} className="text-muted">{k}</dt>, <dd key={i} className="text-right font-medium">{v}</dd>])}</dl></details>}
          <div className="flex flex-wrap gap-2">
            <Btn small kind="primary" onClick={main[1]}>{main[0]}</Btn>
            {other && <Btn small onClick={other[1]}>{other[0]}</Btn>}
            {item.under && <><Btn small onClick={act("open")}>Put it back on my list</Btn><Btn small onClick={act("close")}>Close it anyway</Btn></>}
            <Btn small onClick={() => askPebble("Why should I " + item.title.charAt(0).toLowerCase() + item.title.slice(1) + "?")}>Ask Pebble why</Btn>
            {!item.under && <Btn small onClick={act("skip")}>Not for me</Btn>}
          </div>
        </div>
      )}
    </article>
  );
}
/* A line that's finished with, or one of your own: nothing to open, and one thing to do with it. */
const Plain = ({ title, quiet, children }) => <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-2 sm:px-5"><span className={cx("min-w-0", quiet && "text-muted")}>{title}</span><span className="flex shrink-0 items-center gap-3">{children}</span></div>;

export default function Plan({ s, lit }) {
  const list = checklist(s), [open, setOpen] = useState(() => (getUI().lit || "").replace("step-", "")), [mine, setMine] = useState("");
  useEffect(() => { if (lit.startsWith("step-")) setOpen(lit.slice(5)); }, [lit]);
  const step = (i, n) => <Step key={i.id} s={s} item={i} n={n} open={open === i.id} onToggle={() => setOpen(open === i.id ? "" : i.id)} lit={lit === "step-" + i.id} />;
  const group = (title, items, note, from) => items.length > 0 && <section className="space-y-2"><h2 className="font-semibold">{title}{note && <span className="ml-2 text-xs font-normal text-muted">{note}</span>}</h2>{items.map((i, n) => step(i, from == null ? 0 : from + n))}</section>;
  const first = list.now.filter((i) => i.kind !== "info"), core = unfinished(s).core.length > 0, away = (title, items) => items.length > 0 && <details><summary className="link w-fit text-xs">{title} ({items.length})</summary><div className="mt-2 space-y-1">{items.map((i) => <Plain key={i.id} quiet title={i.title}><Link aria-label={"Put back: " + i.title} onClick={() => finish(s, i, "open")}>Put it back</Link></Plain>)}</div></details>;
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
      <div className="space-y-5">
        {!first.length && core ? <Finish s={s} main /> : <div className="card flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60"><h1 className="text-lg font-semibold">{list.open.length ? "Your next steps" : list.under.length ? "Keep going on what you've started" : "You're all caught up"}</h1><p className="text-[13px] text-muted">{[list.open.length && `${list.open.length} to go`, list.under.length && `${list.under.length} under way`, list.done.length && `${list.done.length} done`].filter(Boolean).join(", ")}{list.open.length > 0 && ". Open one for why and how. Most close by themselves once your numbers show it."}</p></div>
          <Btn onClick={() => window.print()}>Print my plan</Btn>
        </div>}
        {group("Do first", first, "", 1)}
        {group("Under way", list.under)}
        {group("Then", list.next, "", first.length + 1)}
        {group("Paperwork", list.paper, "Free or cheap, and easy to put off")}
        <section className="space-y-2">
          <h2 className="font-semibold">Your own to-dos</h2>
          {list.mine.map((i) => <Plain key={i.id} title={i.title}><Btn small aria-label={"Done: " + i.title} onClick={() => finish(s, i, "done")}>Done</Btn><button type="button" aria-label={"Remove " + i.title} className="flex h-7 w-7 items-center justify-center text-muted hover:text-danger" onClick={() => edit((d) => { d.todos = d.todos.filter((t) => t.id !== i.id); }, "Remove a to-do")}><Cross /></button></Plain>)}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const text = mine.trim(); if (!text) return; edit((d) => { d.todos = (d.todos || []).concat({ id: uid("t"), text, done: false }); }, "Add a to-do"); setMine(""); }}><TextBox live value={mine} onChange={setMine} placeholder="Add something, like call HR about the match" aria-label="New to-do" className="!bg-card" /><button className="btn" disabled={!mine.trim()}>Add</button></form>
        </section>
        <section className="space-y-2"><h2 className="font-semibold">When something comes up</h2>{!retired(s) && <OfferCard s={s} lit={lit === "offer"} />}<Windfall s={s} /></section>
        {away("Done", list.done)}
        {away("Not for me", list.skipped)}
      </div>

      <Numbers s={s} list={list} />
    </div>
  );
}

function Windfall({ s }) {
  const [cash, setCash] = useState(5000), need = missing(s, "cash");   // the order depends on what a month costs
  return (
    <Fold title="A bonus or refund" sub="Where it does the most good, in the same order as your steps">
      {need.length ? <Missing list={need} /> : <><div className="flex items-center justify-between gap-3 pb-1"><span className="font-medium">How much?</span><NumberBox live label="Amount" value={cash} onChange={setCash} /></div>
      {splitWindfall(s, cash).map((r, i) => <Row key={r.label} label={`${i + 1}. ${r.label}`} sub={r.sub}>{money(r.amount)}</Row>)}</>}
    </Fold>
  );
}

/* The main results, and what they'd be with the steps switched on. On a narrow screen it rides along the bottom while
   something is being tried, so the numbers move where you can see them. */
function Numbers({ s, list }) {
  const patch = tryingPatch(s), rows = results(s, triedState(s)), asked = patch ? explain(askedFor(s), s) : [], n = patch ? explain(patch, s).length : 0, spare = rows.find((r) => /^Spare/.test(r.label)), can = list.open.some((i) => i.tries && ending(s, i) === "set"), core = unfinished(s).core;
  return (
    <section id="numbers" aria-live="polite" className={cx("card lg:sticky lg:top-[7.25rem]", patch && "!border-accent max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:shadow-2xl")}>
      <h2 className="text-[15px] font-semibold leading-6">{patch ? `Trying ${plural(n, asked.length ? "change" : "step")}, not saved` : "Your numbers today"}</h2>
      <p className="text-xs text-muted">{patch ? "Keep it once you've made the change for real" : can ? "Press Try it on a step to see them move" : rows.some((r) => r.wait) && core.length ? <>Some wait for answers. <Finishing s={s} at={core[0].at} /></> : "What your plan rests on"}</p>
      {asked.length > 0 && <p className="mt-1.5 text-xs">{asked.map((x) => `${x.label}: ${x.from} to ${x.to}`).join(". ")}.</p>}
      <div className="mt-2">
        {rows.map((r, i) => <Row key={i} label={r.label} sub={r === spare && "After spending and saving"} className={cx(patch && i > 2 && "max-lg:hidden")}>{r.wait ? "–" : r.changed ? <><span className="font-normal text-muted">{r.from}</span> to <span className={cx("font-semibold", r.better === true && "text-accent", r.better === false && "text-danger")}>{r.to}</span></> : patch ? r.to : <Why of={r.why}>{r.to}</Why>}</Row>)}
      </div>
      {!patch && leftOut(s) && rows.some((r) => !r.wait) && <p className="mt-2 text-xs text-muted">{leftOut(s)}</p>}
      {patch && spare && !spare.wait && spare.changed && spare.value < 0 && <p className="mt-2 text-xs text-danger">That's {money(-spare.value)} a month more than you have.{asked.length ? "" : " Start with the steps nearest the top."}</p>}
      {(patch || can) && <div className="mt-3 flex min-h-[38px] items-center gap-2">{patch ? <><Btn small kind="primary" onClick={keepTrying}>Keep this</Btn><Btn small onClick={stopTrying}>Clear</Btn></> : can && <p className="text-xs text-muted">Steps with no Try it button help in other ways, such as lower fees or a cash cushion.</p>}</div>}
    </section>
  );
}

/* The printed plan: a page or two with the numbers, the checklist with boxes to tick, and what it assumes. */
export function PrintReport({ s, m }) {
  const list = checklist(s), f = cashFlow(m), p = s.profile, wait = (page) => missing(s, page).length > 0, v = (page, x) => (wait(page) ? "–" : x), out = retired(s), first = m.goal.taxInRetirement || {}, notes = [worthGap(s), leftOut(s)].filter(Boolean);
  const line = (k, x) => <div key={k} className="flex justify-between border-b border-line py-1"><span>{k}</span><strong>{x}</strong></div>;
  const items = (title, arr) => arr.length > 0 && <section className="mt-4"><h2 className="mb-1 font-semibold">{title}</h2>{arr.map((i) => <div key={i.id} className="flex gap-2 border-b border-line py-1.5"><span className="mt-0.5 h-3.5 w-3.5 shrink-0 border border-ink text-center text-[10px] leading-3">{i.done ? "✓" : ""}</span><div><strong>{i.title}</strong>{i.impact ? <span className="text-muted">. {i.impact}</span> : ""}{!i.done && i.steps.map(([k, t]) => <div key={k} className="text-muted">{i.ticked[k] ? "✓ " : "– "}{t}</div>)}</div></div>)}</section>;
  return (
    <div className="print-only p-2 text-[12px] leading-snug">
      <header className="flex items-end justify-between border-b border-ink pb-2"><div><h1 className="text-xl font-semibold">{p.name ? p.name + "'s plan" : "My plan"}</h1><div>Made with Cairn on {new Date().toLocaleDateString("en-US", { dateStyle: "long" })}{s.isDemo ? ". Sample household" : ""}</div></div></header>
      <section className="mt-3 grid grid-cols-2 gap-x-8">
        <div>{line("Net worth", money(m.totals.netWorth))}{line("Invested", money(m.totals.totalInvestments))}{line("Cash", money(m.totals.cash))}{line("Debt", money(m.totals.totalDebt))}{out ? <>{line("Spending, a year", v("retirement", money(m.goal.goalAnnualSpend)))}{line("From savings, a year", v("retirement", money(m.goal.netSpendFromPortfolio)))}</> : <>{line("Take-home pay, a month", v("taxes", money(f.home)))}{line("Spending, a month", v("cash", money(f.spend)))}{line("Left over, a month", v("cash", money(f.left)))}</>}</div>
        <div>{line(`Odds your money lasts to ${C.planToAge()}`, v("retirement", oddsPct(m.mc.successRatePct)))}{!out && <>{!stopped(s) && line("Retire at", v("retirement", num(p.retireAge)))}{(wait("retirement") || m.goal.years > 0) && line(wait("retirement") ? "Projected at retirement" : `Projected at ${m.goal.retireAge}`, v("retirement", short(m.goal.projected)))}{line("Target", v("retirement", short(m.goal.targetNestEgg)))}</>}{line("Income tax a year", out ? v("retirement", money(first.total || 0)) : v("taxes", money(m.tax.totalIncomeTax)))}{!out && line("Employer match", matchUnknown(s) || planOut(s) ? "–" : v("taxes", `${money(m.tax.k401EmployerMatch)} of ${money(m.tax.k401MaxMatch)}`))}{line("Mix now", `${pct(m.port.stocksPct)} stocks, target ${m.port.target.stocks}%`)}</div>
      </section>
      {notes.length > 0 && <p className="mt-2 text-muted">{notes.join(" ")}</p>}
      {items("Do first", list.now)}{items("Under way", list.under)}{items("Then", list.next)}{items("Paperwork", list.paper)}{items("Your own", list.mine)}{items("Done", list.done)}
      <p className="mt-4 text-muted">Estimates for education, not investment, tax or legal advice. Based on {m.tax.year} federal and state tax rules, {pct(m.goal.realReturnPct, 1)} yearly growth after inflation{feesIn(m).cost ? ", fund fees" : ""} and 600 simulated markets. Actual results will differ.</p>
    </div>
  );
}
