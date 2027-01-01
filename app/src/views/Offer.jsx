/* A job offer beside today's job. What's typed here is kept, but changes no other number until "I took it". */
import { useEffect, useRef, useState } from "react";
import { C, num, money, oddsPct, pct } from "../core/engine.js";
import { edit } from "../core/store.js";
import { FIELDS } from "../core/fields.js";
import { toast, go } from "../core/ui.js";
import { compareOffer, offerBlanks, offerNeeds, offerReady, offerPlan, offerMatch, matchSaid, planFor, premiumNow, premiumSaid, takeOffer } from "../core/offer.js";
import { Acts, Boxes, Btn, Cell, Control, Fields, Fig, Figs, Fold, H, Link, N, NumberBox, P, Rows, Sub, Sums } from "../ui/kit.jsx";
import { PlanPicker } from "./PlanParts.jsx";

const signed = (v) => (v > 0 ? "+" : v < 0 ? "-" : "") + money(Math.abs(v));

export function Offer({ s }) {
  const o = s.offer || {}, need = offerNeeds(s), m = o.match || {}, [rows, setRows] = useState({}), next = useRef("");
  // A warning about a box opens the row it's in and puts the cursor there.
  const fill = (label) => { next.current = label; setRows((x) => ({ ...x, [/premium/.test(label) ? "more" : "plan"]: true })); }, row = (k) => ({ open: !!rows[k], onToggle: (open) => setRows((x) => ({ ...x, [k]: open })) });
  useEffect(() => { const el = next.current && document.querySelector(`#offer [aria-label="${next.current}"]`); next.current = ""; if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: "center" }); } });
  // An emptied box goes back to not entered.
  const lay = (x, k, v, emptied) => { const y = { ...x, [k]: v }; if (emptied) delete y[k]; return y; };
  const put = (k, v, emptied) => edit((d) => { d.offer = lay(d.offer, k, v, emptied); }, "Job offer", "offer" + k), rule = (k, v, emptied) => edit((d) => { d.offer = { ...d.offer, match: lay((d.offer || {}).match, k, v, emptied) }; }, "Job offer", "offer" + k);
  const now = (v) => edit((d) => { d.profile.healthPremiumMonthly = v; if (d.offer) delete d.offer.premiumNow; }, "Health insurance from your pay", "profile.healthPremiumMonthly");
  const box = (k, label, text, unit, note) => <Cell label={text} unit={unit} note={note}><NumberBox live label={label} value={o[k]} blank={!num(o[k])} placeholder={k === "pay" ? "" : "0"} onChange={(v, emptied) => put(k, v, emptied)} /></Cell>;
  const type = offerPlan(o), known = num(m.k401Match2RatePct) > 0 || num(m.k401MatchInDollars) > 0 || num(m.k401MatchMaxDollars) > 0;
  if (need.length) return <Sub id="offer" back="your steps" tab="plan" title="First, your job now."><Boxes className="mt-7" foot><Fields names={need} /></Boxes></Sub>;
  const prem = (label, text, v, there, change) => <Cell label={text} unit="a month"><NumberBox live label={label} value={v} blank={!there} placeholder={/there/.test(label) ? String(premiumNow(s)) : "0"} onChange={change} /></Cell>;
  // What's in the second row, so it says so while it's shut.
  const filled = [num(o.stock) > 0 && `${money(o.stock)} of stock`, num(o.sign) > 0 && `${money(o.sign)} to sign`, num(o.left) > 0 && `${money(o.left)} left behind`, num(o.costs) > 0 && `${money(o.costs)} a month in costs`, "premium" in o && `${money(o.premium)} a month for health insurance`].filter(Boolean).join(", ");
  return (
    <Sub id="offer" back="your steps" tab="plan">
      {offerReady(o) ? <Result s={s} o={o} fill={fill} /> : <H>What's the offer worth?</H>}
      <Boxes className="mt-7" foot>
        {box("pay", "Salary offered", "Salary", "a year")}{box("bonus", "Bonus a year", "Bonus you'd expect", "a year", "Not the most you could get")}
        <Cell label="Employer"><PlanPicker s={s} name={o.employer || ""} onName={(q) => put("employer", q)} onPick={(plan) => edit((d) => { d.offer = { ...d.offer, ...planFor(plan) }; }, "Job offer")} /></Cell>
        <Cell label="State you'd live in"><Control live name="stateCode" says="State you'd live in" value={o.stateCode || s.profile.stateCode} onChange={(v) => put("stateCode", v)} /></Cell>
      </Boxes>
      <Rows>
        <Fold {...row("plan")} label={type === "none" ? "No plan at work there" : type === "sep" ? "Their plan" : matchSaid(o) ? `Their match: ${C.matchText(offerMatch(o)).toLowerCase()}` : "Their plan and match"}><Boxes foot>
          <Cell label="Plan at work"><Control live name="planType" says="Their plan at work" value={type} onChange={(v) => put("planType", v)} /></Cell>
        {type !== "none" && <>
          {type !== "sep" && !known && <><Cell label="They match" unit="of what you put in" note={FIELDS.k401MatchRatePct.sub}><Control live name="k401MatchRatePct" says="Their match" value={m.k401MatchRatePct} zero={"k401MatchRatePct" in m} onChange={(v, emptied) => rule("k401MatchRatePct", v, emptied)} /></Cell><Cell label="Match limit" unit="of pay" note={FIELDS.k401MatchCapPct.sub}><Control live name="k401MatchCapPct" says="Their match limit" value={m.k401MatchCapPct} onChange={(v, emptied) => rule("k401MatchCapPct", v, emptied)} /></Cell></>}
          <Cell label="Automatic money" unit="of pay" note="Percent of pay, whether or not you put in"><Control live name="profitSharingPct" says="Automatic money from them" value={m.profitSharingPct} onChange={(v, emptied) => rule("profitSharingPct", v, emptied)} /></Cell>
        </>}
        </Boxes>
        {type !== "none" && type !== "sep" && known && <p className="c mt-4">Their match: <strong>{C.matchText(offerMatch(o)).toLowerCase()}</strong> <Link className="ml-3" onClick={() => put("match", {})}>Enter it myself</Link></p>}</Fold>
        <Fold {...row("more")} label="Stock, signing bonus, health premiums and costs" sub={filled}><Boxes foot>
          {box("stock", "Stock a year", "Stock that becomes yours", "a year", "The part that vests each year")}{box("sign", "Signing bonus", "Signing bonus")}{box("left", "Money you'd leave behind", "Money you'd leave behind", "", "Match, stock or a bonus that isn't yours yet")}{box("costs", "Extra costs a month", "Extra costs", "a month", "Commute, parking, higher rent")}
        {prem("Health premiums now", "Health premiums now", premiumNow(s), premiumSaid(s), now)}{prem("Health premiums there", "Health premiums there", o.premium, "premium" in o, (v, emptied) => put("premium", v, emptied))}
        </Boxes></Fold>
      </Rows>
      {!offerReady(o) && <P size="d">Enter the salary to compare. None of your own numbers change.</P>}
    </Sub>
  );
}

