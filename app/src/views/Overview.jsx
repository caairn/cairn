import { useState } from "react";
import { C, num, money, short, pct, plural, months } from "../core/engine.js";
import { go, askPebble, editAnswer, openModal, openPart } from "../core/ui.js";
import { nextMove } from "../core/plan.js";
import { localGuess, missing, partnerOut, planOut, noPay, retired, stopped, worthGap } from "../core/fields.js";
import { marksFor, changesSince } from "../core/changes.js";
import { unfinished } from "../core/ask.js";
import { Acts, Also, Boxes, Btn, Cell, Fig, Figs, Guard, Key, Link, N, P, Row, Rows, Seg, Select, Shown, Sub, Top, Yours, cx } from "../ui/kit.jsx";
import { cashFlow, markAge, taxBill } from "../core/extras.js";
import { withSteps } from "../core/heading.js";
import { Bar, Line, Paths } from "../ui/charts.jsx";
import { datesAhead } from "../core/ahead.js";
import { Finish, needed, pressing } from "./Unfinished.jsx";
import { DrawSays } from "./Retirement.jsx";
import { CheckInLine, checkInLink, checkInRow } from "./CheckIn.jsx";
import { NextCard, outOf } from "./Says.jsx";

/* Where a figure would be, while its numbers are missing: a box that says what to add. */
export const Waits = ({ what, list }) => <Shown at={list[0]} className="fig-wait" label={what} blank={"Add " + needed(list, 2)} says="open the form" />;

export default function Overview({ s, m, sub }) {
  const t = m.totals, p = s.profile, needRet = missing(s, "retirement"), needTax = missing(s, "taxes"), needCash = missing(s, "cash"), free = noPay(s), out = free && (retired(s) || (needRet.length > 0 && num(p.age) >= 62)), first = m.goal.taxInRetirement || {}, noWorth = missing(s, "networth").length > 0 && t.grossAssets <= 0, next = nextMove(s), f = cashFlow(m);
  if (sub === "month") return <Month s={s} m={m} out={out} />;
  if (sub === "changed") return <Changed s={s} />;
  const month = out ? needRet.length === 0 : !needCash.length && !needTax.length, core = unfinished(s).core.length > 0, checkIn = checkInLink(s);
  // What's blank is said once, on a card at the top. Below it, a figure without its numbers says what it's waiting for, and is never a 0.
  return <>
    <Top title="Overview">{needRet.length ? "" : <>{retired(s) ? `Spending ${money(p.goalAnnualSpend)} a year, your` : stopped(s) ? "With your partner still working, your" : `Stopping work at ${m.goal.retireAge}, your`} money lasts to {C.planToAge()} in <N why="odds">{outOf(m.mc.successRatePct)}</N> simulated markets.</>}</Top>
    <Guard of={s}><Finish s={s} main={!next.item} /></Guard>
    <div className="hero">
      <section>
        {noWorth ? <Waits what="What you're worth" list={["cash"]} /> : <Worth s={s} m={m} ready={!needRet.length} />}
      </section>
      <div className="beside-it">
        <Guard of={s}><NextMove s={s} next={next} quiet={core && pressing(s)} /></Guard>
        <Guard of={s}><Dates s={s} /></Guard>
      </div>
    <Figs id="figures">
      {out ? needRet.length ? <Waits what="What your savings cover" list={needRet} /> : <Fig label="From savings each year" note={first.total > 0 && `${money(first.total)} of it is income tax`}><N why="draw">{money(m.goal.netSpendFromPortfolio)}</N></Fig>
        : needCash.length ? <Waits what="What's left each month" list={needCash} /> : <Fig label={t.monthlySurplus < 0 ? "Spent past your pay each month" : "Left over each month"} note={`${money(m.tax.estTakeHomeMonthly)} home, ${money(f.spend)} spent`}><N why="leftover" tone={t.monthlySurplus < 0 ? "bad" : ""}>{money(Math.abs(t.monthlySurplus))}</N></Fig>}
      {!out && (needTax.length ? <Waits what="Your tax" list={needTax} /> : <Fig label="Share of pay going to tax" note={planOut(s) ? "Before any plan at work" : partnerOut(s) ? "Before your partner's pay" : localGuess(s) ? "Before any local tax" : `${money(taxBill(m.tax))} for ${m.tax.year}`}><N why="tax">{pct(m.tax.householdIncome > 0 ? (taxBill(m.tax) / m.tax.householdIncome) * 100 : 0, 1)}</N></Fig>)}
      {needRet.length > 0 && !out && <Waits what="How long your money lasts" list={needRet} />}
      {!needCash.length && <Fig label="Essentials covered by cash" note={m.liq.cashGap > 0 ? `${money(m.liq.cashGap)} to go to ${m.liq.targetMonths} months` : `Your goal is ${m.liq.targetMonths} months`}><N why="cushion">{months(m.liq.runwayMonths)}</N></Fig>}
    </Figs>
    </div>
    <Guard of={s}><CheckInLine s={s} /></Guard>
    <Also items={[calm(() => checkInRow(s)) || (checkIn && [checkIn[1], () => openModal(checkIn[0])]), movedRow(s), month && [out ? "What you need from savings" : "Where each month's pay goes", () => openPart("month")]]} />
  </>;
}

