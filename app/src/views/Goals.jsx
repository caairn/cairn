import { useMemo, useState } from "react";
import { C, model, patched, num, money, pct, plural, months } from "../core/engine.js";
import { edit, known } from "../core/store.js";
import { editAnswer, useUI } from "../core/ui.js";
import { askedFor, dropChanges, keepOne, tryChanges } from "../core/trying.js";
import { cashFlow } from "../core/extras.js";
import { missing, owedUnknown, rateUnknown } from "../core/fields.js";
import { Card, Row, Ask, Edit, Fields, Shown, Slider, Seg, Fold, Btn, NumberBox, TextBox, Select } from "../ui/kit.jsx";
import { Meter } from "../ui/charts.jsx";
import { GoalRows, Line, Box, uid } from "./Lists.jsx";

export default function Goals({ s, m, lit }) {
  const p = s.profile, l = m.liq, need = missing(s, "cash"), spare = cashFlow(m).free, kids = p.collegeKids.length > 0, family = num(p.kids) > 0 || p.filingStatus === "mfj" || p.filingStatus === "mfs", relies = m.protect.relies || family, ltd = known(s, "ltdWorkPct") || known(s, "ltdOwnMonthly");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card id="cushion" className={lit === "cushion" && "lit"} title="Emergency cash" sub="Money you can reach the same day">
          {!need.length && <div className="mb-3"><div className="mb-1 flex items-baseline justify-between"><span className="text-lg font-semibold">{months(l.runwayMonths)}</span><span className="text-xs text-muted">Goal: {l.targetMonths} months, {money(l.targetCash)}</span></div><Meter value={l.runwayMonths} max={l.targetMonths} tone={l.runwayMonths < 1 ? "warn" : ""} label="Months saved" /></div>}
          <Shown name="cash" />{!need.length && l.forGoals > 0 && <Row label="Set aside for goals" sub="Due within 5 years, so it isn't counted above">-{money(l.forGoals)}</Row>}<Shown name="essentialMonthly" /><Shown name="totalMonthly" />
          {!need.length && l.idleCash > 3000 && <p className="pt-2 text-sm text-muted">About {money(l.idleCash)} could sit in a high-yield account or T-bills and earn roughly {money(l.extraTbillYield)} more a year.</p>}
        </Card>
        <Card title="Goals" sub={m.goals.monthlyTotal > 0 && !need.length ? `They need ${money(m.goals.monthlyTotal)} a month. You have ${money(Math.max(0, spare))} spare after spending and saving.` : "Anything you're saving for besides retirement"}><GoalRows s={s} goals={m.goals} /></Card>
        <Fold title="College" sub={kids ? `${money(m.goals.college.monthlyTotal)} a month` : "For a child or for yourself"} open={kids}><College s={s} c={m.goals.college} /></Fold>
      </div>
      <div className="space-y-4">
        <DebtLab s={s} m={m} lit={lit === "debts"} />
        {m.mortgage && <Mortgage s={s} m={m} />}
        <Fold id="cover" title="If something happened to you" sub={relies ? (m.protect.lifeGap >= 25000 ? `About ${money(Math.ceil(m.protect.lifeGap / 1e4) * 1e4)} short on life cover` : "Life and disability cover") : "Matters most when someone relies on your income"} open={relies || lit === "cover"}>
          {!family && <Ask label="Does anyone rely on your income?" sub="A parent or a sibling, for example"><Seg label="Does anyone rely on your income?" value={p.othersRely ? "yes" : "no"} options={[["no", "No"], ["yes", "Yes"]]} onChange={(v) => edit((d) => { d.profile.activeAccounts.protect = d.profile.othersRely = v === "yes"; }, "Someone relies on you")} /></Ask>}
          <Fields names={["lifeCoverWork", "lifeCoverOwn", "lifeYears", "ltdWorkPct", "ltdOwnMonthly"]} />
          {num(p.income) > 0 && <div className="pt-2">{relies && <Row label="Life cover to replace your income" sub={known(s, "lifeCoverWork") || known(s, "lifeCoverOwn") ? `You have ${money(m.protect.have)}` : "None entered yet. Check what you have through work"}>{money(m.protect.need)}</Row>}<Row label="Pay replaced if you couldn't work" sub={ltd ? "60% or more is the usual aim" : "Add your disability cover above. Many employers include some"}>{ltd ? pct(m.protect.coverShare * 100) : "–"}</Row></div>}
        </Fold>
      </div>
    </div>
  );
}

