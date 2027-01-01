import { useMemo, useState } from "react";
import { C, model, patched, num, money, pct, plural } from "../core/engine.js";
import { crash } from "../core/crash.js";
import { dropChanges, tryChanges, tryingPatch, triedState } from "../core/trying.js";
import { askPebble, go, openPart } from "../core/ui.js";
import { missing, noPay, retired, stopped } from "../core/fields.js";
import { payShare } from "../core/room.js";
import { feesIn, flatPension, markAge, oddsWith } from "../core/extras.js";
import { Also, Boxes, Fields, Fig, Figs, Fold, Key, Link, N, P, Rows, Seg, Shown, Slider, Sub, Sums, Top, Yours, cx } from "../ui/kit.jsx";
import { firstYearExtras, helped, loansLater, spareIncome } from "../core/explain.js";
import { FanChart, useGlide } from "../ui/charts.jsx";
import { explain } from "../pebble/language.js";
import { Missing } from "./Unfinished.jsx";
import { Trying } from "./PlanParts.jsx";
import { outOf } from "./Says.jsx";

/* Odds that count to their new value. */
const Odds = ({ v }) => outOf(Math.round(useGlide([v])[0]));
const Part = (p) => <Sub back="Retirement" tab="retirement" {...p} />;
/* s: the saved numbers. The page draws x, the same numbers with anything being tried laid over them, and the saved plan stays
   on the chart beside it. Nothing tried here saves until "Keep this". */
