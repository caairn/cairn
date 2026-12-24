import { useMemo, useState } from "react";
import { C, model, patched, num, money, pct, oddsPct } from "../core/engine.js";
import { editAnswer } from "../core/ui.js";
import { leftOut, localGuess, missing, noPay, partnerOut, planOut, optionLabel, retired } from "../core/fields.js";
import { raiseOut, rothOrPreTax, rothRoom, saleTax, taxBill, taxedOn } from "../core/extras.js";
import { Card, Edit, Row, Stat, Fold, Fields, Select, Shown, Why } from "../ui/kit.jsx";
import { BracketBar, StackBar } from "../ui/charts.jsx";
import { Missing } from "./Unfinished.jsx";
import { DrawRows } from "./Retirement.jsx";
import { ssUncounted } from "../core/explain.js";

export default function Taxes({ s, m }) {
  const p = s.profile, t = m.tax, need = missing(s, "taxes"), gap = leftOut(s), wait = need.length ? "Needs more info" : "", out = retired(s) && !missing(s, "retirement").length, local = need.length ? 0 : localGuess(s), rule = need.length ? null : C.STATE_TAX[p.stateCode], left = ((rule && rule.notes) || []).filter((n) => !(local && /local income tax/.test(n)));   // what this state's estimate leaves out
  const all = taxBill(t), rows = [["Federal income tax", t.fedTax], [t.stateName ? t.stateName + " income tax" : "State income tax", t.estStateTax], ["Local income tax", t.localTax], ["Social Security and Medicare", t.estFica], ["Self-employment tax", t.seTax], [t.stateName + " payroll tax", t.statePayroll]].filter(([, v]) => v > 0);
  const x = t.invest, earned = Math.abs(x.total) + x.carry >= 1, side = num(p.seIncome) + num(p.taxFreeMonthly) + num(p.raisePay) > 0;
  const rest = <><Shown name="raisePay" />{num(p.raisePay) > 0 && <Shown name="raiseYear" />}{raiseOut(m) && <p className="border-b border-line py-2 text-xs text-warn">{raiseOut(m)}</p>}<Shown name="seIncome" /><Shown name="taxFreeMonthly" /></>;
  const other = out ? <Fold title="Other income" sub="A raise, side work or tax-free income" open={side}>{rest}</Fold> : <Fold id="earned" title="Other income" sub={earned ? `${money(x.total)} from investments this year` : "Interest, dividends, gains, side work or a raise"} open={side}>
    <h3 className="font-semibold">Investments</h3><p className="text-xs text-muted">For all of {t.year}. Nothing inside a 401(k), an IRA or an HSA counts.</p>
    <Fields names={["interestIncome", "dividendIncome", ...(num(p.dividendIncome) > 0 ? ["qualifiedDividends"] : []), "shortGains", "longGains"]} />
    {x.loss + x.carry >= 1 && <p className="pt-2 text-xs text-muted">Losses take {money(x.loss)} off your other income this year{x.carry >= 1 && `, and ${money(x.carry)} carries into next year`}.</p>}
    <h3 className="mt-4 font-semibold">Work and benefits</h3>{rest}
  </Fold>;
  const d = t.itemized, listed = d.salt + d.interest + d.given >= 1 || num(p.charityYearly) > 0, deductions = <Fold id="deductions" title="Deductions" sub={t.itemizes ? `Itemizing saves you ${money(t.itemizeSaves)}` : `The standard one, ${money(t.deduction)}, is best for you`}>
    {num(p.income) + num(p.partnerIncome) > 0 && <Shown name="healthPremiumMonthly" />}<Shown name="propertyTax" /><Fields names={["charityYearly"]} />
    {listed && <div className="mt-2"><Row label="State, local and property tax" sub={d.saltPaid > d.saltCap + 1 ? `Held to the ${money(d.saltCap)} limit` : ""}>{money(d.salt)}</Row>{d.interest >= 1 && <Row label="Mortgage interest">{money(d.interest)}</Row>}{num(p.charityYearly) > 0 && <Row label="Gifts to charity" sub="What's past 0.5% of your income">{money(d.given)}</Row>}<Row label="If you itemize" strong={t.itemizes}>{money(d.total)}</Row><Row label="If you don't" sub={t.giftsOnTop >= 1 || (t.itemizes && num(p.charityYearly) > 0) ? "The standard deduction, plus some of your gifts" : "The standard deduction"} strong={!t.itemizes}>{money(t.itemizes ? t.stdDeduction + Math.min(num(p.charityYearly), p.filingStatus === "mfj" ? 2000 : 1000) : t.deduction)}</Row></div>}
    <p className="pt-2 text-xs text-muted">You take whichever is bigger, and Cairn does it for you.{m.mortgage ? "" : " Mortgage interest is added once your loan is entered."}</p>
  </Fold>;
  const credits = [["child tax credit", t.ctc.credit || 0], ["earned income credit", t.eitc], ["Saver's Credit", t.saversCredit]].filter(([, v]) => v >= 1), names = credits.map(([k]) => k).join(" and ");
  const fine = <div className="space-y-1.5 text-xs text-muted">
    {left.length > 0 && <details><summary className="link w-fit text-xs">What the {t.stateName} estimate leaves out</summary><ul className="mt-1.5 list-disc space-y-1 pl-4">{left.map((n) => <li key={n}>{n}</li>)}</ul></details>}
    <p>Uses {t.year} IRS brackets and {t.stateName || "state"} rules with {t.itemizes ? "itemized deductions" : "the standard deduction"}, for a {optionLabel("filingStatus", p.filingStatus).toLowerCase()} return. Leaves out AMT and the deductions for tips, overtime and car loans.{t.itemizes && " State returns use the standard deduction."} <Edit at="you">Change pay, state or filing status</Edit></p>
  </div>;
  // With no pay, the tax that matters is on what comes out of savings and Social Security.
  if (out) return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={<>About <Why of="draw">{money(m.goal.taxInRetirement.total)}</Why> of income tax a year</>} sub="On withdrawals, Social Security and any pension, in today's dollars"><DrawRows m={m} /></Card>
        <div className="space-y-4"><MoveCard s={s} m={m} />{other}</div>
      </div>
      {fine}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat big why="tax" label={`Tax this year, ${t.year}`} value={money(all)} wait={wait} note={pct(taxedOn(t).amount > 0 ? all / taxedOn(t).amount * 100 : 0, 1) + " of " + taxedOn(t).word} />
        <Stat big why="marginal" label="Tax on your next dollar" value={pct(t.combinedMarginalPct, 1)} wait={wait} note={`Federal${p.stateCode ? " and state" : ""}${t.localPct > 0 ? ", plus local" : ""}`} />
        <Stat big why="takehome" label="Take-home pay" value={money(t.estTakeHomeMonthly)} wait={wait} note="a month" />
        <Stat big why="pretax" label="Saved by going pre-tax" value={money(t.preTaxShelter * t.preTaxSavePct / 100)} wait={wait || (planOut(s) && !(t.preTaxShelter > 0) && "Add what you put in at work")} onWait={need.length ? undefined : () => editAnswer("k401DeferralPct")} tone="good" note={`On ${money(t.preTaxShelter)} set aside`} />
      </div>
      {!need.length && gap && <p className="text-sm text-muted">{gap} <Edit className="!text-sm" at={planOut(s) ? "k401DeferralPct" : partnerOut(s) ? "partnerIncome" : "age"}>Add it</Edit></p>}
      {!need.length && ssUncounted(m) && <p className="text-sm text-muted">{ssUncounted(m)}</p>}
      {local > 0 && !noPay(s) && <p className="text-sm text-muted">No local income tax is counted yet. The average across {t.stateName} is {pct(local, 1)}, about {money(model(patched(s, { "profile.localTaxPct": local })).tax.localTax)} a year on your pay. <Edit className="!text-sm" at="localTaxPct">Enter yours, or 0</Edit></p>}
      {need.length > 0 ? <Missing list={need} /> : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <Card title="Where the tax goes">
              <StackBar parts={rows.map(([name, value], i) => ({ name, value, color: `var(--s${i % 5 + 1})` }))} format={money} />
              <div className="mt-3"><Row label="Pay before tax">{money(t.householdGross)}</Row>{Math.abs(x.total) >= 1 && <Row label={x.total > 0 ? "Investment income" : "Investment losses"}>{money(x.total)}</Row>}{t.healthPremium >= 1 && <Row label="Health insurance">-{money(t.healthPremium)}</Row>}{t.preTaxShelter > 0 && <Row label="Set aside pre-tax">-{money(t.preTaxShelter)}</Row>}<Row label={t.itemizes ? "Itemized deductions" : "Standard deduction"}>-{money(t.deduction + (t.seniorDed || 0))}</Row><Row label="Taxed at federal rates" strong>{money(t.taxableIncome)}</Row>{t.gainsTaxed >= 1 && <Row label="Taxed at the lower rates for gains" sub={`${money(t.gainsTax)} of tax${t.niit >= 1 ? `, and ${money(t.niit)} for the 3.8% investment tax` : ""}`} strong>{money(t.gainsTaxed)}</Row>}{credits.length > 0 && <Row label="Credits" sub={names[0].toUpperCase() + names.slice(1)} tone="good">{money(credits.reduce((a, [, v]) => a + v, 0))}</Row>}{t.saver.match >= 1 && <Row label="Saver's Match" sub="Paid into your retirement account after you file" tone="good">{money(t.saver.match)}</Row>}</div>
            </Card>
            <MoveCard s={s} m={m} />
            {deductions}
            {other}
          </div>
          <div className="space-y-4">
            <Card title="Your federal brackets" sub="Each slice of income is taxed at its own rate. Only the last dollars pay the top one."><BracketBar tax={t} /></Card>
            <RothCard s={s} />
            {(m.totals.brokerageVal > 0 || x.long + x.short >= 1) && <SellCard m={m} />}
            {C.tradIraHousehold(p) > 0 && <RoomFold s={s} />}
          </div>
        </div>
      )}
      {fine}
    </div>
  );
}