/* Where the investments are heading, and what Plan's steps would add by the time work stops. With no step that moves it, the middle market and the poor
   ones. For someone who has stopped, those two to the end of the plan. tools: the switch to History. */
function Ahead({ m, mark, what, tools }) {
  const mc = m.mc, g = m.goal, stop = mc.ages.indexOf(mark), { mc: steps, left, spare, only } = g.years > 0 ? withSteps(m.state) : {}, up = steps && steps.p50[stop] - mc.p50[stop] > 0.02 * mc.p50[stop] ? steps : null, end = g.years > 0 ? stop : mc.ages.length - 1, age = mc.ages[end], cut = (a) => a.slice(0, end + 1), now = mc.p50[end], poor = mc.p10[end], out = (a) => cut(mc.ages)[a.findIndex((v) => v < 1)], was = Math.round(mc.successRatePct);
  const [first, sure] = [out(mc.p10), out(mc.p50)];   // the ages the poorest tenth and the middle run out, if they do by then
  return <>
    <div className="key-top"><p className="key-l">{what} to {age}</p>{tools}</div>
    <Paths key="ahead" ages={cut(mc.ages)} now={cut(mc.p50)} then={up && cut(up.p50)} low={up ? null : cut(mc.p10)} goal={g.years > 0 ? g.targetNestEgg : 0} words={up ? [`${short(up.p50[end])} with your steps`, `${short(now)} as you are`] : [now < 1 ? "Middle market" : `${short(now)}, middle market`, poor < 1 ? "Poor market" : `${short(poor)}, poor market`]}
      label={`${what} from ${money(mc.p50[0])} now to ${money(now)} at ${age} in the middle of ${mc.runs} simulated markets, ${up ? `or ${money(up.p50[end])} with the steps on your plan` : `and ${money(poor)} in a poor one`}.${g.years > 0 && g.targetNestEgg > 0 ? ` Enough to retire on is about ${money(g.targetNestEgg)}.` : ""}`} />
    <p className="chart-says">{up ? <>{spare ? `${only ? (spare === "all" ? "Putting every spare dollar to work" : "The spare money you use") : `Your steps and ${spare === "all" ? "every spare dollar" : "the spare money you use"}`} until ${age}` : left === "budget" ? "The steps you can afford" : left ? "The steps that cost nothing" : "Your steps"} could add <strong>{short(up.p50[end] - now)}</strong>{spare ? "" : ` by ${age}`}{Math.round(up.successRatePct) > was && <>, lifting your odds to <strong>{outOf(up.successRatePct)}</strong></>}.</>
      : now < 1 ? <>The money runs out at about <strong>{sure}</strong> in the middle market, and by {first} in 1 in 10.</> : <>Half of simulated markets end above the line, and 1 in 10 {poor < 1 ? <>run out by <strong>{first}</strong></> : "below the shading"}.</>} Hypothetical.</p>
  </>;
}

