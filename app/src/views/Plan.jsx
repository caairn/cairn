import { useState } from "react";
import { C, DID, lay, patched, num, money, short, pct, oddsPct, plural } from "../core/engine.js";
import { edit } from "../core/store.js";
import { toast, askPebble, cheer, go, editAnswer, openPart } from "../core/ui.js";
import { checklist, ending, mark, reasons, results, whyAsk } from "../core/plan.js";
import { isTrying, tryStep, withAmounts } from "../core/trying.js";
import { paidThrough } from "../core/paycheck.js";
import { leftOut, missing, planOut, retired, stopped, worthGap, FIELDS } from "../core/fields.js";
import { matchUnknown } from "../plans/directory.js";
import { splitWindfall, cashFlow, feesIn } from "../core/extras.js";
import { spareMath, spareWhy, unsaidSaving } from "../core/spare.js";
import { Acts, Aside, Boxes, Btn, Cell, Fig, Figs, Fold, NumberBox, P, Remove, Row, Rows, Said, Sub, T, TextBox, Top, cx } from "../ui/kit.jsx";
import { Trying, Weigh, Tick } from "./PlanParts.jsx";
import { Paycheck, YearEnd } from "./Paycheck.jsx";
import { Offer } from "./Offer.jsx";
import { NextCard, StepTitle, StepWorth } from "./Says.jsx";
import { Spare, saySpare } from "./Spare.jsx";
import { Finish, Missing } from "./Unfinished.jsx";
import { unfinished } from "../core/ask.js";
import { uid } from "./Lists.jsx";

const say = (patch) => Object.entries(patch).map(([path, v]) => { const f = FIELDS[path.replace("profile.", "")]; return f.kind === "money" ? money(v) : pct(v, 2); }).join(", ");
/* Ends a step, or moves it between groups. A step with a number of its own puts that number in as well. */
function finish(s, item, what) {
  edit((d) => { mark(d, item, what); if (what === "set") lay(d, item.patch, DID); }, item.title);
  if (what === "set" || what === "done") cheer();
  toast(item.split ? saySpare(item.split, what) : what === "start" ? "Moved to Under way. It closes once your numbers show it." : what === "skip" ? "Moved to Not for me." : what === "open" ? "Back on your list." : "Done: " + item.title + ".", true);
}

/* One step, opened: it takes the page. What to do is on top, then what it changes and why it's here. What closes it is one main button, with trying it, or
   the other answer to a question, beside it. The rest is a short list, in the same order everywhere: why, another way, "Not for me". */