function RothCard({ s }) {
  const r = rothOrPreTax(s);
  if (!r || missing(s, "retirement").length) return null;
  const say = { "pre-tax": "Pre-tax likely comes out ahead.", Roth: "Roth likely comes out ahead.", even: "It's about even. Many people split between the two." }[r.pick];
  return (
    <Card title="Roth or pre-tax?" sub="Skip tax now, or skip it later">
      <p className="mb-2 font-medium">{say}</p>
      <Row label="Tax you'd skip now" sub="On each pre-tax dollar">{pct(r.now, 1)}</Row>
      <Row label="Tax you'd pay later" sub={`On each dollar withdrawn, retiring in ${r.place}${r.more ? ". It's above your bracket, since each one also gets more of your Social Security or gains taxed" : ""}`}>{pct(r.later, 1)}</Row>
      <Row label="$1,000 of pay, saved pre-tax">{money(r.pre)}</Row><Row label="$1,000 of pay, saved as Roth">{money(r.roth)}</Row>
      <p className="pt-2 text-xs text-muted">What you could spend after tax in {r.years} years, in today's dollars. Uses today's brackets both times. Roth money also has no required withdrawals.</p>
    </Card>
  );
}

/* The same gain sold either side of a year. */
function SellCard({ m }) {
  const x = saleTax(m), saved = x.short - x.long;
  return (
    <Card title="If you sell investments" sub={x.whole ? `Income tax on the ${money(x.gain)} your brokerage account has gained` : `Income tax on a ${money(x.amount)} gain in a brokerage account`}>
      <Row label="Held a year or less" sub="Taxed like pay">{money(x.short)}</Row><Row label="Held longer than a year" sub="Taxed at the lower long-term rates" tone="good">{money(x.long)}</Row>
      <p className="pt-2 text-xs text-muted">{saved >= 1 ? `Waiting past a year saves ${money(saved)}. ` : ""}{x.room >= 500 ? `You could take about ${money(x.room)} more in long-term gains this year and pay no federal tax on them. ` : ""}{x.known ? "" : <>Cairn doesn't know what you paid, so this isn't your own gain. <Edit at="brokeragePaid">Add it</Edit></>}</p>
    </Card>
  );
}

