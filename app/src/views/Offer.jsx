/* A job offer beside today's job. What's typed here is kept, but changes no other number until "I took it". */
import { C, num, money, oddsPct, pct } from "../core/engine.js";
import { edit, known as said } from "../core/store.js";
import { toast, go } from "../core/ui.js";
import { FIELDS } from "../core/fields.js";
import { compareOffer, offerBlanks, offerNeeds, offerReady, offerPlan, offerMatch, planFor, premiumNow, premiumSaid, takeOffer } from "../core/offer.js";
import { Ask, Btn, Control, Fields, Fold, Link, NumberBox, cx } from "../ui/kit.jsx";
import { PlanPicker } from "./PlanParts.jsx";

const signed = (v) => (v > 0 ? "+" : v < 0 ? "-" : "") + money(Math.abs(v));

export function OfferCard({ s, lit }) {
  const o = s.offer || {}, need = offerNeeds(s), m = o.match || {};
  // An emptied box goes back to not entered.
  const lay = (x, k, v, emptied) => { const y = { ...x, [k]: v }; if (emptied) delete y[k]; return y; };
  const put = (k, v, emptied) => edit((d) => { d.offer = lay(d.offer, k, v, emptied); }, "Job offer", "offer" + k), rule = (k, v, emptied) => edit((d) => { d.offer = { ...d.offer, match: lay((d.offer || {}).match, k, v, emptied) }; }, "Job offer", "offer" + k);
  const now = (v) => edit((d) => { d.profile.healthPremiumMonthly = v; if (d.offer) delete d.offer.premiumNow; }, "Health insurance from your pay", "profile.healthPremiumMonthly");
  const box = (k, label, sub) => <Ask label={label} sub={sub}><NumberBox live label={label} value={o[k]} blank={!num(o[k])} placeholder="0" onChange={(v, emptied) => put(k, v, emptied)} /></Ask>;
  const type = offerPlan(o), known = num(m.k401Match2RatePct) > 0 || num(m.k401MatchInDollars) > 0 || num(m.k401MatchMaxDollars) > 0;
  return (
    <Fold id="offer" title="A job offer" sub="What it's worth after tax, next to your job now" open={lit || undefined}>
      {need.length > 0 ? <><p className="text-sm text-muted">First, your job now.</p><Fields names={need} /></> : <>
        <div className="grid gap-x-8 md:grid-cols-2">
          <div>
            {box("pay", "Salary offered", "A year, before tax")}
            {box("bonus", "Bonus a year", "What you'd expect, not the most you could get")}
            {box("stock", "Stock a year", "The part that becomes yours each year")}
            <Ask label={FIELDS.stateCode.label.replace("you live", "you'd live")}><Control live name="stateCode" says="State you'd live in" value={o.stateCode || s.profile.stateCode} onChange={(v) => put("stateCode", v)} /></Ask>
            {box("costs", "Extra costs a month", "Commute, parking, higher rent")}
          </div>
          <div>
            <div className="border-b border-line py-2.5"><div className="mb-1.5 font-medium">New employer</div><PlanPicker s={s} name={o.employer || ""} onName={(q) => put("employer", q)} onPick={(plan) => edit((d) => { d.offer = { ...d.offer, ...planFor(plan) }; }, "Job offer")} /></div>
            <Ask label="Plan at work"><Control live name="planType" says="Their plan at work" value={type} onChange={(v) => put("planType", v)} /></Ask>
            {type !== "none" && <>
              {type !== "sep" && (known ? <Ask label="Their match" sub={C.matchText(offerMatch(o))}><Link onClick={() => put("match", {})}>Enter it myself</Link></Ask>
                : <><Ask label="Their match" sub={FIELDS.k401MatchRatePct.sub}><Control live name="k401MatchRatePct" says="Their match" value={m.k401MatchRatePct} zero={"k401MatchRatePct" in m} onChange={(v, emptied) => rule("k401MatchRatePct", v, emptied)} /></Ask><Ask label="Match limit" sub={FIELDS.k401MatchCapPct.sub}><Control live name="k401MatchCapPct" says="Their match limit" value={m.k401MatchCapPct} onChange={(v, emptied) => rule("k401MatchCapPct", v, emptied)} /></Ask></>)}
              <Ask label="Automatic money from them" sub="Percent of pay, whether or not you put in"><Control live name="profitSharingPct" says="Automatic money from them" value={m.profitSharingPct} onChange={(v, emptied) => rule("profitSharingPct", v, emptied)} /></Ask>
            </>}
            <Ask label="Health premiums a month" sub="Taken from your check"><span className="flex gap-2">{[["Now", premiumNow(s), premiumSaid(s), now], ["There", o.premium, "premium" in o, (v, emptied) => put("premium", v, emptied)]].map(([t, v, known, change]) => <label key={t} className="flex flex-col gap-0.5 text-xs text-muted">{t}<NumberBox live label={"Health premiums " + t.toLowerCase()} className="w-28" value={v} blank={!known} placeholder={t === "There" ? String(premiumNow(s)) : "0"} onChange={change} /></label>)}</span></Ask>
          </div>
          <div>{box("sign", "Signing bonus", "Paid once")}</div>
          <div>{box("left", "Money you'd leave behind", "Match, stock or a bonus that isn't yours yet")}</div>
        </div>
        {offerReady(o) ? <Result s={s} o={o} /> : <p className="pt-3 text-xs text-muted">Enter the salary to compare. None of your own numbers change.</p>}
      </>}
    </Fold>
  );
}