export default function Retirement({ s, m: kept, lit, sub }) {
  const x = triedState(s), trying = !!tryingPatch(s), m = model(x), p = x.profile, need = missing(s, "retirement"), [when, setWhen] = useState("none"), [wider, setWider] = useState(false), joint = p.filingStatus === "mfj", out = retired(x), quit = stopped(x), old = num(p.age) >= 70;   // at 70 there's nothing left to gain by waiting for Social Security
  // A crash counts in everything shown beside it: the odds and the chart, the figures, and what helps.
  const g = m.goal, fell = when !== "none" && !need.length && !(when === "stop" && !g.years), hit = useMemo(() => { if (!fell) return null; const { stop, none, pct, mc, safe } = crash(x, when); return { stop, none, pct, mc, safe }; }, [x, when, fell]);
  // The saved plan's odds, and those of any change to it, with the same crash.
  const before = useMemo(() => (need.length ? 0 : fell ? crash(s, when).odds : kept.mc.successRatePct), [s, when, fell]), after = (patch) => (fell ? crash(patched(s, patch), when).odds : oddsWith(s, patch));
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
    return need.length || (fell ? before >= 90 : room) ? [] : [kept.tax.matchGap > 0 && ["Getting your full match", { "profile.k401DeferralPct": kept.tax.k401FullMatchPct }], !quit && ["Working two more years", { "profile.retireAge": num(q.retireAge) + 2 }], pair.retireAge && pair.payNet > 0 && ["Your partner working two more years", { "profile.partnerRetireAge": pair.retireAge + 2 }], ["Spending 10% less in retirement", { "profile.goalAnnualSpend": Math.round(num(q.goalAnnualSpend) * 0.9) }], !noPay(s) && ["Investing $250 more a month", { "profile.planMonthlyContrib": num(q.planMonthlyContrib) + 250 }], num(q.ssClaimAge) < 70 && !old && !(out && num(q.age) >= num(q.ssClaimAge)) && ["Claiming Social Security at 70", { "profile.ssClaimAge": 70 }]].filter(Boolean).map(([label, patch]) => ({ label, patch, odds: after(patch) })).filter((l) => l.odds > before + 0.05).sort((a, b) => Math.round(b.odds) - Math.round(a.odds)).slice(0, 3);   // an employer's money wins a tie
  }, [s, when, fell]);
  if (sub === "assumptions") return <Assumptions s={x} m={m} />;   // these can be typed before the rest is in
  if (need.length) return <><Top title="Retirement">See how long your money could last.</Top><Missing list={need} /></>;
  const loans = loansLater(m), sold = (g.taxInRetirement || {}).market, over = sold && sold.income > sold.limit && sold.full - sold.atLimit >= 100 ? sold : null;
  const asks = !!g.mortgage && g.mortgage.counted === "unknown" && !(s.answered && s.answered["profile.spendHasMortgage"]);
  const mc = hit ? hit.mc : m.mc, mark = markAge(m), later = hit && hit.stop ? 1 : 0, at = mc.ages.indexOf(mark) + later, odds = mc.successRatePct, was = kept.mc.successRatePct, safe = hit ? hit.safe : m.safe.spend, rmd = m.rmd.schedule[0], why = (name) => (hit || trying ? "" : name);
  const cutBy = 100 - C.SS_SHORT.payable, careAt = Math.max(num(p.age), Math.min(C.CARE.from, mc.endAge - C.CARE.years)), risks = [
    m.ss.info.total > 0 && num(p.ssCutPct) < cutBy && { label: `Social Security pays ${cutBy}% less from ${C.SS_SHORT.from}`, sub: "What the government's 2026 report says it could cover if Congress does nothing", short: "with a Social Security cut", odds: m.cut },
    { label: `${joint ? "One of you needs" : "You need"} three years of care at ${careAt}`, sub: `${money(C.CARE.cost)} a year on top of your spending, the 2025 median for assisted living`, short: "with three years of care", odds: m.care }].filter(Boolean);
  const alone = m.alone, worst = alone ? Math.min(alone.you.odds, alone.partner.odds) : 0;
  const sooner = !!room && room.age < num(s.profile.retireAge), spendMax = Math.max(150000, Math.ceil(num(s.profile.goalAnnualSpend) * 1.5 / 10000) * 10000), turn = (key) => (v) => tryChanges({ ["profile." + key]: v }), off = (key) => num(s.profile[key]) !== num(p[key]), on = (patch) => Object.entries(patch).every(([path, v]) => num(p[path.slice(8)]) === v);
  if (sub === "risks") return (
    <Part id="risks" title={risks.length ? <>If things don't go to plan, your money lasts in <N>{outOf(Math.min(...risks.map((r) => r.odds)))}</N> markets.</> : "If things don't go to plan"}>
      <P size="c">It's {outOf(m.mc.successRatePct)} with your plan as it is.</P>
      <Figs>{risks.map((r) => <Fig key={r.label} label={r.label} note={r.sub}><strong>{outOf(r.odds)}</strong></Fig>)}</Figs>
      {m.ss.info.total > 0 && <Boxes className="mt-7" foot><Fields names={["ssCutPct"]} /></Boxes>}
      {alone && <Alone a={alone} p={p} odds={m.mc.successRatePct} />}
    </Part>
  );
  if (sub === "social") return <SocialSecurity s={s} x={x} m={m} old={old} joint={joint} turn={turn} trying={trying} />;
  if (sub === "withdrawals" && rmd) return (
    <Part id="withdrawals" title={<>From {m.rmd.rmdStartAge} you'll have to take out about <N>{money(rmd.rmd)}</N> a year.</>}>
      <P size="c">The IRS sets this for pre-tax accounts. Roth money has none.</P>
      <Figs>{m.rmd.schedule.filter((_, i) => i && i % 5 === 0).map((r) => <Fig key={r.age} label={`At ${r.age}`} note={`Of ${money(r.balance)} left`}><strong>{money(r.rmd)}</strong></Fig>)}</Figs>
    </Part>
  );
  if (sub === "first-year") return (
    <Part id="first-year" title={<>{out ? "This year" : "Your first year"} takes about <N why="draw">{money(g.netSpendFromPortfolio)}</N> from your savings.</>}>
      <DrawSays m={m} />
      {g.bridgeYears > 0 && <P size="c">That covers {plural(g.bridgeYears, "year")} until {g.bridgeBefore}. After that you'd draw about <strong>{money(g.lateDraw)}</strong> a year{g.pensionFlat && " on average"}{g.cutAt && `, counting less Social Security from ${g.cutAt}`}.</P>}
      {over && <P size="c">Your income that year, about {money(over.income)}, is over the {money(over.limit)} limit for help with a marketplace plan. Just under it, cover would cost about {money(over.atLimit)} against {money(over.full)}. Taking more from a Roth or a brokerage account keeps that income down.</P>}
      {g.early && <P size="c">You'd need about {money(g.early.need)} before 59½, and about {money(g.early.reach)} of your savings can be used by then without the extra tax. A brokerage account and what you put into a Roth IRA both count.</P>}
      {loans.length > 0 && <P size="c">{loans.length > 1 ? "Some of your loans aren't" : `${loans[0]} isn't`} paid off by then, and Cairn doesn't add the payments. Include them in your yearly spending.</P>}
      {g.mortgage && <><Boxes className="mt-7"><Yours name="spendHasMortgage" used label="Spending includes your mortgage" sub={`${money(g.mortgage.yearly)} a year until about ${Math.floor(g.mortgage.endAge)}`} /></Boxes><P size="d">{{ yes: "Spending drops once it's paid off.", no: "The payments are added until then.", unknown: "Until you say, Cairn takes that spending as it is." }[g.mortgage.counted]}</P></>}
    </Part>
  );
  const plan = p.planType !== "none" && p.planType !== "sep", share = payShare(num(p.income), m.tax.k401Limit, s.profile.k401DeferralPct, 30);
  const sliders = [
    !quit && <Slider key="retireAge" label="Retire at" on={off("retireAge")} value={num(p.retireAge)} min={Math.min(75, num(p.age) + 1)} max={75} show={num(p.retireAge)} onChange={turn("retireAge")} />,
    <Slider key="goalAnnualSpend" label="Spend a year, in today's dollars" on={off("goalAnnualSpend")} value={num(p.goalAnnualSpend)} min={12000} max={spendMax} step={1000} show={money(p.goalAnnualSpend)} onChange={turn("goalAnnualSpend")} />,
    plan && <Slider key="k401DeferralPct" label={`Into your ${C.planName(p)}`} on={off("k401DeferralPct")} value={num(p.k401DeferralPct)} min={0} max={share.max} step={share.step} show={pct(p.k401DeferralPct, 1) + " of pay" + (share.full(p.k401DeferralPct) ? ", the limit" : "")} onChange={turn("k401DeferralPct")} />,
    !out && <Slider key="planMonthlyContrib" label="Extra investing a month" on={off("planMonthlyContrib")} value={num(p.planMonthlyContrib)} min={0} max={Math.max(3000, num(s.profile.planMonthlyContrib))} step={25} show={money(p.planMonthlyContrib)} onChange={turn("planMonthlyContrib")} />,
    !old && <Slider key="ssClaimAge" label="Claim Social Security at" on={off("ssClaimAge")} value={num(p.ssClaimAge)} min={62} max={70} show={num(p.ssClaimAge)} onChange={turn("ssClaimAge")} />,
  ].filter(Boolean), rest = sliders.slice(3);   // the three that move the odds most stay in sight
  return <>
    <Top title="Retirement">{hit ? fallen(x, g.retireAge, hit) : trying ? `It's ${outOf(was)} with the plan you've saved.` : odds >= 80 ? `80 or more is a solid plan.${alone && odds - worst >= 1.5 ? ` If one of you dies at ${alone.at}, it's ${Math.round(worst)}.` : ""}` : odds >= 55 ? "Workable, with room to improve." : "This needs a change."}</Top>
    <div className="lab"><div className="lab-see">
    <Key label={`Simulated markets where your money lasts to ${mc.endAge}`} tools={<div className="seg-l"><span>A crash like 2008</span><Seg label="A crash like 2008" value={fell ? when : "none"} options={[["none", "No crash"], ["now", "Crash now"], ...(g.years ? [["stop", `Crash at ${g.retireAge}`]] : [])]} onChange={setWhen} /></div>}><N why={why("odds")} tone={odds < 55 ? "bad" : ""}><Odds v={odds} /></N></Key>
    <FanChart mc={mc} retireAge={mark} mark={g.years ? undefined : `Age ${mark}`} target={g.targetNestEgg} compare={hit ? m.mc : trying ? kept.mc : null} was={hit ? "Without the crash" : "The plan you've saved"} height={270} />
      {fell && before >= 90 ? <P size="c">Your plan has room for a crash {when === "stop" ? "at the worst time" : "now"}.</P> : room && !fell ? <P size="c">You have room. {sooner && <>You could stop at <strong>{room.age}</strong></>}{room.spend > num(s.profile.goalAnnualSpend) ? <>{sooner ? ", or spend" : "You could spend"} <strong>{money(room.spend)}</strong> a year</> : ""}{sooner || room.spend > num(s.profile.goalAnnualSpend) ? ", and still be at 85 of 100." : ""} {!out && <Link onClick={() => askPebble("What if I retire at " + room.age + "?")}>Try one with Pebble</Link>}</P>
        : <>{levers.length ? <div className="levers" role="group" aria-label="What helps most"><span className="d">{hit && hit.pct < 0 && !hit.none ? "What softens it" : "Helps most"}</span>{levers.map((l) => <button key={l.label} type="button" className="chip" aria-pressed={on(l.patch)} aria-label={"Try it: " + l.label} onClick={() => (on(l.patch) ? dropChanges(Object.keys(l.patch)) : tryChanges(l.patch))}>{l.label} <strong>{outOf(l.odds)}</strong></button>)}</div> : <P size="c">None of the usual changes helps on its own.</P>}</>}
    </div>
    <section id="controls" className={cx(lit === "controls" && "lit")} aria-label="Try it">
      <h2 className="h2">Try a change</h2>
      <p className="d">Nothing is saved until you keep it.</p>
      <Boxes className="sliders mt-4">{sliders.slice(0, 3)}</Boxes>
      {rest.length > 0 && <Rows className="!mt-3"><Fold label={rest.map((x) => ({ planMonthlyContrib: "Extra investing", ssClaimAge: "When to claim Social Security" })[x.key]).join(", or ").replace("or When", "or when")} open={wider || rest.some((x) => off(x.key))} onToggle={setWider}><Boxes className="sliders">{rest}</Boxes></Fold></Rows>}
    </section>
    <Figs>
      <Fig label={`At ${mark + later}, middle market`}><N why={why("middle")}>{money(mc.p50[at] || 0)}</N></Fig><Fig label={`At ${mark + later}, poor markets`}><N why={why("poor")}>{money(mc.p10[at] || 0)}</N></Fig>
      <Fig label={out ? "Enough for your spending" : "Enough to retire on"}><N why={why("enough")}>{money(g.targetNestEgg)}</N></Fig>{safe > 0 && <Fig label="A year to spend, for 85 of 100"><N why={why("spend")}>{money(safe)}</N></Fig>}
    </Figs>
    </div>
    <Also items={[["Social Security", () => openPart("social")], ["If things don't go to plan", () => go("retirement", "risks")], [(out ? "The year ahead" : "The first year you retire") + (asks ? ", and a question about your mortgage" : ""), () => openPart("first-year")], ["Assumptions", () => go("retirement", "assumptions")], rmd && ["Required withdrawals", () => openPart("withdrawals")]]} />
    {trying && <Trying s={s} id="tried" className="ride" odds={hit && [before, odds]} />}
  </>;
}
/* What a crash takes, and from what. Bonds and cash gained in 2008, so someone who holds little else comes out ahead. */
const fallen = (x, age, { stop, none, pct: by }) => {
  if (none) return stop ? `There'd be nothing invested for a crash at ${age} to take from.` : "There's nothing invested yet for a crash now to take from.";
  const mix = !stop ? "what you hold today" : by > crash(x, "now").pct + 1 ? "the calmer mix you'd hold by then" : "the mix you'd hold by then";
  return `A year like 2008 ${stop ? "right when you stop" : "now"}, ${Math.abs(by) < 0.5 ? "hardly a change" : `${pct(Math.abs(by))} ${by < 0 ? "lower" : "higher"}`} on ${mix}${by >= 0.5 ? ", since bonds and cash rose that year" : ""}.`;
};

function Assumptions({ s, m }) {
  const p = s.profile, g = m.goal, first = g.partnerFirst, ready = !missing(s, "retirement").length;
  return (
    <Part id="assumptions" title={ready ? <>Cairn counts on <N>{pct(g.realReturnPct, 1)}</N> growth a year after inflation{feesIn(m).cost ? " and fund fees" : ""}.</> : "What Cairn counts on"}>
      <Boxes className="mt-7" foot="Growth is before fund fees. Health cost is for each person, at full price."><Fields names={["planReturnPct", "planToAge", "withdrawalRatePct", "preMedicareYearly"]} /></Boxes>
      <h2 className="h3">From your numbers</h2>
      <Boxes>
        {p.retireStateCode ? <Yours name="retireStateCode" /> : <Shown at="retireStateCode" label="State you'll retire in">Same as now</Shown>}
        {p.filingStatus === "mfj" && num(p.partnerIncome) > 0 && (num(p.partnerRetireAge) || stopped(s) ? <Yours name="partnerRetireAge" /> : <Shown at="partnerRetireAge" label="Partner retires at">Same year as you</Shown>)}
        {num(p.pensionMonthly) ? <><Yours name="pensionMonthly" sub={num(p.pensionAge) ? `From ${num(p.pensionAge)}` : "Add the age it starts"} /><Yours name="pensionRises" label="Rises with prices" /></> : <Shown at="pensionMonthly" label="Pension" blank />}
      </Boxes>
      {g.pensionFlat && <P size="c">{flatPension(m)}</P>}
      {first && ready && <P size="c">Your partner stops {plural(g.years - first.inYears, "year")} before you. From then, about <strong>{money(first.saving)}</strong> a year less goes into savings{first.short >= 1 ? <>, and <strong>{money(first.short)}</strong> a year of what you spend has to come out of them</> : ""}.</P>}
    </Part>
  );
}

function SocialSecurity({ s, x, m, old, joint, turn, trying }) {
  const p = x.profile, ages = [[62, m.ss.a62], [67, m.ss.a67], [70, m.ss.a70]], now = num(p.ssClaimAge), pays = ages.find(([a]) => a === now);
  return (
    <Part id="social" title={m.ss.a67 > 0 ? (pays && !old ? <>Claim at {now} and Social Security pays <N>{money(pays[1] / 12)}</N> a month.</> : <>Social Security would pay <N>{money(m.ss.a67 / 12)}</N> a month at 67.</>) : "Add your Social Security if you get any or will."}>
      {!old && m.ss.a67 > 0 && <><Figs>{ages.filter(([a]) => a !== now).map(([a, v]) => <Fig key={a} label={`A month, claiming at ${a}`}><N onClick={() => turn("ssClaimAge")(a)} label={`Try claiming at ${a}`}>{money(v / 12)}</N></Fig>)}</Figs>
        <P size="c">Waiting from 62 to 67 pays off if you live past {m.ss.be67vs62}, and from 67 to 70 if you live past {m.ss.be70vs67}.</P></>}
      <Boxes className="mt-7"><Yours name="ssBenefitAt67" sub={num(p.ssBenefitAt67) > 0 || noPay(x) ? "" : `Estimated from your ${num(p.income) + num(p.seIncome) > 0 ? "pay" : "partner's pay"} until you add it`} />
        {joint && <><Yours name="partnerSsAt67" />{num(p.partnerSsClaimAge) ? <Yours name="partnerSsClaimAge" /> : <Shown at="partnerSsClaimAge" label="Partner's claiming age">Same as yours</Shown>}</>}</Boxes>
      {m.ss.info.youYears < 35 && num(m.ss.info.youPia) > 0 && <P size="c">Social Security averages your best 35 years, and stopping at {num(p.retireAge)} leaves about {m.ss.info.youYears}, so this is less than your statement says.</P>}
      {trying && <Trying s={s} id="tried" className="ride" />}
    </Part>
  );
}

/* The first year's spending and tax, less what comes in, leaves what savings have to cover. */
export function DrawSays({ m }) {
  const g = m.goal, x = g.taxInRetirement, rows = [{ label: "Spending", v: g.goalAnnualSpend }, ...firstYearExtras(m), ...(x ? [{ label: "Income tax", v: x.total }, x.health > 0 && { label: g.retireAge < 65 ? "Health cover before Medicare" : "Medicare premiums", v: x.health, sub: helped(x) }, x.ss + x.pension > 0 && { label: "Social Security and pension", v: -(x.ss + x.pension), sub: g.pensionFlat && x.pension > 0 ? "Your pension buys a little less each year" : "" }, m.tax.taxFreeAnnual > 0 && { label: "Tax-free income", v: -m.tax.taxFreeAnnual }, x.partnerPay > 0 && { label: "Your partner's take-home pay", v: -x.partnerPay }] : []), ...spareIncome(m)].filter(Boolean);
  return <Sums className="mt-7" rows={rows} total={g.netSpendFromPortfolio} totalLabel="From savings" />;
}

/* What changes for the one who's left: one Social Security check and not two, single tax brackets, and less to pay for. */
function Alone({ a, p, odds }) {
  const pension = num(p.pensionMonthly) > 0, one = (label, o, x) => <section><h3 className="h3">{label}: <strong>{outOf(o)}</strong></h3><Sums rows={[{ label: "Social Security", show: money(x.ss) }, pension && { label: "Pension", show: money(x.pension) }, { label: "Income tax", show: money(x.tax) }, { label: "From savings", show: money(x.draw) }].filter(Boolean)} /></section>;
  return (
    <>
      <h2 className="h2">If one of you dies at {a.at}</h2>
      <p className="d">What a year looks like for the one left, in today's dollars.</p>
      <div className="two three">{one("Both of you", odds, { ss: a.ssTogether, pension: a.pensionTogether, tax: a.taxTogether, draw: a.together })}{one("Without you", a.partner.odds, { ...a.partner, tax: a.partner.total })}{one("Without them", a.you.odds, { ...a.you, tax: a.you.total })}</div>
      <Boxes className="mt-7" foot><Fields names={["survivorAge", "survivorSpendPct", ...(pension ? ["pensionSurvivorPct"] : [])]} /></Boxes>
      <P size="d">{num(p.survivorAge) < a.from ? `Counted from ${a.from}, when you've both claimed Social Security. ` : ""}The one left keeps the larger Social Security check and pays tax as a single person.</P>
    </>
  );
}