function Step({ s, item: plain }) {
  const item = withAmounts(s, plain), none = item.split && item.split.sets + item.split.holds < 1;
  const tick = (k) => edit((d) => { d.planSteps = { ...d.planSteps, [item.id]: { ...(d.planSteps || {})[item.id], [k]: !item.ticked[k] } }; }, "Small step");
  const end = ending(s, item), set = end === "set", trying = isTrying(s, item.id), to = item.closes, act = (what) => () => { finish(s, item, what); go("plan"); }, { say: why, more: told } = reasons(s, item), more = item.split ? spareWhy(item.split) : told, sums = item.split ? spareMath(item.split) : item.math || [], say1 = item.patch ? say(item.patch) : "";
  const main = none ? ["Leave it as spare money", act("close")] : set && item.split ? ["Set these amounts", act("set")] : set ? [`${item.id === "act_fees" ? "I switched, so use" : item.size && item.size.key === "partnerIraAnnualContrib" ? "They'll put in" : /ira|savers/.test(item.id) ? "I'll put in" : item.id === "act_partner_match" ? "They set it to" : "I set it to"} ${say1}`, act("set")] : end === "rate" ? ["Enter the rate", () => editAnswer("debts")] : end === "nomatch" ? ["Enter the match", () => editAnswer("k401MatchRatePct")] : end === "match" ? ["It's right", act("done")] : item.under && to ? [to[0], () => go(...to.slice(1))] : item.under ? ["Mark done", act("close")] : end === "start" ? ["I've started this", act("start")] : ["Mark done", act("done")];
  const unsaid = item.split && unsaidSaving(item.split.m), other = item.split && (set || none) ? unsaid && ["Add what I save now", () => editAnswer(unsaid)] : set ? [item.id === "act_fees" ? "Enter another fee" : "I chose another amount", () => (item.id === "act_fees" ? go("investing", "fees") : editAnswer(item.field))] : end === "nomatch" ? ["They don't match", act("done")] : end === "match" ? ["Change the match", () => editAnswer("k401MatchRatePct")] : item.id === "act_window" ? [s.profile.planWindow === "yes" ? "More about each of these" : "Say if your plan has one", () => go("investing", "window")] : end === "start" && !item.under && to ? [to[0], () => go(...to.slice(1))] : null;
  const steps = item.steps.map(([k, title]) => <Tick key={k} on={!!item.ticked[k]} onChange={() => tick(k)} title={title} />);   // the lines of the split already say what to do, so there they fold away
  const pay = set && paidThrough(item.patch), can = set && item.tries && !item.under, answer = other && ["match", "nomatch"].includes(end), ask = () => askPebble(whyAsk(item)), wordy = ([, v]) => String(v).length > 22;   // wordy: a rule in words, such as a match, which goes above the amounts
  return (
    <Sub id={"step-" + item.id} back="your steps" tab="plan" title={(!pay || item.split) && <StepTitle s={s} item={item} />}>
      {!pay && !item.split && <P className="worth"><StepWorth s={s} item={item} /></P>}
      {item.under && <Aside>{item.was ? "You ticked this off before, and your numbers still show it isn't finished. " : ""}{item.split && !item.was ? "Update your numbers as it fills up, and this opens again for the next lines." : "It closes by itself once your numbers show it."}</Aside>}
      {pay && !item.split && <Paycheck s={s} patch={item.patch} />}
      {can && !item.split && <Would s={s} item={item} />}
      {item.split && <Spare s={s} item={plain} x={item.split} how={steps.length > 0 && <Fold label="How to do it">{steps}{pay && <Paycheck part s={s} patch={item.patch} />}</Fold>} late={pay && <YearEnd s={s} patch={item.patch} />} />}
      {why && <P size="c"><T>{why}</T></P>}
      {steps.length > 0 && !item.split && <div className="mt-7"><h2 className="h2">How to do it</h2>{steps}</div>}
      {item.weigh && item.id === "act_window" && <Weigh brief pros={item.weigh.pros} cons={item.weigh.cons} />}
      <Acts><Btn kind="primary" onClick={main[1]}>{main[0]}</Btn>{answer && <Btn onClick={other[1]}>{other[0]}</Btn>}{can && <Btn aria-pressed={trying} onClick={() => tryStep(item)}>{trying ? "Stop trying it" : "Try it first"}</Btn>}</Acts>
      <Rows>
        {!(more.length > 0 || sums.length > 0) ? <Row onClick={ask}>Ask Pebble about it</Row> : <Fold label={!sums.length ? "Why it's here" : more.length ? "Why, and the math" : "Show the math"}>{more.map((t) => <P key={t} size="c"><T>{t}</T></P>)}{sums.filter(wordy).map(([k, v]) => <P key={k} size="c">{k}: <strong>{v}</strong></P>)}{sums.some((x) => !wordy(x)) && <ul className="sums">{sums.filter((x) => !wordy(x)).map(([k, v]) => <li key={k}><strong>{v}</strong> <span>{k}</span></li>)}</ul>}<Acts><Btn small onClick={ask}>Ask Pebble about it</Btn></Acts></Fold>}
        {other && !answer && <Row onClick={other[1]}>{other[0]}</Row>}
        {item.under ? <><Row onClick={act("open")}>Put it back on my list</Row>{to && <Row onClick={act("close")}>Close it anyway</Row>}</> : <Row onClick={act("skip")}>Not for me</Row>}
      </Rows>
    </Sub>
  );
}
/* What a step would move, without saving anything. */
function Would({ s, item }) {
  const rows = results(s, patched(s, item.patch)).filter((r) => !r.wait && r.changed), odds = rows.find((r) => r.why === "odds"), tax = rows.find((r) => r.why === "incometax"), home = rows.find((r) => r.why === "takehome");
  if (!odds && !tax && !home) return null;
  return <Figs>{odds && <Fig label="Odds your money lasts" note={`${odds.from} now${item.size ? ". If you do it every year" : ""}`}><strong>{odds.to}</strong></Fig>}{home && !paidThrough(item.patch) && <Fig label="Take-home pay a month" note={`${home.from} now`}><strong>{home.to}</strong></Fig>}{tax && <Fig label="Income tax a year" note={`${tax.from} now`}><strong>{tax.to}</strong></Fig>}</Figs>;
}