/* What you're worth, and under it where your investments are heading, or what you've been worth so far. */
function Worth({ s, m, ready }) {
  const t = m.totals, past = s.history || [], trend = past.length > 1, g = m.goal, mc = m.mc, mark = markAge(m), ahead = ready && t.totalInvestments + (mc.p50[mc.ages.indexOf(mark)] || 0) > 0 && mark > num(s.profile.age);
  const [pick, setPick] = useState("ahead"), show = pick === "ahead" && ahead ? "ahead" : trend ? "past" : ahead ? "ahead" : "", day = (d, year) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) }), last = past[past.length - 1];
  const by = trend ? last.nw - past[0].nw : 0, tools = ahead && trend && <Seg label="What the line shows" value={show} options={[["past", "History"], ["ahead", "Projection"]]} onChange={setPick} />;
  return <>
    <Key label="Net worth" note={<>You own <N to={["accounts"]} does="see it on Accounts">{money(t.grossAssets)}</N>{!s.debts.length && s.answered ? <>. <Link onClick={() => editAnswer("debts")}>Add a debt</Link> if you have one.</> : t.totalDebt > 0 ? <> and owe <N to={["accounts", "debts"]} does="see it on Accounts">{money(t.totalDebt)}</N>.</> : " and owe nothing."}{worthGap(s) && <span className="text-muted"> {worthGap(s)}</span>}</>}><N why="networth">{money(t.netWorth)}</N></Key>
    {show && <div className="worth-line">
    {show === "ahead" && <Ahead m={m} mark={mark} what={g.spareCash >= 1 ? "Investments and spare cash" : "Investments"} tools={tools} />}
    {show === "past" && <><div className="key-top"><p className="key-l">Your net worth so far</p>{tools}</div><Line key="past" points={past.map((k) => ({ at: new Date(k.d + "T12:00:00").getTime(), v: k.nw, says: day(k.d, true) }))} ends={[day(past[0].d, true), day(last.d, true)]} label={`What you were worth, from ${money(past[0].nw)} to ${money(last.nw)}.`} />
      <p className="chart-says">{by === 0 ? "No change" : <><strong>{money(Math.abs(by))}</strong> {by > 0 ? "more" : "less"}</>} since {day(past[0].d, true)}.</p></>}</div>}
  </>;
}

/* The next two dates. Either opens the whole list. */
function Dates({ s }) {
  const list = datesAhead(s).slice(0, 2);
  return list.length > 0 && <section className="also dates"><h2 className="h3">Coming up</h2><Rows>{list.map((x) => <Row key={x.id} sub={x.when} onClick={() => openModal("ahead:" + x.id)}>{x.title}</Row>)}</Rows></section>;
}
const calm = (f) => { try { return f(); } catch { return null; } };   // a fault in one row leaves out that row alone

/* The one thing to do now. Why it's first, what it would change and how to do it are a press away, on Plan. quiet: finishing setup is above it, and only one of the two has the filled button. */
function NextMove({ s, next, quiet }) {
  const { list, item } = next;
  if (!item) return unfinished(s).core.length ? null : list.under.length ? <section id="next"><h2 id="next-title" className="h3">Keep going on what you've started</h2><Rows>{list.under.map((i) => <Row key={i.id} onClick={() => go("plan", "step-" + i.id)}>{i.title}</Row>)}</Rows></section>
    : <section id="next"><h2 id="next-title" className="h2">You're all caught up</h2><P>Come back when something changes, like your pay or a new debt.</P></section>;
  return <NextCard s={s} item={item} label="Your next step"><Btn kind={quiet ? "" : "primary"} onClick={() => (item.rate ? editAnswer("debts") : go("plan", "step-" + item.id))}>{item.rate ? "Enter the rate" : item.match ? "Check the match" : "Show me how"}</Btn>{list.open.length > 1 && <Btn onClick={() => go("plan")}>See all {plural(list.open.length, "step")}</Btn>}</NextCard>;
}

const PUT = { IRA: "an IRA", "Extra investing": "investing", "Extra toward debt": "debt" }, listed = (x) => (x.length > 1 ? x.slice(0, -1).join(", ") + " and " : "") + x[x.length - 1];
/* The month as one bar, from pay to what's left. */
function Month({ s, m, out }) {
  const f = cashFlow(m), t = m.totals;
  if (out) return <Sub back="Overview" tab="overview" title={<>Your savings cover <N why="draw">{money(m.goal.netSpendFromPortfolio)}</N> a year.</>}><DrawSays m={m} /><Also items={[["The years ahead", () => go("retirement")]]} /></Sub>;
  const parts = [["tax", f.taxes], [f.ira > 0 ? "into your plan, HSA and IRA" : "into your plan and HSA", f.pre], ["health insurance", f.health], ["spending", f.spend], ...f.after.map(([k, v]) => [k === "IRA" ? "into an IRA" : k.toLowerCase(), v]), ["left", f.free]].filter(([, v]) => v >= 0.5);
  return (
    <Sub back="Overview" tab="overview" title={f.left < 0 ? <>You spend <N why="leftover">{money(-f.left)}</N> a month more than you bring home.</> : <>You have <N why="leftover">{money(f.left)}</N> left each month.</>}>
      <Figs><Fig label="Pay before tax, a month"><strong>{money(f.gross)}</strong></Fig><Fig label="What you bring home" note={`After ${listed(["tax", f.health >= 0.5 && "health insurance", ...(f.pre >= 0.5 ? ["your plan", "HSA", f.ira > 0 && "IRA"] : [])].filter(Boolean))}`}><N why="takehome">{money(f.home)}</N></Fig>{f.after.length > 0 && <Fig label={f.free < -5 ? "Past what you have" : "Left after spending and saving"} note={`${money(f.spend)} spent, ${money(f.left - f.free)} into ${listed(f.after.map(([k]) => PUT[k]))}`}><strong className={f.free < -5 ? "text-danger" : ""}>{money(Math.abs(f.free))}</strong></Fig>}</Figs>
      <Bar label="Where each month's pay goes" parts={parts.map(([name, value], i) => ({ name: `${money(value)} ${name}`, value, color: `var(--s${(i % 5) + 1})` }))} />
      <Boxes className="mt-9"><Yours name="totalMonthly" /><Yours name="essentialMonthly" /><Yours name="healthPremiumMonthly" /></Boxes>
      <Acts>{t.monthlySurplus >= 0 && <Btn kind="primary" onClick={() => go("plan", "step-act_spare")}>Put the rest to work</Btn>}<Btn kind={t.monthlySurplus >= 0 ? "" : "primary"} onClick={() => askPebble("How can I save more each month?")}>Ask how to save more</Btn></Acts>
    </Sub>
  );
}

