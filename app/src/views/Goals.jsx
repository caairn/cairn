import { useMemo, useState } from "react";
import { C, model, patched, num, money, pct, plural, months } from "../core/engine.js";
import { edit, known } from "../core/store.js";
import { editAnswer, isLit, openPart, useUI } from "../core/ui.js";
import { askedFor, dropChanges, keepOne, tryChanges } from "../core/trying.js";
import { named } from "../core/ahead.js";
import { cashFlow } from "../core/extras.js";
import { loan, missing, owedUnknown, rateUnknown } from "../core/fields.js";
import { Add, Also, Boxes, Btn, Cell, Fields, Fig, Figs, Key, Link, N, NumberBox, Opens, P, Remove, Seg, Select, Shown, Slider, Sub, T, TextBox, Top, Yours, cx } from "../ui/kit.jsx";
import { debtIcon } from "../ui/icons.jsx";
import { GoalRows, uid } from "./Lists.jsx";
import { Waits } from "./Overview.jsx";

export default function Goals({ s, m, lit, sub }) {
  const p = s.profile, l = m.liq, need = missing(s, "cash"), spare = cashFlow(m).free, family = num(p.kids) > 0 || p.filingStatus === "mfj" || p.filingStatus === "mfs", relies = m.protect.relies || family, there = m.goals.monthlyTotal;
  if (sub === "college") return <College s={s} c={m.goals.college} />;
  if (sub === "cover") return <Cover s={s} m={m} family={family} relies={relies} />;
  if (sub === "mortgage" && m.mortgage) return <Mortgage s={s} m={m} />;
  const short = l.cashGap >= 1, gap = Math.round(there) - Math.round(Math.max(0, spare));
  return <>
    <section id="cushion" className={cx("flow", lit === "cushion" && "lit")}>
      <Top title="Goals and debts" />
      <Opens>
      {need.length ? <Boxes><Waits what="Months of essentials in cash" list={need} /></Boxes> : <Key label="Essentials your cash covers" note={short ? `${money(l.cashGap)} to go to your goal of ${l.targetMonths} months.` : `Your goal is ${l.targetMonths} months, or ${money(l.targetCash)}.`}><N why="cushion">{months(l.runwayMonths)}</N></Key>}
      <div><Boxes><Yours name="cash" /><Yours name="essentialMonthly" /><Yours name="totalMonthly" /></Boxes>
      {!need.length && (l.forGoals > 0 || l.idleCash > 3000) && <Figs>
        {l.forGoals > 0 && <Fig label="Set aside for goals due within 5 years" note="Not counted as cushion"><strong>{money(l.forGoals)}</strong></Fig>}
        {l.idleCash > 3000 && <Fig label="Could sit in high-yield savings or T-bills" note={`About ${money(l.extraTbillYield)} more interest a year`}><strong>{money(l.idleCash)}</strong></Fig>}
      </Figs>}</div></Opens>
    </section>
    <div className="two"><section className="flow"><h2 className="h2">What you're saving for</h2>
      {there > 0 && !need.length && <p className="d">It takes {money(there)} a month, and you have {money(Math.max(0, spare))} spare{gap >= 1 ? <>. That's <strong className="text-danger">{money(gap)} short</strong></> : ""}.</p>}
      <GoalRows s={s} goals={m.goals} /></section>
    <DebtLab s={s} m={m} lit={lit === "debts"} /></div>
    <Also items={[["College", () => openPart("college"), p.collegeKids.length > 0 && `${money(m.goals.college.monthlyTotal)} a month`], m.mortgage && ["Pay extra on the mortgage, or invest it", () => openPart("mortgage")], ["If something happened to you", () => openPart("cover")]]} />
  </>;
}

/* What a family would be left with. */
function Cover({ s, m, family, relies }) {
  const p = s.profile, x = m.protect, ltd = known(s, "ltdWorkPct") || known(s, "ltdOwnMonthly"), said = known(s, "lifeCoverWork") || known(s, "lifeCoverOwn");
  return (
    <Sub id="cover" back="Goals and debts" tab="goals" title={!relies ? "If something happened to you" : x.lifeGap >= 25000 ? <>Your family would be about <N>{money(Math.ceil(x.lifeGap / 1e4) * 1e4)}</N> short without you.</> : num(p.income) > 0 ? "Your life insurance would carry your family." : "If something happened to you"}>
      {(num(p.income) > 0 && (relies || ltd)) && <Figs>{relies && <><Fig label="Cover that replaces your income"><strong>{money(x.need)}</strong></Fig><Fig label="Cover today" note={said ? "" : "None entered yet. Check what you have through work"}><strong>{said ? money(x.have) : "–"}</strong></Fig></>}
        {ltd && <Fig label="Share of your pay if you couldn't work" note="60% or more is the usual aim"><strong>{pct(x.coverShare * 100)}</strong></Fig>}</Figs>}
      <Boxes className="mt-7" foot>{!family && <Cell label="Someone relies on your income" note="Like a parent or a sibling" className="cell-seg"><Seg label="Does anyone rely on your income?" value={p.othersRely ? "yes" : "no"} options={[["no", "No"], ["yes", "Yes"]]} onChange={(v) => edit((d) => { d.profile.activeAccounts.protect = d.profile.othersRely = v === "yes"; }, "Someone relies on you")} /></Cell>}
        <Fields names={["lifeCoverWork", "lifeCoverOwn", "lifeYears", "ltdWorkPct", "ltdOwnMonthly"]} /></Boxes>
    </Sub>
  );
}

/* A slider that tries one number. The results beside it move, and nothing is saved until "Keep this". */
function Try({ s, name, label, max, step, idle, children }) {
  const path = "profile." + name, saved = num(s.profile[name]), v = askedFor(s)[path], on = v !== undefined;
  return <>
    <Boxes className="sliders mt-6"><Slider label={label} on={on} value={on ? v : saved} min={0} max={Math.max(max, saved)} step={step} show={money(on ? v : saved)} onChange={(x) => tryChanges({ [path]: x })} />{children}</Boxes>
    <div className="acts !mt-2 min-h-[36px]">{on ? <><Btn small kind="primary" onClick={() => keepOne(path)}>Keep this</Btn><Btn small onClick={() => dropChanges([path])}>Clear</Btn><span className="d">Not saved yet. You have {money(saved)}.</span></> : <span className="d">{idle}</span>}</div>
  </>;
}
/* Everything worked out with that one number tried. Other changes being tried stay out of it. */
const useTried = (s, m, name) => { useUI(); const path = "profile." + name, v = askedFor(s)[path]; return useMemo(() => (v === undefined ? m : model(patched(s, { [path]: v }))), [s, v]); };

function DebtLab({ s, m: saved, lit }) {
  const m = useTried(s, saved, "debtExtraMonthly"), [plan, setPlan] = useState("avalanche"), d = m.debt, r = d[plan], none = !s.debts.length, stuck = !(r.months > 0) || !Number.isFinite(r.months);
  const ordered = !none && !stuck && r.order.length > 1 && !s.debts.some((x) => rateUnknown(x) && x.id !== s.profile.mortgageDebtId), base = m.debtBase, extra = num(m.p.debtExtraMonthly), blank = s.debts.filter((x) => rateUnknown(x) && x.id !== s.profile.mortgageDebtId);   // without a rate, neither the time nor the interest can be known
  return (
    <section id="debts" className={cx("flow", lit && "lit")}>
      <h2 className="h2">{none ? "What you owe" : <>You owe <N at="debts" tone="bad">{money(m.totals.totalDebt)}</N></>}</h2>
      <Boxes className="mt-4"><DebtBoxes s={s} gone={goneBy(m, r)} /></Boxes>
      {!none && m.totals.totalDebt - m.totals.mortgageBalance > 0 && <>
        {blank.length ? <P size="c">Add the rate on {blank.map((x) => (x.name ? "your " + loan(x) : "your debt")).join(" and ")} to see when you'd be debt-free.</P> : stuck ? <P size="c" className="text-danger">The payments don't cover the interest. Raise the minimums or add an extra amount.</P>
          : <Figs><Fig label="Until you're debt-free" note={[base && base.months > r.months && `${plural(base.months - r.months, "month")} sooner`, m.totals.mortgageBalance > 0 && "Your mortgage isn't counted"].filter(Boolean).join(". ")}><strong>{months(r.months)}</strong></Fig><Fig label="Interest along the way" note={base && base.totalInterest - r.totalInterest > 1 && `${money(base.totalInterest - r.totalInterest)} less`}><strong>{money(r.totalInterest)}</strong></Fig></Figs>}
        <Try s={s} name="debtExtraMonthly" label="Extra each month" max={1000} step={10} idle={ordered && <>{r.order.map((x, i) => (i ? loan({ name: x }) : loan({ name: x }).replace(/^./, (c) => c.toUpperCase()))).join(", then ")}.{d.interestSaved > 1 ? ` Highest rate first saves ${money(d.interestSaved)}.` : ""}</>}>{ordered && <Cell className="cell-seg" label="Pay off first"><Seg label="Order" value={plan} options={[["avalanche", "Highest rate"], ["snowball", "Smallest balance"]]} onChange={setPlan} /></Cell>}</Try>
      </>}
    </section>
  );
}
/* The month each debt is paid off, in the order and with the extra that's picked. One without its rate or its payment would move the rest, so then only the mortgage has one. */
const goneBy = (m, r) => ({ id }) => { const home = m.mortgage && m.mortgage.ok && id === m.p.mortgageDebtId, all = m.state.debts.filter((d) => num(d.balance) > 0 && d.id !== m.p.mortgageDebtId), at = home ? !rateUnknown(m.state.debts.find((d) => d.id === id)) && (m.mortgage.fast || m.mortgage.base).months : all.some((d) => rateUnknown(d) || !num(d.minPayment)) || !(r.months < 600) ? 0 : (r.gone.find((x) => x.id === id) || {}).months; return at > 0 && Number.isFinite(at) ? `gone ${named(at)}` : ""; };
/* What you owe, a box for each debt. Setup's form is where it's typed. gone: says when one is paid off. icons: on Accounts, where they sit under everything someone has. */
export const DebtBoxes = ({ s, lit, icons, gone }) => <>{s.debts.map((x) => { const sub = [rateUnknown(x) ? "Add the rate" : num(x.apr) > 0 ? `${Number(num(x.apr).toFixed(2))}%` : x.noInterest ? "0%" : "", num(x.minPayment) > 0 && `${money(x.minPayment)} a month`, gone && gone(x)].filter(Boolean).join(", "); return <Shown key={x.id} id={"debt-" + x.id} className={cx(isLit(lit, "debt-" + x.id) && "lit")} at="debts" icon={icons && debtIcon(x, s.profile)} says={"edit " + loan(x)} label={loan(x).replace(/^./, (c) => c.toUpperCase())} blank={s.answered && owedUnknown(x) && "Add the balance"} sub={sub}>{money(x.balance)}</Shown>; })}<Add onClick={() => editAnswer("debts")}>Add a debt</Add></>;

function Mortgage({ s, m }) {
  const tried = useTried(s, m, "mortgageExtraMonthly"), g = tried.mortgage, extra = num(tried.p.mortgageExtraMonthly), ok = g.ok && g.fast;   // with nothing extra there is nothing to compare
  return (
    <Sub id="mortgage" back="Goals and debts" tab="goals" title={!(ok && extra > 0) ? "Pay extra on the mortgage, or invest it?" : g.winner === "invest" ? <>Investing it likely leaves you <N>{money(g.difference)}</N> ahead, with market risk.</> : g.winner === "prepay" ? <>Prepaying likely leaves you <N>{money(g.difference)}</N> ahead, with no risk.</> : "It's about even, so the sure thing has an edge."}>
      <Try s={s} name="mortgageExtraMonthly" label="Extra each month" max={2000} step={25} />
      {!ok ? <P size="c">This needs the loan's balance, its rate and a payment that covers the interest. <Link onClick={() => editAnswer("debts")}>Edit the loan</Link></P> : extra > 0 && <>
        <Figs><Fig label="Paid off sooner by"><strong>{months(g.monthsSooner)}</strong></Fig><Fig label="Interest saved"><strong>{money(g.interestSaved)}</strong></Fig></Figs>
        <h2 className="h3">When the loan would have ended, you'd have</h2>
        <Figs><Fig label="If you prepay, then invest the payment"><strong>{money(g.prepayEnd)}</strong></Fig><Fig label="If you invest the extra instead"><strong>{money(g.investEnd)}</strong></Fig></Figs>
        <P size="d">At {pct(g.investPct, 1)} a year before inflation, less tax on the gain{g.taxSaved >= 1 ? ", plus the tax your mortgage interest saves" : ""}.</P></>}
    </Sub>
  );
}

const SCHOOLS = Object.entries(C.COLLEGE.names);
function College({ s, c }) {
  const list = s.profile.collegeKids, change = (i, k, v) => edit((d) => { d.profile.collegeKids[i][k] = v; }, "College", "college" + i + k);
  return (
    <Sub id="college" back="Goals and debts" tab="goals" title={list.length ? <>Saving <N>{money(c.monthlyTotal)}</N> a month covers college.</> : "Saving for college, for a child or yourself?"}>
      <div className="lines">{list.map((k, i) => <div key={k.id} role="group" aria-label={k.name || "Student"}>
        <div className="line">
          <Cell className="cell-name" label="Student"><TextBox aria-label="Name" value={k.name} placeholder="Name" onChange={(v) => change(i, "name", v)} /></Cell>
          <Cell className="cell-wide" label="School"><Select label="School" value={k.school} options={SCHOOLS} onChange={(v) => change(i, "school", v)} /></Cell>
          <Cell label="Starts in"><NumberBox label="Start year" kind="int" plain max={2060} value={k.startYear} onChange={(v) => change(i, "startYear", v)} /></Cell>
          <Cell label="Share you'll pay"><NumberBox label="Share you'll pay" kind="pct" max={100} value={k.sharePct} onChange={(v) => change(i, "sharePct", v)} /></Cell>
          <Cell label="Saved in a 529"><NumberBox label="Saved in a 529" value={k.saved} blank={!num(k.saved)} onChange={(v) => change(i, "saved", v)} /></Cell>
          <Remove what={k.name || "student"} act={() => edit((d) => { d.profile.collegeKids.splice(i, 1); }, "Remove " + (k.name || "student"))} />
        </div>
        {c.kids[i] && <p className="line-note"><T>{`${c.kids[i].monthly ? `${money(c.kids[i].monthly)} a month covers it.` : c.kids[i].need > 0 ? `${money(c.kids[i].need)} is due now.` : "You're covered."} Four years cost about ${money(c.kids[i].total)}, in today's dollars.`}</T></p>}
      </div>)}
      <Add onClick={() => edit((d) => { d.profile.collegeKids.push({ id: uid("k"), name: "", startYear: new Date().getFullYear() + 10, school: "public_in", sharePct: 100, saved: 0 }); d.profile.activeAccounts.kids529 = true; }, "Add a student")}>Add a student</Add></div>
      <P size="d">Average published tuition, {C.COLLEGE.source.replace("College Board, ", "College Board ")}. Room and board are extra.</P>
    </Sub>
  );
}
