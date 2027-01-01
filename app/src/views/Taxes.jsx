import { useMemo, useState } from "react";
import { C, model, patched, num, money, pct, oddsPct } from "../core/engine.js";
import { editAnswer, openPart } from "../core/ui.js";
import { leftOut, localGuess, missing, noPay, partnerOut, planOut, retired } from "../core/fields.js";
import { raiseOut, rothOrPreTax, rothRoom, saleTax, taxBill, taxedOn } from "../core/extras.js";
import { Also, Boxes, Cell, Fields, Fig, Figs, Key, Link, N, Opens, P, Select, Shown, Sub, Sums, Top, Yours } from "../ui/kit.jsx";
import { Bar } from "../ui/charts.jsx";
import { Missing } from "./Unfinished.jsx";
import { DrawSays } from "./Retirement.jsx";
import { ssUncounted, taxedRows } from "../core/explain.js";

const Part = (p) => <Sub back="Taxes" tab="taxes" {...p} />;

export default function Taxes({ s, m, sub }) {
  const p = s.profile, t = m.tax, need = missing(s, "taxes"), gap = leftOut(s), out = retired(s) && !missing(s, "retirement").length, local = need.length ? 0 : localGuess(s), all = taxBill(t), x = t.invest, sells = m.totals.brokerageVal > 0 || x.long + x.short >= 1, pre = C.tradIraHousehold(p) > 0;
  if (sub === "earned") return <Earned s={s} m={m} out={out} />;
  if (sub === "leaves-out") return <LeavesOut s={s} m={m} local={local} />;
  if (!need.length && !out) {
    if (sub === "deductions") return <Deductions s={s} m={m} />;
    if (sub === "brackets") return <Brackets m={m} />;
    if (sub === "sell" && sells) return <Sell m={m} />;
    if (sub === "convert" && pre) return <Convert s={s} />;
  }
  const more = [["Other income", () => openPart("earned")], ["What this leaves out", () => openPart("leaves-out")]];
  // With no pay, the tax that matters is on what comes out of savings and Social Security.
  if (out) return <><Top title="Taxes">On withdrawals, Social Security and any pension, in today's dollars.</Top><Opens><Key label="Income tax a year, about"><N why="draw">{money(m.goal.taxInRetirement.total)}</N></Key><DrawSays m={m} /></Opens><Move s={s} m={m} /><Also items={more} /></>;
  if (need.length) return <><Top title="Taxes" /><Missing list={need} /><Move s={s} m={m} /><Also items={more} /></>;
  const rows = [["the IRS", t.fedTax], [t.stateName || "your state", t.estStateTax + (t.statePayroll || 0)], ["your city or county", t.localTax], ["Social Security and Medicare", t.estFica + (t.seTax || 0)]].filter(([, v]) => v > 0), saved = t.preTaxShelter * t.preTaxSavePct / 100, waits = planOut(s) && !(t.preTaxShelter > 0);
  return <>
    <Top title="Taxes">{pct(taxedOn(t).amount > 0 ? all / taxedOn(t).amount * 100 : 0, 1)} of your {taxedOn(t).word} goes to tax.</Top>
    <Opens><Key label={`Your tax for ${t.year}`}><N why="tax">{money(all)}</N></Key>
    <Bar label="Where the tax goes" parts={rows.sort((a, b) => b[1] - a[1]).map(([name, value], i) => ({ name: `${money(value)} to ${name}`, value, color: `var(--s${i % 5 + 1})` }))} /></Opens>
    <Figs>
      <Fig label="Tax on your next dollar"><N why="marginal">{pct(t.combinedMarginalPct, 1)}</N></Fig>
      {waits ? <Shown at="k401DeferralPct" className="fig-wait" label="Cut by saving before tax" blank="Add what you put in" /> : saved >= 1 && <Fig label="Cut by saving before tax"><N why="pretax">{money(saved)}</N></Fig>}
      <Fig label="Take-home pay a month"><N why="takehome">{money(t.estTakeHomeMonthly)}</N></Fig>
    </Figs>
    {gap && <P size="c">{gap} <Link onClick={() => editAnswer(planOut(s) ? "k401DeferralPct" : partnerOut(s) ? "partnerIncome" : "age")}>Add it</Link></P>}
    {ssUncounted(m) && <P size="c">{ssUncounted(m)}</P>}
    {local > 0 && !noPay(s) && <P size="c">No local income tax is counted. Across {t.stateName} it averages {pct(local, 1)}, about <strong>{money(model(patched(s, { "profile.localTaxPct": local })).tax.localTax)}</strong> a year for you. <Link onClick={() => editAnswer("localTaxPct")}>Enter yours, or 0</Link></P>}
    <div className="two"><Roth s={s} /><Move s={s} m={m} /></div>
    <Also items={[["Your brackets", () => openPart("brackets")], ["Deductions", () => openPart("deductions")], more[0], sells && ["If you sell investments", () => openPart("sell")], pre && ["Room to convert to Roth", () => openPart("convert")], more[1]]} />
  </>;
}