let papers = false;   // whether the paperwork row was left open, since each step in it leads away and back
/* The first step has the card on top. The rest are a numbered list, with what each is worth under it. */
export default function Plan({ s, sub }) {
  const list = checklist(s), [mine, setMine] = useState(""), core = unfinished(s).core.length > 0;
  const steps = [...list.now.filter((i) => i.kind !== "info"), ...list.next], open = sub.startsWith("step-") && [...steps, ...list.under, ...list.paper].find((i) => "step-" + i.id === sub), first = steps[0];
  if (open) return <><Step key={open.id} s={s} item={open} /><Trying s={s} id="numbers" className="ride" /></>;
  if (sub === "offer" && !retired(s)) return <Offer s={s} />;
  if (sub === "windfall") return <Windfall s={s} />;
  const act = (i, what) => () => finish(s, i, what), end = first && ending(s, first);
  const group = (lead, items, each) => items.length > 0 && <section className="also"><h2 className="h3">{lead}</h2><Rows>{items.map(each)}</Rows></section>, step = (i) => <Row key={i.id} onClick={() => go("plan", "step-" + i.id)}>{i.title}</Row>;
  const closed = (label, items) => items.length > 0 && <Fold label={`${plural(items.length, "step")} ${label}`}><Rows>{items.map((i) => <Said key={i.id} end={<Btn small aria-label={"Put back: " + i.title} onClick={act(i, "open")}>Put back</Btn>}>{i.title}</Said>)}</Rows></Fold>;
  return <>
    <Top title="Plan">{first && list.open.length > 1 ? `${plural(list.open.length, "step")}, the most useful first.` : ""}</Top>
    {!first && core ? <Finish s={s} main /> : !first && !list.under.length && <section><h2 className="h2">You're all caught up</h2><P>Come back when something changes: your pay, a move, a new debt.</P></section>}
    <div className={cx("todo", first && steps.length > 1 && "todo-two")}>{first && <><div className="todo-now"><NextCard s={s} item={first} label="Do this first"><Btn kind="primary" onClick={() => go("plan", "step-" + first.id)}>Show me how</Btn>{["start", "done"].includes(end) ? <Btn onClick={act(first, end)}>{end === "start" ? "I've started this" : "Done already"}</Btn> : end === "set" && !first.split ? <Btn onClick={act(first, "set")}>Done already</Btn> : null}</NextCard></div>
      {steps.length > 1 && <section className="todo-then"><h2 className="h3">Then</h2><Rows className="steps">{steps.slice(1).map((i, n) => <Row key={i.id} n={n + 2} sub={<StepWorth s={s} item={i} />} onClick={() => go("plan", "step-" + i.id)}><strong><StepTitle s={s} item={i} /></strong></Row>)}</Rows></section>}</>}
    <div className="todo-rest">{group(first ? "Under way" : "Keep going on what you've started", list.under, step)}
    {!first && group("Paperwork", list.paper, step)}
    {group("Your own list", list.mine, (i) => <Said key={i.id} end={<><Btn small aria-label={"Done: " + i.title} onClick={act(i, "done")}>Done</Btn><Remove what={i.title} act={() => edit((d) => { d.todos = d.todos.filter((t) => t.id !== i.id); }, "Remove a to-do")} /></>}>{i.title}</Said>)}
    {sub === "own" && <form className="mt-6" onSubmit={(e) => { e.preventDefault(); const text = mine.trim(); if (!text) return; edit((d) => { d.todos = (d.todos || []).concat({ id: uid("t"), text, done: false }); }, "Add a to-do"); setMine(""); }}><div className="line max-w-2xl"><Cell className="cell-name" label="Your own step"><TextBox live autoFocus value={mine} onChange={setMine} placeholder="Call HR about the match" aria-label="New to-do" /></Cell><button className="btn btn-primary btn-sm" disabled={!mine.trim()}>Add it</button></div></form>}
    <section className="also"><Rows>
      {first && list.paper.length > 0 && <Fold label={`${plural(list.paper.length, "step")} of paperwork`} open={papers} onToggle={(open) => { papers = open; }}><Rows>{list.paper.map(step)}</Rows></Fold>}
      <Fold label={`${retired(s) ? "Bonus" : "Job offer, bonus"}, your own step, printing`}><Rows>{!retired(s) && <Row onClick={() => openPart("offer")}>A job offer</Row>}<Row onClick={() => openPart("windfall")}>A bonus or refund</Row>{sub !== "own" && <Row onClick={() => openPart("own")}>Add your own step</Row>}<Row onClick={() => window.print()}>Print my plan</Row></Rows></Fold>
      {closed("done", list.done)}{closed("not for you", list.skipped)}
    </Rows></section></div></div>
    <Trying s={s} id="numbers" className="ride" />
  </>;
}

function Windfall({ s }) {
  const [cash, setCash] = useState(5000), need = missing(s, "cash");   // the order depends on what a month costs
  if (need.length) return <Sub back="your steps" tab="plan" title="A bonus or refund"><Missing list={need} /></Sub>;
  const rows = splitWindfall(s, cash);
  return (
    <Sub back="your steps" tab="plan" title="A bonus or refund">
      <Boxes className="mt-6"><Cell label="How much"><NumberBox live label="Amount" value={cash} onChange={setCash} /></Cell></Boxes>
      <h2 className="h3">Where it does the most good</h2>
      <ul className="sums">{rows.map((r) => <li key={r.label}><strong>{money(r.amount)}</strong> <span>{r.label}{r.sub && <small><T>{r.sub}</T></small>}</span></li>)}</ul>
    </Sub>
  );
}

/* The printed plan: a page or two with the numbers, the checklist with boxes to tick, and what it assumes. */
export function PrintReport({ s, m }) {
  const list = checklist(s), f = cashFlow(m), p = s.profile, wait = (page) => missing(s, page).length > 0, v = (page, x) => (wait(page) ? "–" : x), out = retired(s), first = m.goal.taxInRetirement || {}, notes = [worthGap(s), leftOut(s)].filter(Boolean);
  const items = (title, arr) => arr.length > 0 && <section className="mt-5"><h2 className="mb-1 text-[15px] font-bold">{title}</h2>{arr.map((i) => <div key={i.id} className="flex gap-2.5 py-1"><span className="mt-0.5 h-3.5 w-3.5 shrink-0 border border-ink text-center text-[10px] leading-3">{i.done ? "✓" : ""}</span><div><strong>{i.title}</strong>{i.impact ? `. ${i.impact}` : ""}{i.done ? "" : ". "}{!i.done && i.steps.map(([k, t]) => `${i.ticked[k] ? "✓ " : ""}${t}`).join(". ")}{!i.done && i.steps.length ? "." : ""}</div></div>)}</section>;
  return (
    <div className="print-only p-2 text-[13px] leading-snug">
      <header className="flex items-end justify-between border-b border-ink pb-2"><div><h1 className="text-xl font-semibold">{p.name ? p.name + "'s plan" : "My plan"}</h1><div>Made with Cairn on {new Date().toLocaleDateString("en-US", { dateStyle: "long" })}{s.isDemo ? ". Sample household" : ""}</div></div></header>
      <p className="mt-3 text-[15px] leading-relaxed">I'm worth <strong>{money(m.totals.netWorth)}</strong>, with <strong>{money(m.totals.totalInvestments)}</strong> invested, <strong>{money(m.totals.cash)}</strong> in cash and <strong>{money(m.totals.totalDebt)}</strong> of debt. {out
        ? <>I spend <strong>{v("retirement", money(m.goal.goalAnnualSpend))}</strong> a year, and <strong>{v("retirement", money(m.goal.netSpendFromPortfolio))}</strong> of it comes from savings.</>
        : <>I take home <strong>{v("taxes", money(f.home))}</strong> a month, spend <strong>{v("cash", money(f.spend))}</strong> and have <strong>{v("cash", money(f.left))}</strong> left over.</>} My money lasts to {C.planToAge()} in <strong>{v("retirement", oddsPct(m.mc.successRatePct))}</strong> of simulated markets{!out && !stopped(s) && <>, retiring at <strong>{v("retirement", num(p.retireAge))}</strong></>}. {!out && <>{(wait("retirement") || m.goal.years > 0) && <>I'm on course for <strong>{v("retirement", short(m.goal.projected))}</strong>{wait("retirement") ? "" : ` at ${m.goal.retireAge}`}, and enough</>}{!(wait("retirement") || m.goal.years > 0) && "Enough"} is about <strong>{v("retirement", short(m.goal.targetNestEgg))}</strong>. </>}Income tax is <strong>{out ? v("retirement", money(first.total || 0)) : v("taxes", money(m.tax.totalIncomeTax))}</strong> a year. {!out && <>My employer adds <strong>{matchUnknown(s) || planOut(s) ? "–" : v("taxes", `${money(m.tax.k401EmployerMatch)} of ${money(m.tax.k401MaxMatch)}`)}</strong> of match. </>}I hold <strong>{pct(m.port.usPct + m.port.intlPct)}</strong> in stocks, against a target of {m.port.target.stocks}%.</p>
      {notes.length > 0 && <p className="mt-2 text-muted">{notes.join(" ")}</p>}
      {items("Do first", list.now)}{items("Under way", list.under)}{items("Then", list.next)}{items("Paperwork", list.paper)}{items("Your own", list.mine)}{items("Done", list.done)}
      <p className="mt-4 text-muted">Estimates for education, not investment, tax or legal advice. Based on {m.tax.year} federal and state tax rules, {pct(m.goal.realReturnPct, 1)} yearly growth after inflation{feesIn(m).cost ? ", fund fees" : ""} and 600 simulated markets. Actual results will differ.</p>
    </div>
  );
}