/* What moved since an earlier visit, and which change moved it. */
const show = (key, v) => (key === "odds" ? (Math.min(v, 99.9)).toFixed(1) + "%" : money(v)), size = (key, v) => (key === "odds" ? Math.abs(v).toFixed(1) + " points" : money(Math.abs(v)));
const NAMES = { networth: "What you're worth", odds: "The odds your money lasts", takehome: "Your take-home pay" };
const SHORT = { networth: "worth", odds: "odds", takehome: "take-home pay" };
const date = (k) => new Date(k.at).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(new Date(k.at).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
/* The same as one row on Overview. Nothing shows when nothing changed. */
function movedRow(s) {
  try {
    const mark = marksFor(s)[0], list = mark ? changesSince(s, mark) : [];
    return list.length > 0 && [`What changed since ${date(mark)}`, () => openPart("changed"), "", SHORT[list[0].key].replace(/^./, (c) => c.toUpperCase()) + (list[0].by > 0 ? " up " : " down ") + size(list[0].key, list[0].by)];
  } catch { return null; }
}
function Changed({ s }) {
  const marks = marksFor(s), [at, setAt] = useState(0), [all, setAll] = useState(false), mark = marks.find((k) => k.at === at) || marks[0], list = mark ? changesSince(s, mark) : [];
  if (!list.length) return <Sub back="Overview" tab="overview" title="Nothing has changed since you were last here." />;
  return (
    <Sub back="Overview" tab="overview" title={`What changed since ${date(mark)}`}>
      {marks.length > 1 && <Boxes className="mt-6"><Cell label="Compare with"><Select label="Compare with" value={String(mark.at)} options={marks.map((k) => [String(k.at), date(k)])} onChange={(v) => setAt(Number(v))} /></Cell></Boxes>}
      {list.map((x) => {
        const rows = all || x.parts.length <= 3 ? x.parts : x.parts.slice(0, 3), rest = x.parts.slice(rows.length).reduce((a, r) => a + r.by, 0), sign = (v) => (v > 0 ? "+" : "−") + size(x.key, v);
        return <section key={x.key}><h2 className="h2">{NAMES[x.key] || x.label} <strong className={cx(x.by > 0 ? "text-link" : x.key === "takehome" ? "" : "text-danger")}>{sign(x.by)}</strong></h2><p className="d">{show(x.key, x.from)} to {show(x.key, x.to)}</p>
          <ul className="sums">{rows.map((r) => <li key={r.title}><strong>{sign(r.by)}</strong> <span>{r.title}{r.detail && <small>{r.detail}</small>}</span></li>)}{rows.length < x.parts.length && <li><strong>{sign(rest)}</strong> <span>{plural(x.parts.length - rows.length, "smaller change")}</span></li>}</ul></section>;
      })}
      {!all && list.some((x) => x.parts.length > 3) && <Rows><Row onClick={() => setAll(true)}>Show every change</Row></Rows>}
      {list.added.length > 0 && <P size="d">New, so not counted as a change: {list.added.slice(0, 4).join(", ")}{list.added.length > 4 ? ` and ${list.added.length - 4} more` : ""}.</P>}
    </Sub>
  );
}
