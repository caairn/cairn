/* The paycheck helper, inside any Plan step that's done through payroll. The sums are in core/paycheck.js. */
import { useState } from "react";
import { C, num, money, pct, plural } from "../core/engine.js";
import { openModal } from "../core/ui.js";
import { paycheck, checksLeft } from "../core/paycheck.js";
import { Input, Link, NumberBox } from "../ui/kit.jsx";

const exact = (v) => C.fmtMoney(v, v % 1 ? 2 : 0);
const Line = ({ label, sub, children }) => <div className="flex items-baseline justify-between gap-4 py-1 text-[13px]"><span>{label}{sub && <span className="block text-xs text-muted">{sub}</span>}</span><span className="shrink-0 text-right">{children}</span></div>;

export function Paycheck({ s, patch }) {
  const [rest, setRest] = useState(null), c = paycheck(s, patch, rest && { ...rest, left: rest.left ?? checksLeft(num(s.profile[paycheck(s, patch).field])) });
  const today = new Date().getFullYear(), left = checksLeft(c.every || 26), whose = c.theirs ? "their" : "your", roth = c.roth > 0 && c.roth < 1;
  const fromTo = ([from, to]) => { const [a, b] = [from, to].map((v) => exact(Math.round(v * 100) / 100)); return <>{a !== b && <><span className="text-muted">{a}</span> to </>}<strong className="font-semibold">{b}</strong></>; };
  const late = c.year < today ? `These are ${c.year}'s limits.` : c.year === today && c.filling && left <= 2 && C.TAX_YEARS.includes(today + 1) ? `${c.year} is almost over. For January, use next year's limit.` : "";
  return (
    <div className="rounded-xl bg-soft p-3">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h4 className="text-xs font-medium text-accent">Enter on {whose} payroll site</h4>
          <div className="text-xl font-semibold">{c.pct ? pct(c.enter, 1) + " of pay" : c.every ? exact(c.enter) + " a paycheck" : money(c.enter) + " a year"}{c.roth === 1 ? ", as Roth" : ""}</div>
          {roth && <p className="text-xs text-muted">Split it {pct(c.enter * (1 - c.roth), 2)} pre-tax and {pct(c.enter * c.roth, 2)} Roth.</p>}
          {c.whole > 0 && <p className="text-xs text-muted">Whole numbers only? {c.filling ? `Enter ${c.whole}%, so it lasts all year.` : `Enter ${c.whole}%.`}</p>}
        </div>
        <label className="text-xs text-muted">How often {c.theirs ? "they're" : "you're"} paid<span className="mt-0.5 block text-ink"><Input name={c.field} /></span></label>
      </div>
      {c.every ? <div className="mt-2 border-t border-line pt-1.5">
        <h5 className="text-xs text-muted">Each paycheck</h5>
        <Line label={`Into ${whose} ${c.name}`} sub={c.pct && "If the site asks for dollars, enter this"}>{fromTo([c.from, c.to])}</Line>
        {c.match[1] > 0 && <Line label={`${c.theirs ? "Their" : "Your"} employer adds`}>{fromTo(c.match)}</Line>}
        <Line label="Take-home pay" sub={c.home < 0 && "Lower tax covers part of it"}>about <strong className="font-semibold">{money(Math.abs(c.home))} {c.home < 0 ? "less" : "more"}</strong></Line>
      </div> : <p className="mt-2 border-t border-line pt-2 text-[13px]">Choose how often {c.theirs ? "they're" : "you're"} paid to see what changes on each check.</p>}
      {c.rothCatchUp > 0 && <p className="mt-1 text-xs text-muted">At your pay, the last {money(c.rothCatchUp)} is catch-up money and has to go in as Roth.</p>}
      {c.key === "hsaAnnualContrib" && <p className="mt-1 text-xs text-muted">If your employer puts money in your HSA, enter less: the {money(c.limit)} limit covers both.</p>}
      {c.every > 0 && c.filling && c.year === today && left > 0 && (rest ? <div className="mt-2 flex flex-wrap items-end gap-3 border-t border-line pt-2 text-xs text-muted">
        <label>Put in so far in {c.year}<br /><NumberBox live label="Put in so far this year" className="mt-0.5 w-28 text-ink" value={rest.soFar} blank={!num(rest.soFar)} placeholder="0" onChange={(soFar) => setRest({ ...rest, soFar })} /></label>
        <label>Paychecks left<br /><NumberBox live label="Paychecks left this year" kind="int" max={c.every} className="mt-0.5 w-20 text-ink" value={rest.left ?? left} onChange={(v) => setRest({ ...rest, left: v })} /></label>
        <Link className="pb-2.5" onClick={() => setRest(null)}>Use a full year</Link>
        {c.short && <p className="w-full text-warn">There isn't enough pay left in {plural(rest.left ?? left, "check")} to reach the limit.</p>}
      </div> : <Link className="mt-2" onClick={() => setRest({ soFar: 0, left: null })}>Starting partway through {c.year}?</Link>)}
      {late && <p className="mt-2 text-xs"><strong className="font-semibold">{late}</strong> <Link onClick={() => openModal("settings")}>Change the tax year</Link></p>}
      {c.every > 0 && <p className="mt-2 text-xs text-muted">An estimate. It spreads any bonus and the year's tax evenly, so a real pay stub will differ a little.</p>}
    </div>
  );
}