function Result({ s, o }) {
  const r = compareOffer(s), blanks = offerBlanks(s), { now, offer, once, odds, raise } = r, better = r.by > 0;
  const rows = [["Salary and bonus", (x) => x.base], ["Stock", (x) => x.stock], ["Other household income", (x) => x.others], ["Health premiums", (x) => -x.premium], ["Tax", (x) => -x.tax], ["Into your plan and other accounts", (x) => -x.saved], ["Take-home pay a year", (x) => x.home, true],
    ["What you put away", (x) => x.saved], ["Money from the employer", (x) => x.employer], ["Extra costs", (x) => -x.costs], ["Worth to you each year", (x) => x.year, true]].filter(([, f, strong]) => strong || f(now) || f(offer));
  const cell = "py-1.5 pl-2 text-right align-top";
  const had = num(s.profile.k401Balance) > 0, take = () => { edit(takeOffer, "Take the job offer"); toast(["Your numbers now use the new job.", num(s.profile.raisePay) > 0 && "The raise from your old job is gone.", had && "Your old plan's balance is under Old 401(k)s.", num(o.stock) > 0 && "Stock isn't in your pay. Add shares on Accounts as you get them."].filter(Boolean).join(" "), true); go("overview"); };
  return (
    <div className="mt-4 rounded-xl bg-surface p-3 sm:p-4" role="status">
      <p className="text-[15px] font-semibold">{Math.abs(r.by) < 1 ? "The offer is worth the same as your job now." : <>The offer is worth <span className={better ? "text-accent" : "text-danger"}>{money(Math.abs(r.by))} a year {better ? "more" : "less"}</span> than your job now, after tax.</>}</p>
      <p className="text-sm text-muted">{r.even === null ? "No salary would make up for the difference." : <>The two are even at a salary of <strong className="font-semibold text-ink">{money(r.even)}</strong>, with everything else in the offer the same.</>}</p>
      {blanks.map((x) => <p key={x} className="mt-1.5 text-sm text-warn">{x}</p>)}
      <table className="mt-3 w-full text-[13px]"><thead className="text-xs text-muted"><tr><th className="text-left font-normal">A year</th><th className="pl-2 text-right font-normal">Now</th><th className="pl-2 text-right font-normal">Offer</th><th className="pl-2 text-right font-normal">Change</th></tr></thead>
        <tbody>
          {rows.map(([label, f, strong]) => { const by = f(offer) - f(now); return <tr key={label} className={cx("border-t border-line", strong && "font-semibold")}><td className="py-1.5">{label}</td><td className={cell}>{money(f(now))}</td><td className={cell}>{money(f(offer))}</td><td className={cx(cell, strong && by > 0 && "text-accent", strong && by < 0 && "text-danger")}>{by ? signed(by) : "–"}</td></tr>; })}
          <tr className="border-t border-line"><td className="py-1.5">Take-home pay a month</td><td className={cell}>{money(now.home / 12)}</td><td className={cell}>{money(offer.home / 12)}</td><td className={cell}>{signed(Math.round(offer.home / 12) - Math.round(now.home / 12)) || "–"}</td></tr>
          {odds && <tr className="border-t border-line"><td className="py-1.5">Odds your money lasts</td><td className={cell}>{oddsPct(odds[0])}</td><td className={cell}>{oddsPct(odds[1])}</td><td className={cell}>{Math.round(odds[1]) === Math.round(odds[0]) ? "–" : signed(Math.round(odds[1]) - Math.round(odds[0])).replace("$", "") + " points"}</td></tr>}
        </tbody></table>
      {raise && <p className="mt-3 text-sm">The yearly figures use your pay today, not the raise to {money(raise.pay)} you entered for {raise.year}. {odds && "The odds for your job now count that raise. "}Taking the offer removes it.</p>}
      {once && <p className="mt-3 text-sm"><strong className="font-semibold">First year only: {signed(Math.round(once.net))}.</strong> <span className="text-muted">{once.sign > 0 && `The ${money(once.sign)} signing bonus leaves about ${money(once.signNet)} after tax. `}{once.left > 0 && `You'd leave ${money(once.left)} behind.`}</span></p>}
      {r.gap >= 1 && <p className="mt-2 text-sm">Putting in {pct(r.fullPct, 1)} of pay there would add {money(r.gap)} a year of match.</p>}
      <p className="mt-2 text-xs text-muted">Both use this year's tax rules and the share of pay you put in now. Pre-tax savings and match are counted before the tax you'll owe when you take them out. The odds count what goes into your plans, not extra take-home pay.{r.moved ? " A local income tax in the new state isn't counted." : ""} Time off, hours, vesting, job security and how much you'd like it are yours to weigh.</p>
      <div className="mt-3 flex flex-wrap gap-2"><Btn small kind="soft" onClick={take}>I took it: use these numbers</Btn><Btn small onClick={() => edit((d) => { delete d.offer; }, "Clear the offer")}>Clear the offer</Btn></div>
    </div>
  );
}
