import { useState } from "react";
import { C, num, money, short, pct, oddsPct, plural, months } from "../core/engine.js";
import { go, askPebble, editAnswer } from "../core/ui.js";
import { nextMove } from "../core/plan.js";
import { localGuess, missing, partnerOut, planOut, noPay, retired, stopped, worthGap } from "../core/fields.js";
import { marksFor, changesSince } from "../core/changes.js";
import { unfinished } from "../core/ask.js";
import { Card, Fold, Guard, Row, Stat, Btn, Link, Select, Why, cx } from "../ui/kit.jsx";
import { cashFlow, taxBill } from "../core/extras.js";
import { StackBar, TrendLine, Meter } from "../ui/charts.jsx";
import { Finish, needed, pressing } from "./Unfinished.jsx";
import { DrawRows } from "./Retirement.jsx";
import { AheadCard } from "./Ahead.jsx";
import { CheckInCard } from "./CheckIn.jsx";

/* One line for a figure that's missing something. */
const asks = (list) => "Needs " + needed(list, 3);

export default function Overview({ s, m }) {
  const t = m.totals, needRet = missing(s, "retirement"), needTax = missing(s, "taxes"), needCash = missing(s, "cash"), free = noPay(s), out = free && (retired(s) || (needRet.length > 0 && num(s.profile.age) >= 62)), first = m.goal.taxInRetirement || {}, f = cashFlow(m), noWorth = missing(s, "networth").length > 0 && t.grossAssets <= 0, next = nextMove(s), trend = (s.history || []).length > 1;
  // What's blank is said once, at the top. Below it, a figure without its numbers is a dash and a card without them isn't there.
  return (
    <div className="space-y-4">
      <Guard of={s}><Finish s={s} main={!next.item} /></Guard>
      <Guard of={s}><NextMove s={s} next={next} /></Guard>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat big label="Net worth" why="networth" value={money(t.netWorth)} wait={noWorth && "Needs your accounts"} note={worthGap(s) || (t.totalDebt > 0 ? `${short(t.grossAssets)} owned, ${short(t.totalDebt)} owed` : `${short(t.grossAssets)} owned, no debt${s.answered ? " entered" : ""}`)} />
        <Stat big label={`Odds your money lasts to ${C.planToAge()}`} why="odds" value={oddsPct(m.mc.successRatePct)} tone={m.mc.successRatePct >= 80 ? "good" : m.mc.successRatePct < 55 ? "bad" : ""} wait={needRet.length && asks(needRet)} note={retired(s) ? `Spending ${money(s.profile.goalAnnualSpend)} a year` : stopped(s) ? "With your partner still working" : `Retiring at ${num(s.profile.retireAge)}`} />
        {out ? <>
          <Stat big label="From savings a year" why="draw" value={money(m.goal.netSpendFromPortfolio)} wait={needRet.length && asks(needRet)} note="After Social Security and any pension" />
          <Stat big label="Income tax a year" why="draw" value={money(first.total || 0)} wait={needRet.length && asks(needRet)} note="On withdrawals and Social Security" />
        </> : <><Stat big label="Left over each month" why="leftover" value={money(t.monthlySurplus)} tone={t.monthlySurplus < 0 ? "bad" : ""} wait={needCash.length && asks(needCash)} note={`From ${money(m.tax.estTakeHomeMonthly)} take-home`} />
        <Stat big label="Share of pay going to tax" why="tax" value={pct(m.tax.householdIncome > 0 ? (taxBill(m.tax) / m.tax.householdIncome) * 100 : 0, 1)} wait={needTax.length && asks(needTax)} note={`${m.tax.stateName || "Federal"}, ${m.tax.year}${planOut(s) ? ", before any plan at work" : partnerOut(s) ? ", before your partner's pay" : localGuess(s) ? ", before any local tax" : ""}`} /></>}
      </div>
      <Guard of={s}><CheckInCard s={s} /></Guard>
      <Guard of={s}><Changed s={s} /></Guard>
      <Guard of={s}><AheadCard s={s} /></Guard>

      {/* Two cards of one height side by side. With a line of past months to draw, or with only one of them, each takes the full width. */}
      <div className={cx("grid gap-4", !trend && !noWorth && !needCash.length && "lg:grid-cols-2")}>
        {!noWorth && <Card title="What you own" right={<Link onClick={() => go("accounts")}>See accounts</Link>}>
          <div className={cx("grid gap-x-8 gap-y-4", trend && "md:grid-cols-2")}>
            <StackBar parts={[{ name: "Workplace plans", value: t.k401, color: "var(--s1)" }, { name: "IRA and HSA", value: t.ira + t.hsa, color: "var(--s2)" }, { name: "Brokerage", value: t.brokerageVal, color: "var(--s3)" }, { name: "Cash", value: t.cash, color: "var(--s4)" }, { name: "Home and other", value: t.homeValue + t.vehicleValue + t.college529, color: "var(--s5)" }]} />
            {trend && <div><div className="mb-1 text-xs text-muted">Net worth over time</div><TrendLine points={s.history} /></div>}
          </div>
        </Card>}
        {!needCash.length && <Card title="Safety net" right={<Link onClick={() => go("goals")}>See cash and debts</Link>}>
          <div className="mb-1 flex items-baseline justify-between"><span className="text-lg font-semibold"><Why of="cushion">{months(m.liq.runwayMonths)} of essentials</Why></span><span className="text-xs text-muted">Goal: {m.liq.targetMonths} months</span></div>
          <Meter value={m.liq.runwayMonths} max={m.liq.targetMonths} tone={m.liq.runwayMonths < 1 ? "warn" : ""} label={`${m.liq.runwayMonths.toFixed(1)} of ${m.liq.targetMonths} months saved`} />
          <p className="mt-2 text-xs text-muted">{m.liq.cashGap > 0 ? `${money(m.liq.cashGap)} to go.` : "You've reached it."} {t.highAprDebt > 0 ? `You also owe ${money(t.highAprDebt)} above 7% APR.` : ""}</p>
        </Card>}
      </div>
      {/* The main figures say what's left over. The lines behind it open here, and going over is said on the outside. */}
      {out ? needRet.length === 0 && <Fold title="What you need from savings" sub={`${money(m.goal.netSpendFromPortfolio)} a year, after Social Security and any pension`}><DrawRows m={m} /><Link className="mt-3" onClick={() => go("retirement")}>See the years ahead</Link></Fold>
        : !needCash.length && !needTax.length && <Fold title="Where each month's pay goes" sub={<>{money(f.gross)} before tax, {money(f.home)} take-home, {money(f.spend)} spent.{f.free < -5 && <strong className="text-danger"> What you set aside is {money(-f.free)} more than you have.</strong>}</>}>
          <Row label="Pay before tax">{money(f.gross)}</Row>
          <Row label="Taxes" sub="Federal, state, Social Security and Medicare">-{money(f.taxes)}</Row>
          {f.health >= 0.5 && <Row label="Health insurance">-{money(f.health)}</Row>}
          <Row label={f.ira > 0 ? "Into your plan, HSA and IRA" : "Into your plan and HSA"}>{f.pre >= 0.5 ? "-" : ""}{money(f.pre)}</Row>
          <Row label="Take-home pay" strong><Why of="takehome">{money(f.home)}</Why></Row>
          <Row label="Spending">-{money(f.spend)}</Row>
          <Row label="Left over" strong tone={f.left < 0 ? "bad" : "good"}>{money(f.left)}</Row>
          {f.after.length > 0 && <p className="pt-2 text-xs text-muted">Set aside from that: {f.after.map(([k, v]) => `${money(v)} to ${k.toLowerCase().replace("ira", "IRA")}`).join(", ")}.{f.free < -5 ? <strong className="text-danger"> That's {money(-f.free)} more than you have.</strong> : ` That leaves ${money(f.free)}.`}</p>}
          <Link className="mt-3" onClick={() => askPebble("How can I save more each month?")}>Ask how to save more</Link>
        </Fold>}
    </div>
  );
}
/* The one thing to do now: what it's worth, why it's first and what it would change. Doing it, and saying it's done, is on Plan. */
function NextMove({ s, next }) {
  const { list, item, worth, why, effect, after } = next;
  if (!item) return unfinished(s).core.length ? null : list.under.length ? <section className="card !border-accent"><h1 className="text-lg font-semibold">Keep going on what you've started</h1><p className="mt-1 text-sm text-muted">Nothing new comes before {list.under.length > 1 ? `these ${list.under.length} steps` : "this"}. Each closes once your numbers show it.</p><div className="mt-2">{list.under.map((i) => <Row key={i.id} label={i.title}><Link onClick={() => go("plan", "step-" + i.id)}>Open</Link></Row>)}</div></section>
    : <section className="card"><h1 className="text-lg font-semibold">You're all caught up</h1><p className="text-sm text-muted">Come back when something changes: your pay, a move, a new debt. Updating your balances once a month keeps the plan honest.</p></section>;
  const quiet = pressing(s);   // finishing setup is the card above, and only one of the two stands out
  return (
    <section className={cx("card", !quiet && "!border-accent")} id="next" aria-labelledby="next-title">
      <div className={cx("grid gap-x-8 gap-y-4", effect.length > 0 && "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]")}>
        <div className="flex flex-col items-start">
          <h1 className="text-sm text-muted">Your next move</h1>
          <h2 id="next-title" className="text-xl font-semibold leading-7">{item.title}</h2>
          <p className="mt-1.5 text-sm">{worth ? <><span className="mr-1.5 text-[26px] font-semibold leading-8 tracking-tight text-accent"><Why of="move">{worth.figure}</Why></span> <span className="text-muted">{worth.unit}</span></> : <span className="text-[15px]">{item.impact}</span>}</p>
          {why && <p className="mt-2 max-w-3xl text-sm"><strong className="font-semibold">Why this comes first.</strong> <span className="text-muted">{why}</span></p>}
          <Btn kind={quiet ? "" : "primary"} className="mt-3" onClick={() => (item.rate ? editAnswer("debts") : go("plan", "step-" + item.id))}>{item.rate ? "Enter the rate" : item.match ? "Check the match" : "See how to do it"}</Btn>
        </div>
        {effect.length > 0 && <div><h3 className="text-xs font-medium text-muted">What it would change{item.size ? ", if you keep it up every year" : ""}</h3>{effect.map((r) => <Row key={r.label} label={r.label}><span className="font-normal text-muted">{r.from}</span> to <span className={cx("font-semibold", r.better === true && "text-accent", r.better === false && "text-danger")}>{r.to}</span></Row>)}</div>}
      </div>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">{after.length > 0 && <>After that: {after.map((i) => i.title.charAt(0).toLowerCase() + i.title.slice(1)).join(", then ")}. </>}<Link onClick={() => go("plan")}>See all {plural(list.open.length, "step")}</Link></p>
    </section>
  );
}

/* What moved since an earlier visit, and which change moved it. Nothing shows when nothing changed. */
const show = (key, v) => (key === "odds" ? (Math.min(v, 99.9)).toFixed(1) + "%" : money(v)), by = (key, v) => (v > 0 ? "+" : "-") + (key === "odds" ? Math.abs(v).toFixed(1) + " points" : money(Math.abs(v)));
const SHORT = { networth: "net worth", odds: "odds", takehome: "take-home pay" };
function Changed({ s }) {
  const marks = marksFor(s), [at, setAt] = useState(0), [all, setAll] = useState(false), [open, setOpen] = useState(false), mark = marks.find((k) => k.at === at) || marks[0];
  const list = mark ? changesSince(s, mark) : [];
  if (!list.length) return null;
  const date = (k) => new Date(k.at).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(new Date(k.at).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
  const tone = (x) => (x.by > 0 ? "text-accent" : x.key === "takehome" ? "text-muted" : "text-danger");
  if (!open) return (
    <section className="card flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 !py-3">
      <p className="text-sm"><span className="text-muted">Since {date(mark)}:</span> {list.map((x, i) => <span key={x.key}>{i > 0 && ", "}{SHORT[x.key]} <span className={cx("whitespace-nowrap font-medium", tone(x))}>{by(x.key, x.by)}</span></span>)}</p>
      <Link onClick={() => setOpen(true)}>See what changed</Link>
    </section>
  );
  return (
    <Card title={`What changed since ${date(mark)}`} right={<div className="flex items-center gap-3">{marks.length > 1 && <Select label="Compare with" value={String(mark.at)} options={marks.map((k) => [String(k.at), date(k)])} onChange={(v) => setAt(Number(v))} />}<Link onClick={() => setOpen(false)}>Hide</Link></div>}>
      <div className="grid gap-x-8 gap-y-3 md:grid-cols-3">
        {list.map((x) => {
          const rows = all || x.parts.length <= 3 ? x.parts : x.parts.slice(0, 3), rest = x.parts.slice(rows.length).reduce((a, r) => a + r.by, 0);
          return <div key={x.key}>
            <div className="text-xs text-muted">{x.label}</div>
            <div className="text-lg font-semibold">{show(x.key, x.to)} <span className={cx("text-sm font-medium", tone(x))}>{by(x.key, x.by)}</span></div>
            <div className="text-xs text-muted">Was {show(x.key, x.from)}</div>
            <div className="mt-1.5 text-[13px]">{rows.map((r) => <div key={r.title} className="flex items-baseline justify-between gap-3 border-t border-line py-1.5"><span className="min-w-0">{r.title}{r.detail && <span className="block text-xs text-muted">{r.detail}</span>}</span><span className="shrink-0 font-medium">{by(x.key, r.by)}</span></div>)}
              {rows.length < x.parts.length && <button type="button" onClick={() => setAll(true)} className="flex w-full items-baseline justify-between gap-3 border-t border-line py-1.5"><span className="link">{plural(x.parts.length - rows.length, "smaller change")}</span><span className="font-medium">{by(x.key, rest)}</span></button>}</div>
          </div>;
        })}
      </div>
      {list.some((x) => x.key !== "networth") && <p className="mt-2 text-xs text-muted">Each change is counted on top of the ones before it, using today's rules on both sides.</p>}
      {list.added.length > 0 && <p className="mt-2 text-xs text-muted">Not counted as a change, because you entered it for the first time: {list.added.slice(0, 4).join(", ")}{list.added.length > 4 ? ` and ${list.added.length - 4} more` : ""}.</p>}
    </Card>
  );
}
