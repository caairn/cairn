import { useMemo, useState } from "react";
import { C, model, within, num, money, short, pct, oddsPct, plural } from "../core/engine.js";
import { results } from "../core/plan.js";
import { dropChanges, keepTrying, stopTrying, tryChanges, tryingPatch, triedState } from "../core/trying.js";
import { askPebble } from "../core/ui.js";
import { missing, noPay, retired, stopped } from "../core/fields.js";
import { feesIn, flatPension, markAge, oddsWith } from "../core/extras.js";
import { Card, Row, Stat, Slider, Seg, Shown, Fold, Fields, Btn, Link, Why, cx } from "../ui/kit.jsx";
import { firstYearExtras, helped, loansLater, spareIncome } from "../core/explain.js";
import { FanChart, useGlide } from "../ui/charts.jsx";
import { Missing } from "./Unfinished.jsx";

/* A percent that counts to its new value. */
const Odds = ({ v }) => oddsPct(Math.round(useGlide([v])[0]));

/* s: the saved numbers. The page draws x, the same numbers with anything being tried laid over them, and the saved plan stays
   on the chart beside it. Nothing tried here saves until "Keep this". */
export default function Retirement({ s, m: kept, lit }) {
  const x = triedState(s), trying = !!tryingPatch(s), m = model(x), p = x.profile, need = missing(s, "retirement"), [crash, setCrash] = useState("none"), joint = p.filingStatus === "mfj", out = retired(x), quit = stopped(x), old = num(p.age) >= 70;   // at 70 there's nothing left to gain by waiting for Social Security
  const g = m.goal, hit = useMemo(() => {
    if (crash === "none" || need.length) return null;
    return within(x, () => { const port = m.port, y = C.stressTest({ us: port.us, intl: port.intl, bond: port.bond, cash: port.cashEq, crypto: port.crypto }).find((z) => z.id === crash); return { ...y, mc: C.computeMonteCarlo(p, { ...m.totals, totalInvestments: Math.max(0, m.totals.totalInvestments + y.dollars) }, 600, {}) }; });
  }, [x, crash]);
  // At 90% or better there's nothing to fix, so show what the slack could buy instead. Both this and the list of what helps
  // go by the saved plan, so they hold still while something is being tried.
  const room = useMemo(() => {
    if (need.length || kept.mc.successRatePct < 90) return null;
    let age = num(s.profile.retireAge);
    while (age - 1 > num(p.age) && age > 40 && oddsWith(s, { "profile.retireAge": age - 1 }) >= 85) age--;
    return { age, spend: kept.safe.spend };
  }, [s]);
  const levers = useMemo(() => {
    const q = s.profile;
    const pair = kept.goal.partnerWork;
    return need.length || room ? [] : [!quit && ["Work two more years", { "profile.retireAge": num(q.retireAge) + 2 }], pair.retireAge && pair.payNet > 0 && ["Your partner works two more years", { "profile.partnerRetireAge": pair.retireAge + 2 }], ["Spend 10% less in retirement", { "profile.goalAnnualSpend": Math.round(num(q.goalAnnualSpend) * 0.9) }], !noPay(s) && ["Invest $250 more a month", { "profile.planMonthlyContrib": num(q.planMonthlyContrib) + 250 }], num(q.ssClaimAge) < 70 && !old && !(out && num(q.age) >= num(q.ssClaimAge)) && ["Claim Social Security at 70", { "profile.ssClaimAge": 70 }], kept.tax.matchGap > 0 && ["Get your full match", { "profile.k401DeferralPct": kept.tax.k401FullMatchPct }]].filter(Boolean).map(([label, patch]) => ({ label, patch, odds: oddsWith(s, patch) })).filter((l) => l.odds > kept.mc.successRatePct + 0.05).sort((a, b) => b.odds - a.odds);
  }, [s]);
  if (need.length) return (
    <div className="mx-auto max-w-2xl"><Card title="A few things first" sub="Rough numbers are fine."><Missing list={need} /></Card></div>
  );
  const loans = loansLater(m), first = g.partnerFirst, sold = (g.taxInRetirement || {}).market, over = sold && sold.income > sold.limit && sold.full - sold.atLimit >= 100 ? sold : null;
  const asks = !!g.mortgage && g.mortgage.counted === "unknown" && !(s.answered && s.answered["profile.spendHasMortgage"]);
  const mc = hit ? hit.mc : m.mc, mark = markAge(m), at = mc.ages.indexOf(mark), odds = mc.successRatePct, was = kept.mc.successRatePct, rmd = m.rmd.schedule[0], why = (name) => (hit || trying ? "" : name);
  const cutBy = 100 - C.SS_SHORT.payable, careAt = Math.max(num(p.age), Math.min(C.CARE.from, mc.endAge - C.CARE.years)), risks = [
    m.ss.info.total > 0 && num(p.ssCutPct) < cutBy && { label: `Social Security pays ${cutBy}% less from ${C.SS_SHORT.from}`, sub: "What the government's 2026 report says it could cover if Congress does nothing", short: "with a Social Security cut", odds: m.cut },
    { label: `${joint ? "One of you needs" : "You need"} three years of care at ${careAt}`, sub: `${money(C.CARE.cost)} a year on top of your spending, the 2025 median for assisted living`, short: "with three years of care", odds: m.care }].filter(Boolean);
  const alone = m.alone, worst = alone ? Math.min(alone.you.odds, alone.partner.odds) : 0;
  const sooner = !!room && room.age < num(s.profile.retireAge), spendMax = Math.max(150000, Math.ceil(num(s.profile.goalAnnualSpend) * 1.5 / 10000) * 10000), turn = (key) => (v) => tryChanges({ ["profile." + key]: v }), on = (patch) => Object.entries(patch).every(([path, v]) => num(p[path.slice(8)]) === v);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5">
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <Card title={<>Your money lasts to {mc.endAge} in <span className={cx(odds >= 80 ? "text-accent" : odds < 55 ? "text-danger" : "")}>{why("odds") ? <Why of="odds"><Odds v={odds} /></Why> : <Odds v={odds} />}</span> of 600 simulated markets</>} sub={hit ? `After ${hit.label.toLowerCase()} right now: ${pct(Math.abs(hit.pct))} lower, ${money(hit.dollars)}` : trying ? `${oddsPct(was)} with the plan you've saved.` : odds >= 80 ? `80% or more is a solid plan.${alone && odds - worst >= 1.5 ? ` If one of you dies at ${alone.at}, it's ${oddsPct(worst)}.` : ""}` : odds >= 55 ? "Workable, with room to improve. See what helps below." : "This needs a change. See what helps most below."}
          right={<Seg label="Market" value={crash} options={[["none", "Normal"], ["y2008", "2008 crash"], ["y2022", "2022 drop"]]} onChange={setCrash} />}>
          <FanChart mc={mc} retireAge={mark} mark={g.years ? undefined : `Age ${mark}`} target={g.targetNestEgg} compare={hit ? m.mc : trying ? kept.mc : null} was={hit ? "Without the drop" : "The plan you've saved"} />
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat why={why("middle")} label={`Middle result at ${mark}`} value={short(mc.p50[at] || 0)} /><Stat why={why("poor")} label="If markets are poor" value={short(mc.p10[at] || 0)} />
            <Stat why={why("enough")} label={out ? "Enough for your spending" : "Enough to retire on"} value={short(g.targetNestEgg)} /><Stat why={why("spend")} label="You could spend" value={m.safe.spend > 0 ? money(m.safe.spend) : "–"} note="a year, at 85% odds" />
          </div>
        </Card>
        {room ? <Card className="max-lg:order-3" title="You have room" sub={sooner ? "Either one on its own still leaves you at 85% odds or better" : "It still leaves you at 85% odds or better"} right={!out && <Link onClick={() => askPebble("What if I retire at " + room.age + "?")}>Try one with Pebble</Link>}>
          {sooner && <Row label="You could retire as early as" sub={`Spending ${money(s.profile.goalAnnualSpend)} a year`}>{room.age}</Row>}
          {room.spend > num(s.profile.goalAnnualSpend) && <Row label={sooner ? "Or spend up to" : "You could spend up to"} sub={quit ? "In today's dollars" : `Retiring at ${num(s.profile.retireAge)}`}>{money(room.spend)} a year</Row>}
        </Card> : <Card className="max-lg:order-3" title="What helps most" sub="Each change on its own. Try several to see them add up." right={<Link onClick={() => askPebble("How do I get to 90% odds?")}>Ask Pebble how to reach 90%</Link>}>
          {!levers.length && <p className="text-sm text-muted">None of the usual changes helps on its own. Ask Pebble to combine them.</p>}
          {levers.map((l) => <div key={l.label} className="flex items-center gap-3 border-b border-line py-2 last:border-0"><span className="min-w-0 flex-1">{l.label}</span><span className="text-muted">{oddsPct(was)} to <strong className="font-semibold text-ink">{oddsPct(l.odds)}</strong></span><Btn small kind={on(l.patch) ? "primary" : "soft"} aria-pressed={on(l.patch)} aria-label={"Try it: " + l.label} className="min-w-[60px]" onClick={() => (on(l.patch) ? dropChanges(Object.keys(l.patch)) : tryChanges(l.patch))}>{on(l.patch) ? "Trying" : "Try it"}</Btn></div>)}
        </Card>}
        <Card className="max-lg:order-4" title="Social Security" sub={num(p.ssBenefitAt67) > 0 ? "From the amount you entered" : noPay(x) ? "None entered. Add it if you get any or will" : `Estimated from your ${num(p.income) + num(p.seIncome) > 0 ? "pay" : "partner's pay"}. Your statement at ssa.gov is more exact.`}>
          {!old && m.ss.a67 > 0 && <><div className="grid grid-cols-3 gap-2.5">{[[62, m.ss.a62], [67, m.ss.a67], [70, m.ss.a70]].map(([age, v]) => <button key={age} type="button" aria-pressed={num(p.ssClaimAge) === age} onClick={() => turn("ssClaimAge")(age)} className={cx("rounded-xl border p-3 text-left", num(p.ssClaimAge) === age ? "border-accent bg-soft" : "border-line bg-surface")}><div className="text-xs text-muted">Claim at {age}</div><div className="font-semibold">{money(v / 12)}</div><div className="text-xs text-muted">a month</div></button>)}</div>
          <p className="mt-3 text-sm text-muted">Waiting from 62 to 67 pays off if you live past {m.ss.be67vs62}, and from 67 to 70 if you live past {m.ss.be70vs67}.</p></>}
          {m.ss.info.youYears < 35 && num(m.ss.info.youPia) > 0 && <p className="mt-2 text-xs text-muted">Social Security averages your best 35 years, and stopping at {num(p.retireAge)} leaves about {m.ss.info.youYears}. Your statement assumes you keep working, so Cairn takes the difference off here.</p>}
          <div className="mt-2">{["ssBenefitAt67", ...(joint ? ["partnerSsAt67", "partnerSsClaimAge"] : [])].map((k) => <Shown key={k} name={k} />)}</div>
        </Card>
        <Fold id="risks" className="max-lg:order-5" title="If things don't go to plan" sub={`${risks.map((r) => `${oddsPct(r.odds)} ${r.short}`).join(" and ")}${alone ? `. If one of you dies at ${alone.at}, ${oddsPct(worst)}` : ""}`}>
          <Row label="Your plan as it is">{oddsPct(m.mc.successRatePct)}</Row>
          {risks.map((r) => <Row key={r.label} label={r.label} sub={r.sub}>{oddsPct(r.odds)}</Row>)}
          {m.ss.info.total > 0 && <Fields names={["ssCutPct"]} />}
          {alone && <><h3 className="mb-2 mt-5 text-[15px] font-semibold">If one of you dies first</h3><Alone a={alone} p={p} odds={m.mc.successRatePct} /></>}
        </Fold>
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <Card title="Try it" sub="Nothing changes in your plan until you keep it" id="controls" className={cx("max-lg:order-2", lit === "controls" && "lit")}>
          <div className="space-y-4">
            {!quit && <Slider label="Retire at" value={num(p.retireAge)} min={Math.min(75, num(p.age) + 1)} max={75} show={num(p.retireAge)} onChange={turn("retireAge")} />}
            <Slider label="Spend a year, in today's dollars" value={num(p.goalAnnualSpend)} min={12000} max={spendMax} step={1000} show={money(p.goalAnnualSpend)} onChange={turn("goalAnnualSpend")} />
            {p.planType !== "none" && p.planType !== "sep" && <Slider label={`Into your ${C.planName(p)}`} value={num(p.k401DeferralPct)} min={0} max={Math.max(30, num(s.profile.k401DeferralPct))} step={0.5} show={pct(p.k401DeferralPct, 1) + " of pay"} onChange={turn("k401DeferralPct")} />}
            {!out && <Slider label="Extra investing a month" value={num(p.planMonthlyContrib)} min={0} max={Math.max(3000, num(s.profile.planMonthlyContrib))} step={25} show={money(p.planMonthlyContrib)} onChange={turn("planMonthlyContrib")} />}
            {!old && <Slider label="Claim Social Security at" value={num(p.ssClaimAge)} min={62} max={70} show={num(p.ssClaimAge)} onChange={turn("ssClaimAge")} />}
          </div>
        </Card>
        {trying && <Tried s={s} x={x} />}
        <Fold className="max-lg:order-5" title={out ? "The year ahead" : "The first year you retire"} sub={`About ${money(g.netSpendFromPortfolio)} from your savings${asks ? ". One question inside about your mortgage" : loans.length ? ". Loan payments aren't counted" : ""}`}>
          <DrawRows m={m} />
          {g.bridgeYears > 0 && <p className="pt-2 text-xs text-muted">That covers {plural(g.bridgeYears, "year")} until {g.bridgeBefore}. After that you'd draw about {money(g.lateDraw)} a year{g.pensionFlat && " on average"}{g.cutAt && `, counting less Social Security from ${g.cutAt}`}.</p>}
          {over && <p className="pt-2 text-xs text-muted">Your income that year, about {money(over.income)}, is over the {money(over.limit)} limit for help with a marketplace plan. Just under it, cover would cost about {money(over.atLimit)} and not {money(over.full)}. Taking more from a Roth or a brokerage account keeps that income down.</p>}
          {g.early && <p className="pt-2 text-xs text-muted">You'd need about {money(g.early.need)} before 59½, and about {money(g.early.reach)} of your savings can be used by then without the extra tax. A brokerage account and what you put into a Roth IRA both count.</p>}
          {loans.length > 0 && <p className="pt-2 text-xs text-muted">{loans.length > 1 ? "Some of your loans aren't" : `${loans[0]} isn't`} paid off by then, and Cairn doesn't add the payments. Include them in your yearly spending.</p>}
          {g.mortgage && <div className="mt-1"><Shown name="spendHasMortgage" label={`Does that ${money(g.goalAnnualSpend)} include your mortgage?`} sub={`${money(g.mortgage.yearly)} a year until you're about ${Math.floor(g.mortgage.endAge)}. ${{ yes: "Spending drops once it's paid off.", no: "The payments are added until then.", unknown: "Until you say, Cairn takes that spending as it is." }[g.mortgage.counted]}`} /></div>}
        </Fold>
        <Fold id="assumptions" className="max-lg:order-5" title="Assumptions" sub={`${pct(g.realReturnPct, 1)} growth after inflation${feesIn(m).cost ? " and fund fees" : ""}, to age ${mc.endAge}`}><Fields names={["planReturnPct", "planToAge", "withdrawalRatePct", "preMedicareYearly"]} />{["retireStateCode", ...(joint ? ["partnerRetireAge"] : []), "pensionMonthly", ...(num(p.pensionMonthly) ? ["pensionAge", "pensionRises"] : [])].map((k) => <Shown key={k} name={k} />)}{g.pensionFlat && <p className="py-2 text-xs text-muted">{flatPension(m)}</p>}{first && <p className="pt-2 text-xs text-muted">Your partner stops {plural(g.years - first.inYears, "year")} before you. From then, about {money(first.saving)} a year less goes into savings{first.short >= 1 ? `, and ${money(first.short)} a year of what you spend has to come out of them` : ""}.</p>}</Fold>
        {rmd && <Fold className="max-lg:order-5" title="Required withdrawals" sub={`Start at ${m.rmd.rmdStartAge}, about ${money(rmd.rmd)}`}><p className="mb-2 text-xs text-muted">The IRS makes you take this much out of pre-tax accounts each year. Roth money has none.</p>{m.rmd.schedule.filter((_, i) => i % 5 === 0).map((r) => <Row key={r.age} label={`Age ${r.age}`} sub={`From ${short(r.balance)}`}>{money(r.rmd)}</Row>)}</Fold>}
      </div>
    </div>
  );
}

/* What the tries add up to, with the way to keep them. On a phone it rides along the bottom, so the odds move under your thumb
   while you drag. The page already shows the rest, so these are the odds and what each month would feel like. */
function Tried({ s, x }) {
  const rows = results(s, x).filter((r) => r.why === "odds" || (r.changed && ["takehome", "spare"].includes(r.why))), spare = rows.find((r) => r.why === "spare"), over = spare && spare.changed && spare.value < 0;
  return (
    <section id="tried" aria-live="polite" className="card !border-accent max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:order-6 max-lg:!py-3 max-lg:shadow-2xl">
      <h2 className="text-[15px] font-semibold leading-6 max-lg:sr-only">Trying it, not saved</h2>
      {rows.map((r) => <Row key={r.why} label={r.label} className={cx("max-lg:!border-0 max-lg:!py-0.5", r.why === "takehome" && "max-lg:hidden")}>{r.changed ? <><span className="font-normal text-muted">{r.from}</span> to <span className={cx("font-semibold", r.better === true && "text-accent", r.better === false && "text-danger")}>{r.to}</span></> : r.to}</Row>)}
      {over && <p className="mt-1 text-xs text-danger max-lg:hidden">That's {money(-spare.value)} a month more than you have.</p>}
      <div className="mt-3 flex gap-2 max-lg:mt-2"><Btn small kind="primary" onClick={keepTrying}>Keep this</Btn><Btn small onClick={stopTrying}>Clear</Btn></div>
    </section>
  );
}

/* The first year's spending and tax, less what comes in, leaves what savings have to cover. */
export function DrawRows({ m }) {
  const g = m.goal, x = g.taxInRetirement, extra = x ? [["Tax-free income", m.tax.taxFreeAnnual], ["Partner's take-home pay", x.partnerPay]].filter(([, v]) => v > 0) : [];
  return <>
    <Row label="Spending">{money(g.goalAnnualSpend)}</Row>{firstYearExtras(m).map((r) => <Row key={r.label} label={r.label} sub={r.sub}>{money(r.v)}</Row>)}{g.taxInRetirement && <><Row label="Income tax">{money(g.taxInRetirement.total)}</Row>{g.taxInRetirement.health > 0 && <Row label="Health cover" sub={helped(x) || (g.retireAge < 65 ? "Before Medicare" : "Medicare premiums")}>{money(g.taxInRetirement.health)}</Row>}{g.taxInRetirement.ss + g.taxInRetirement.pension > 0 && <Row label="Social Security and pension" sub={g.pensionFlat && g.taxInRetirement.pension > 0 ? "Your pension buys a little less each year" : ""}>-{money(g.taxInRetirement.ss + g.taxInRetirement.pension)}</Row>}{extra.map(([k, v]) => <Row key={k} label={k}>-{money(v)}</Row>)}</>}
    {spareIncome(m).map((r) => <Row key={r.label} label={r.label}>{money(r.v)}</Row>)}
    <Row label="From your savings" strong>{money(g.netSpendFromPortfolio)}</Row>
  </>;
}

/* What changes for the one who's left: one Social Security check and not two, single tax brackets, and less to pay for. */
function Alone({ a, p, odds }) {
  const rows = [["Social Security", a.ssTogether, "ss"], ...(num(p.pensionMonthly) > 0 ? [["Pension", a.pensionTogether, "pension"]] : []), ["Income tax", a.taxTogether, "total"], ["From savings", a.together, "draw"]], cell = "py-1.5 pl-3 text-right";
  return (
    <>
      <table className="w-full text-[13px]">
        <thead><tr className="text-right align-bottom text-xs text-muted"><th scope="col" className="pb-1 text-left font-normal">A year, at {a.at}</th>{["Both", "Without you", "Without them"].map((x) => <th key={x} scope="col" className="pb-1 pl-3 font-normal">{x}</th>)}</tr></thead>
        <tbody>{rows.map(([k, both, key]) => <tr key={k} className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal text-muted">{k}</th><td className={cell}>{short(both)}</td><td className={cell}>{short(a.partner[key])}</td><td className={cell}>{short(a.you[key])}</td></tr>)}
          <tr className="border-t border-line font-semibold"><th scope="row" className="py-1.5 text-left">Money lasts</th>{[odds, a.partner.odds, a.you.odds].map((v, i) => <td key={i} className={cell}>{oddsPct(v)}</td>)}</tr></tbody>
      </table>
      <Fields names={["survivorAge", "survivorSpendPct", ...(num(p.pensionMonthly) > 0 ? ["pensionSurvivorPct"] : [])]} />
      <p className="pt-2 text-xs text-muted">{num(p.survivorAge) < a.from ? `Counted from ${a.from}, when you've both claimed Social Security. ` : ""}The one left keeps the larger Social Security check and pays tax as a single person. Waiting to claim the larger one raises it for both of you.</p>
    </>
  );
}