function Result({ s, o, fill }) {
  const r = compareOffer(s), blanks = offerBlanks(s), { now, offer, once, odds, raise } = r, better = r.by > 0;
  const by = (f) => f(offer) - f(now), sums = [["Pay and bonus", (x) => x.base], ["Stock", (x) => x.stock], ["Money from the employer", (x) => x.employer], ["Health premiums", (x) => -x.premium], ["Tax", (x) => -x.tax], ["Extra costs", (x) => -x.costs]].map(([label, f]) => ({ label, v: by(f) })).filter((x) => Math.round(x.v)), one = Math.round(offer.home / 12) - Math.round(now.home / 12);
  const had = num(s.profile.k401Balance) > 0, take = () => { edit(takeOffer, "Take the job offer"); toast(["Your numbers now use the new job.", num(s.profile.raisePay) > 0 && "The raise from your old job is gone.", had && "Your old plan's balance is under Old 401(k)s.", num(o.stock) > 0 && "Stock isn't in your pay. Add shares on Accounts as you get them."].filter(Boolean).join(" "), true); go("overview"); };
  return (
    <div role="status">
      <H>{Math.abs(r.by) < 1 ? "The offer is worth the same as your job now." : <>The offer is worth <N>{money(Math.abs(r.by))}</N> a year {better ? "more" : "less"} than your job now.</>}</H>
      <P size="d">After tax.</P>
      {blanks.map(([say, box]) => <P key={say} size="c" className="text-warn">{say}{box && <> <Link onClick={() => fill(box)}>Fill it in</Link></>}</P>)}
      <Figs>
        <Fig label="Salary where they're even" note={r.even === null ? "No salary makes up the difference" : "With the rest of the offer the same"}><strong>{r.even === null ? "–" : money(r.even)}</strong></Fig>
        <Fig label="Take-home pay a month" note={one ? `${money(Math.abs(one))} ${one > 0 ? "more" : "less"} than now` : "Same as now"}><strong>{money(offer.home / 12)}</strong></Fig>
        {odds && <Fig label="Odds your money lasts" note={Math.round(odds[1]) === Math.round(odds[0]) ? "Same as now" : `${oddsPct(odds[0])} now`}><strong>{oddsPct(odds[1])}</strong></Fig>}
        <Fig label="Put away a year" note={Math.round(offer.saved - now.saved) ? `${money(now.saved)} now` : "Same as now"}><strong>{money(offer.saved)}</strong></Fig>
      </Figs>
      {sums.length > 0 && <><h2 className="h3">What moves it, a year</h2><Sums rows={sums} total={r.by} totalLabel={better ? "More a year" : "Less a year"} /></>}
      {raise && <P size="d">The yearly figures use your pay today, not the raise to {money(raise.pay)} you entered for {raise.year}. {odds && "The odds for your job now count that raise. "}Taking the offer removes it.</P>}
      {once && <P size="c"><strong>First year only: {signed(Math.round(once.net))}.</strong> {once.sign > 0 && `The ${money(once.sign)} signing bonus leaves about ${money(once.signNet)} after tax. `}{once.left > 0 && `You'd leave ${money(once.left)} behind.`}</P>}
      {r.gap >= 1 && <P size="c">Putting in {pct(r.fullPct, 1)} of pay there would add {money(r.gap)} a year of match.</P>}
      <Acts><Btn kind="primary" onClick={take}>I took it: use these numbers</Btn><Btn onClick={() => edit((d) => { delete d.offer; }, "Clear the offer")}>Clear the offer</Btn></Acts>
      <P size="d" className="mb-10">Both use this year's tax rules and the share of pay you put in now. Pre-tax savings and match are counted before the tax you'll owe when you take them out. The odds count what goes into your plans, not extra take-home pay.{r.moved ? " A local income tax in the new state isn't counted." : ""} Time off, vesting and job security are yours to weigh.</P>
    </div>
  );
}