/* From pay to what's taxed, then each slice at its own rate. */
function Brackets({ m }) {
  const t = m.tax, slices = []; let from = 0;
  for (const [cap, rate] of t.brackets) { const v = Math.max(0, Math.min(t.taxableIncome, cap) - from); if (v > 0) slices.push([v, rate]); if (t.taxableIncome < cap) break; from = cap; }
  const credits = [["child tax credit", t.ctc.credit || 0], ["earned income credit", t.eitc], ["Saver's Credit", t.saversCredit]].filter(([, v]) => v >= 1);
  return (
    <Part id="brackets" title={<>The IRS taxes <N>{money(t.taxableIncome)}</N> of your income.</>}>
      <div className="two"><section><h2 className="h3">From your pay to what's taxed</h2>
        <Sums total={t.taxableIncome} totalLabel="Taxed" rows={taxedRows(t)} /></section>
      {slices.length > 0 && <section><h2 className="h3">Each part at its own rate</h2>
        <Sums rows={slices.map(([v, rate]) => ({ label: `on ${money(v)}`, show: pct(rate * 100) }))} /></section>}</div>
      {(t.gainsTaxed >= 1 || credits.length > 0) && <Figs>{t.gainsTaxed >= 1 && <Fig label={`Tax on ${money(t.gainsTaxed)} of gains`} note={t.niit >= 1 ? `Plus ${money(t.niit)} for the 3.8% investment tax` : ""}><strong>{money(t.gainsTax)}</strong></Fig>}
        {credits.map(([k, v]) => <Fig key={k} label={`Off the bill, ${k}`}><strong>{money(v)}</strong></Fig>)}</Figs>}
      {t.saver.match >= 1 && <P size="c">The Saver's Match pays <strong>{money(t.saver.match)}</strong> into your retirement account after you file.</P>}
    </Part>
  );
}

function Deductions({ s, m }) {
  const p = s.profile, t = m.tax, d = t.itemized, gave = num(p.charityYearly) > 0, listed = d.salt + d.interest + d.given >= 1 || gave, plain = t.itemizes ? t.stdDeduction + Math.min(num(p.charityYearly), p.filingStatus === "mfj" ? 2000 : 1000) : t.deduction, own = [d.salt >= 1 && [d.salt, "State, local and property tax", d.saltPaid > d.saltCap + 1 ? `Held to the ${money(d.saltCap)} limit` : ""], d.interest >= 1 && [d.interest, "Mortgage interest"], gave && [d.given, "Gifts past 0.5% of your income"]].filter(Boolean);
  return (
    <Part id="deductions" title={t.itemizes ? <>Itemizing saves you <N>{money(t.itemizeSaves)}</N>.</> : <>The standard deduction, <N>{money(t.deduction)}</N>, is best for you.</>}>
      <Boxes className="mt-7" foot><Fields names={["charityYearly"]} /><Yours name="propertyTax" />{num(p.income) + num(p.partnerIncome) > 0 && <Yours name="healthPremiumMonthly" label="Health insurance" />}</Boxes>
      {listed && own.length > 0 && <div className="two"><section><h2 className="h3">Itemized</h2><Sums total={d.total} rows={own.map(([v, label, sub]) => ({ v, label, sub }))} /></section><section><h2 className="h3">Standard</h2><Sums rows={[{ v: plain, label: "Standard deduction", sub: t.giftsOnTop >= 1 || (t.itemizes && gave) ? "Plus some of your gifts" : "" }]} /></section></div>}
      <P size="d">Cairn takes whichever is bigger.{m.mortgage ? "" : " Mortgage interest is added once your loan is entered."}</P>
    </Part>
  );
}

function Earned({ s, m, out }) {
  const p = s.profile, x = m.tax.invest;
  return (
    <Part id="earned" title={Math.abs(x.total) + x.carry >= 1 ? <>Investments add <N>{money(x.total)}</N> to your {m.tax.year} income.</> : out ? "Any other income?" : "Any income besides your pay?"}>
      {!out && <><Boxes className="mt-7" foot={`For all of ${m.tax.year}. Leave out anything inside a 401(k), an IRA or an HSA.`}><Fields names={["interestIncome", "dividendIncome", ...(num(p.dividendIncome) > 0 ? ["qualifiedDividends"] : []), "shortGains", "longGains"]} /></Boxes></>}
      {!out && x.loss + x.carry >= 1 && <P size="c">Losses take <strong>{money(x.loss)}</strong> off your other income this year{x.carry >= 1 && <>, and <strong>{money(x.carry)}</strong> carries into next year</>}.</P>}
      <h2 className="h3">From your numbers</h2>
      <Boxes><Yours name="seIncome" /><Yours name="taxFreeMonthly" />{num(p.raisePay) > 0 ? <Yours name="raisePay" label="A raise" sub={`Starts in ${num(p.raiseYear)}`} /> : <Shown at="raisePay" label="A raise you know about" blank />}</Boxes>
      {raiseOut(m) && <P size="c" className="text-warn">{raiseOut(m)}</P>}
    </Part>
  );
}

function LeavesOut({ s, m, local }) {
  const p = s.profile, t = m.tax, need = missing(s, "taxes"), rule = need.length ? null : C.STATE_TAX[p.stateCode], left = ((rule && rule.notes) || []).filter((n) => !(local && /local income tax/.test(n)));
  return (
    <Part id="leaves-out" title="What this estimate leaves out">
      <P size="c">AMT, and the deductions for tips, overtime and car loans.{t.itemizes && " State returns use the standard deduction."}</P>
      <h2 className="h3">What it goes by</h2>
      <P size="c">{t.year} IRS brackets and {t.stateName || "state"} rules, with {t.itemizes ? "itemized deductions" : "the standard deduction"}.</P>
      <Boxes className="mt-5"><Yours name="stateCode" label="State" /><Yours name="filingStatus" label="Filing status" /></Boxes>
      {left.length > 0 && <P size="c">In {t.stateName}: {left.map((n) => n.replace(/([^.])$/, "$1.")).join(" ")}</P>}
    </Part>
  );
}

function Roth({ s }) {
  const r = rothOrPreTax(s);
  if (!r || missing(s, "retirement").length) return null;
  const pre = <Fig key="pre" label="Saved before tax" note={`Skips ${pct(r.now, 1)} of tax now`}><strong>{money(r.pre)}</strong></Fig>, roth = <Fig key="roth" label="Saved as Roth" note={`Skips ${pct(r.later, 1)} of tax later`}><strong>{money(r.roth)}</strong></Fig>;
  return <section id="roth"><h2 className="h2">{{ "pre-tax": "Saving before tax likely comes out ahead", Roth: "Roth likely comes out ahead", even: "Roth or pre-tax is about even" }[r.pick]}</h2>
    <p className="d">What $1,000 of pay could be worth once you retire.</p>
    <Figs>{r.pick === "Roth" ? [roth, pre] : [pre, roth]}</Figs></section>;
}

/* The same gain sold either side of a year. */
function Sell({ m }) {
  const x = saleTax(m), saved = x.short - x.long;
  return (
    <Part id="sell" title={saved >= 1 ? <>Waiting past a year to sell saves <N>{money(saved)}</N>.</> : "Selling now or later is taxed the same."}>
      <P size="c">{x.whole ? <>The tax on the <strong>{money(x.gain)}</strong> your brokerage account has gained.</> : <>The tax on a <strong>{money(x.amount)}</strong> gain in a brokerage account.</>}</P>
      <Figs><Fig label="Held a year or less" note="Taxed like pay"><strong>{money(x.short)}</strong></Fig><Fig label="Held longer"><strong>{money(x.long)}</strong></Fig>{x.room >= 500 && <Fig label="Room for long-term gains this year, free of federal tax"><strong>{money(x.room)}</strong></Fig>}</Figs>
      {!x.known && <Boxes className="mt-7"><Shown at="brokeragePaid" label="What you paid for it all" blank="Add it for your own gain" /></Boxes>}
    </Part>
  );
}

function Move({ s, m }) {
  const p = s.profile, [to, setTo] = useState(p.stateCode === "TX" ? "FL" : "TX");
  const b = useMemo(() => model(patched(s, { "profile.stateCode": to, "profile.localTaxPct": 0, "profile.retireStateCode": "" })), [s, to]), a = m, ready = !missing(s, "retirement").length;
  const later = (x) => (x.goal.lateDetail || x.goal.taxInRetirement || {}).state || 0, idle = noPay(s), [x0, y0] = idle ? [later(a), later(b)] : [a.tax.totalIncomeTax, b.tax.totalIncomeTax];   // federal tax moves too when state tax is itemized
  const more = idle ? 0 : b.tax.fedTax - a.tax.fedTax, same = Math.abs(x0 - y0) < 1;
  if (!idle && missing(s, "taxes").length) return null;
  return <section id="move"><h2 className="h2">If you moved</h2>
    <Boxes className="mt-4"><Cell label="To"><Select label="Compare with" value={to} options={C.STATE_OPTIONS} onChange={setTo} /></Cell></Boxes>
    <Figs>{same ? <Fig label="Income tax"><strong>No change</strong></Fig> : <Fig label={`${y0 < x0 ? "Less" : "More"} income tax a year`} note={Math.abs(more) >= 1 && `Counting ${money(Math.abs(more))} ${more > 0 ? "more" : "less"} federal tax`}><strong>{money(Math.abs(x0 - y0))}</strong></Fig>}
      {ready && <Fig label="Odds your money lasts" note={oddsPct(b.mc.successRatePct) === oddsPct(a.mc.successRatePct) ? "Same as now" : `${oddsPct(a.mc.successRatePct)} now`}><strong>{oddsPct(b.mc.successRatePct)}</strong></Fig>}
      {ready && !idle && later(a) + later(b) >= 1 && <Fig label="State tax, retired" note={`${money(later(a))} a year here`}><strong>{money(later(b))}</strong></Fig>}</Figs>
    <p className="d">Property tax, sales tax and rent can matter more.</p></section>;
}

function Convert({ s }) {
  const r = rothRoom(s);
  return (
    <Part id="convert" title={<>You have <N>{money(r.convertible)}</N> in pre-tax IRAs that could move to Roth.</>}>
      {r.rows.length ? <Figs>{r.rows.map((x) => { const all = x.amount > r.convertible; return <Fig key={x.rate} label={all ? `All of it fits in the ${Math.round(x.rate)}% bracket` : `Fills the ${Math.round(x.rate)}% bracket`} note={!all && `${money(x.cost)} of tax`}><strong>{money(all ? r.convertible : x.amount)}</strong></Fig>; })}</Figs> : <P>There's no room below the 24% bracket this year.</P>}
      <P size="c">You owe income tax on what you convert now, and it comes out tax-free later. Low-income years usually have the most room.</P>
    </Part>
  );
}
