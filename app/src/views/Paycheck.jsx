/* The paycheck helper, inside any Plan step that's done through payroll. The sums are in core/paycheck.js. */
import { useState } from "react";
import { C, num, money, pct, plural } from "../core/engine.js";
import { openModal } from "../core/ui.js";
import { paycheck, checksLeft } from "../core/paycheck.js";
import { Boxes, Cell, Field, Fig, Figs, Fold, H, Link, N, NumberBox, P, Rows } from "../ui/kit.jsx";

const exact = (v) => C.fmtMoney(v, v % 1 ? 2 : 0);
/* Late in the year, the limits are about to change. */
const lateIn = (c) => { const today = new Date().getFullYear(); return c.year < today ? `These are ${c.year}'s limits.` : c.year === today && c.filling && checksLeft(c.every || 26) <= 2 && C.TAX_YEARS.includes(today + 1) ? `${c.year} is almost over. For January, use next year's limit.` : ""; };
export const YearEnd = ({ s, patch }) => { const late = lateIn(paycheck(s, patch)); return late && <P size="c"><strong>{late}</strong> <Link onClick={() => openModal("settings")}>Change the tax year</Link></P>; };
/* part: inside a step that has a heading of its own, says what to set and says when the year is nearly over. What to type is a figure there
   when the step can't have said it: dollars a paycheck, or a percent for only the rest of this year. */
export function Paycheck({ s, patch, part }) {
  const [rest, setRest] = useState(null), c = paycheck(s, patch, rest && { ...rest, left: rest.left ?? checksLeft(num(s.profile[paycheck(s, patch).field])) });
  const today = new Date().getFullYear(), left = checksLeft(c.every || 26), whose = c.theirs ? "their" : "your", roth = c.roth > 0 && c.roth < 1;
  const near = (v) => exact(Math.round(v * 100) / 100), same = near(c.from) === near(c.to);
  return <>
    {part ? <h2 className="h3">On {c.theirs ? "their" : "your"} paycheck</h2> : <H>Set {whose} {c.name} to <N>{c.pct ? pct(c.enter, 1) : c.every ? exact(c.enter) + " a paycheck" : money(c.enter) + " a year"}</N>{c.roth === 1 ? ", as Roth," : ""} on {whose} payroll site</H>}
    <Boxes className={part ? "" : "mt-7"}><Field name={c.field} /></Boxes>
    {c.every > 0 ? <Figs>
      {part && !c.pct && <Fig label={`Into ${whose} ${c.name} each paycheck`} note={same || c.from < 0.005 ? "" : `${near(c.from)} now`}><strong>{near(c.enter)}</strong></Fig>}
      {part && c.pct && rest && <Fig label={`Share of pay for the rest of ${c.year}`}><strong>{pct(c.enter, 1)}</strong></Fig>}
      {c.pct && <Fig label="If it asks for dollars, a paycheck" note={same ? "" : `${near(c.from)} now`}><strong>{near(c.to)}</strong></Fig>}
      <Fig label={`${c.home < 0 ? "Less" : "More"} to take home each time`}><strong>{money(Math.abs(c.home))}</strong></Fig>
      {c.match[1] > 0 && <Fig label={`From ${whose} employer each time`} note={near(c.match[0]) !== near(c.match[1]) ? `${near(c.match[0])} now` : ""}><strong>{near(c.match[1])}</strong></Fig>}
    </Figs> : <P size="c">Choose one to see what changes on each check.</P>}
    {(roth || c.whole > 0) && <P size="c">{roth && `Split it ${pct(c.enter * (1 - c.roth), 2)} pre-tax and ${pct(c.enter * c.roth, 2)} Roth. `}{c.whole > 0 && `If it only takes whole numbers, enter ${c.whole}%.`}</P>}
    {c.rothCatchUp > 0 && <P size="c">At your pay, the last {money(c.rothCatchUp)} is catch-up money and has to go in as Roth.</P>}
    {c.key === "hsaAnnualContrib" && <P size="c">Enter less if your employer puts money in too, since the {money(c.limit)} limit covers both.</P>}
    {c.every > 0 && c.filling && c.year === today && left > 0 && <Rows><Fold label={`Starting partway through ${c.year}?`} open={!!rest} onToggle={(open) => setRest((x) => (open ? x || { soFar: 0, left: null } : null))}>{rest && <><Boxes><Cell label={`Put in so far in ${c.year}`}><NumberBox live label="Put in so far this year" value={rest.soFar} blank={!num(rest.soFar)} placeholder="0" onChange={(soFar) => setRest({ ...rest, soFar })} /></Cell><Cell label="Paychecks left"><NumberBox live label="Paychecks left this year" kind="int" max={c.every} value={rest.left ?? left} onChange={(v) => setRest({ ...rest, left: v })} /></Cell></Boxes><p className="d">Fold this up again to count a full year.{c.short && <span className="block text-warn">There isn't enough pay left in {plural(rest.left ?? left, "check")} to reach the limit.</span>}</p></>}</Fold></Rows>}
    {!part && <YearEnd s={s} patch={patch} />}
    {c.every > 0 && <P size="d">Your real pay stub will differ a little.</P>}
  </>;
}