function MoveCard({ s, m }) {
  const p = s.profile, [to, setTo] = useState(p.stateCode === "TX" ? "FL" : "TX");
  const b = useMemo(() => model(patched(s, { "profile.stateCode": to, "profile.localTaxPct": 0, "profile.retireStateCode": "" })), [s, to]), a = m, ready = !missing(s, "retirement").length;
  const now = a.tax.estStateTax + a.tax.localTax, then = b.tax.estStateTax + b.tax.localTax, later = (x) => (x.goal.lateDetail || x.goal.taxInRetirement || {}).state || 0, idle = noPay(s), [x0, y0] = idle ? [later(a), later(b)] : [a.tax.totalIncomeTax, b.tax.totalIncomeTax];   // federal tax moves too when state tax is itemized
  const rows = idle ? [] : [["State and local tax a year", money(now), money(then)], ["Take-home pay a month", money(a.tax.estTakeHomeMonthly), money(b.tax.estTakeHomeMonthly)]];
  const more = idle ? 0 : b.tax.fedTax - a.tax.fedTax, fed = Math.abs(more) < 1 ? "" : `, counting ${money(Math.abs(more))} ${more > 0 ? "more" : "less"} federal tax because you'd have ${more > 0 ? "less" : "more"} state tax to deduct`;
  if (ready) rows.push([idle ? "State tax a year" : "State tax a year, once retired", money(later(a)), money(later(b))], ["Odds your money lasts", oddsPct(a.mc.successRatePct), oddsPct(b.mc.successRatePct)]);
  return (
    <Card title="What if you moved?" right={<Select label="Compare with" value={to} options={C.STATE_OPTIONS} onChange={setTo} />}>
      <table className="w-full">
        <thead><tr className="text-right text-xs text-muted"><td /><th scope="col" className="pb-1 font-normal">{a.tax.stateName}</th><th scope="col" className="pb-1 pl-5 font-normal">{b.tax.stateName}</th></tr></thead>
        <tbody>{rows.map(([k, x, y]) => <tr key={k} className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal text-muted">{k}</th><td className="py-1.5 text-right font-medium">{x}</td><td className="py-1.5 pl-5 text-right font-semibold">{y}</td></tr>)}</tbody>
      </table>
      <p className="pt-2 text-xs text-muted">{Math.abs(x0 - y0) < 1 ? "No difference in income tax." : y0 < x0 ? `Saves ${money(x0 - y0)} a year in income tax${fed}.` : `Costs ${money(y0 - x0)} a year more in income tax${fed}.`} Property tax, sales tax and rent can matter more.</p>
    </Card>
  );
}

function RoomFold({ s }) {
  const r = rothRoom(s);
  return (
    <Fold title="Room to convert to Roth this year" sub={`You have ${money(r.convertible)} in pre-tax IRAs`}>
      {r.rows.length ? r.rows.map((x) => <Row key={x.rate} label={`Fill the ${Math.round(x.rate)}% bracket`} sub={`Convert up to ${money(Math.min(x.amount, r.convertible))}`}>{x.amount <= r.convertible ? money(x.cost) + " tax" : "Your whole balance fits"}</Row>) : <p className="text-sm text-muted">No room below the 24% bracket this year.</p>}
      <p className="pt-2 text-xs text-muted">Converting moves pre-tax money to a Roth IRA. You owe income tax on it now, and it comes out tax-free later. Low-income years usually have the most room.</p>
    </Fold>
  );
}