/* A slider that tries one number. The results beside it move, and nothing is saved until "Keep this". */
function Try({ s, name, label, max, step }) {
  const path = "profile." + name, saved = num(s.profile[name]), v = askedFor(s)[path], on = v !== undefined;
  return <>
    <Slider label={label} value={on ? v : saved} min={0} max={Math.max(max, saved)} step={step} show={money(on ? v : saved)} onChange={(x) => tryChanges({ [path]: x })} />
    <div className="mt-1.5 flex min-h-[34px] flex-wrap items-center gap-2 text-xs text-muted">{on ? <><span className="mr-auto">Trying it, not saved. You have {money(saved)}.</span><Btn small kind="primary" onClick={() => keepOne(path)}>Keep this</Btn><Btn small onClick={() => dropChanges([path])}>Clear</Btn></> : "Slide to try an amount. Nothing is saved until you keep it."}</div>
  </>;
}
/* Everything worked out with that one number tried. Other changes being tried stay out of it. */
const useTried = (s, m, name) => { useUI(); const path = "profile." + name, v = askedFor(s)[path]; return useMemo(() => (v === undefined ? m : model(patched(s, { [path]: v }))), [s, v]); };

function DebtLab({ s, m: saved, lit }) {
  const m = useTried(s, saved, "debtExtraMonthly"), [plan, setPlan] = useState("avalanche"), d = m.debt, r = d[plan], none = !s.debts.length, stuck = !(r.months > 0) || !Number.isFinite(r.months);
  const base = m.debtBase, blank = s.debts.filter((x) => rateUnknown(x) && x.id !== s.profile.mortgageDebtId);   // without a rate, neither the time nor the interest can be known
  return (
    <Card id="debts" className={lit && "lit"} title="Pay off debt" right={!none && <Seg label="Order" value={plan} options={[["avalanche", "Highest rate first"], ["snowball", "Smallest first"]]} onChange={setPlan} />}>
      {!none && m.totals.totalDebt - m.totals.mortgageBalance > 0 && <div className="mb-3">
        <Try s={s} name="debtExtraMonthly" label="Extra each month" max={1000} step={10} />
        {blank.length ? <p className="mt-2 rounded-xl bg-surface p-3 text-sm text-muted">Add the interest rate on {blank.map((x) => x.name || "your debt").join(" and ")} to see when you'd be debt-free and what it costs. <Edit className="!text-sm" at="debts">Add it</Edit></p> : stuck ? <p className="mt-2 rounded-xl bg-surface p-3 text-sm text-danger">The payments don't cover the interest. Raise the minimums or add an extra amount.</p> : <div className="mt-2 grid grid-cols-2 gap-2.5"><div className="tile"><div className="text-xs text-muted">Debt-free in</div><div className="text-lg font-semibold">{months(r.months)}</div>{base && base.months > r.months && <div className="text-xs text-accent">{plural(base.months - r.months, "month")} sooner</div>}</div><div className="tile"><div className="text-xs text-muted">Interest you'll pay</div><div className="text-lg font-semibold">{money(r.totalInterest)}</div>{base && base.totalInterest - r.totalInterest > 1 && <div className="text-xs text-accent">{money(base.totalInterest - r.totalInterest)} less</div>}</div></div>}
        {!blank.length && !stuck && m.totals.mortgageBalance > 0 && <p className="mt-2 text-xs text-muted">Your mortgage isn't counted in these.</p>}
        {!blank.length && !stuck && r.order.length > 1 && <p className="mt-2 text-xs text-muted">Pay in this order: {r.order.join(", then ")}.{d.interestSaved > 1 ? ` Highest rate first saves ${money(d.interestSaved)} over smallest first.` : ""}</p>}
      </div>}
      <DebtList s={s} />
    </Card>
  );
}
/* What you owe, to read. Setup's form is where it's typed. */
export const DebtList = ({ s }) => <><div>{s.debts.map((x) => <Row key={x.id} label={<span className="font-medium text-ink">{x.name || "Debt"}</span>} sub={s.answered && owedUnknown(x) ? "No balance entered" : `${rateUnknown(x) ? "Rate not entered" : pct(x.apr, 1) + " APR"}, ${money(x.minPayment)} a month at least`}>{s.answered && owedUnknown(x) ? "–" : money(x.balance)}</Row>)}</div>{!s.debts.length && <p className="text-sm text-muted">No debts entered.</p>}<Btn small className="mt-3" onClick={() => editAnswer("debts")}>{s.debts.length ? "Edit or add debts" : "Add a debt"}</Btn></>;

function Mortgage({ s, m }) {
  const tried = useTried(s, m, "mortgageExtraMonthly"), g = tried.mortgage;   // with nothing extra there is nothing to compare
  return (
    <Card id="mortgage" title="Pay extra on the mortgage, or invest it?">
      <Try s={s} name="mortgageExtraMonthly" label="Extra each month" max={2000} step={25} />
      {g.ok && g.fast ? num(tried.p.mortgageExtraMonthly) > 0 && <div className="mt-2"><Row label="Paid off sooner by">{months(g.monthsSooner)}</Row><Row label="Interest saved">{money(g.interestSaved)}</Row><Row label="Prepay, then invest the payment" sub="Worth when the loan would have ended">{money(g.prepayEnd)}</Row><Row label="Invest it instead" sub={`At ${pct(g.investPct, 1)} a year before inflation, less tax on the gain${g.taxSaved >= 1 ? ", plus the tax your mortgage interest saves" : ""}`}>{money(g.investEnd)}</Row>
        <p className="pt-2 text-sm">{g.winner === "invest" ? `Investing likely leaves you ${money(g.difference)} ahead, with market risk.` : g.winner === "prepay" ? `Prepaying likely leaves you ${money(g.difference)} ahead, with no risk.` : g.winner === "even" ? "It's about even, so the sure thing has an edge." : ""}</p></div> : <p className="mt-2 text-sm text-muted">This needs the loan's balance, its rate and a payment that covers the interest. <Edit className="!text-sm" at="debts">Edit the loan</Edit></p>}
    </Card>
  );
}

const SCHOOLS = Object.entries(C.COLLEGE.names);
function College({ s, c }) {
  const list = s.profile.collegeKids, change = (i, k, v) => edit((d) => { d.profile.collegeKids[i][k] = v; }, "College", "college" + i + k);
  return (
    <div className="lines">
      {list.map((k, i) => <div key={k.id} className="border-b border-line pb-3 pt-1">
        <Line plain two="4.6rem minmax(0,1fr) 5rem 6rem" what={k.name || "student"} onRemove={() => edit((d) => { d.profile.collegeKids.splice(i, 1); }, "Remove " + (k.name || "student"))}>
          <Box label="Name"><TextBox aria-label="Name" value={k.name} onChange={(v) => change(i, "name", v)} /></Box>
          <Box label="Starts in"><NumberBox label="Start year" kind="int" plain max={2060} className="w-full" value={k.startYear} onChange={(v) => change(i, "startYear", v)} /></Box>
          <Box label="School"><Select label="School" className="w-full" value={k.school} options={SCHOOLS} onChange={(v) => change(i, "school", v)} /></Box>
          <Box label="You'll pay"><NumberBox label="Share you'll pay" kind="pct" max={100} className="w-full" value={k.sharePct} onChange={(v) => change(i, "sharePct", v)} /></Box>
          <Box label="In a 529"><NumberBox label="Saved in a 529" className="w-full" value={k.saved} blank={!num(k.saved)} onChange={(v) => change(i, "saved", v)} /></Box>
        </Line>
        {c.kids[i] && <p className="mt-1.5 text-xs text-muted">Four years cost about {money(c.kids[i].total)} in tuition and fees, today's dollars. {c.kids[i].monthly ? `${money(c.kids[i].monthly)} a month covers it.` : c.kids[i].need > 0 ? `${money(c.kids[i].need)} is due now.` : "You're covered."}</p>}</div>)}
      <Btn small className="mt-3" onClick={() => edit((d) => { d.profile.collegeKids.push({ id: uid("k"), name: "", startYear: new Date().getFullYear() + 10, school: "public_in", sharePct: 100, saved: 0 }); d.profile.activeAccounts.kids529 = true; }, "Add a student")}>+ Student</Btn>
      <p className="pt-2 text-xs text-muted">Average published tuition, {C.COLLEGE.source.replace("College Board, ", "College Board ")}. Room and board are extra.</p>
    </div>
  );
}
