/* What's still blank, said once on Overview and pointing at the one form that asks for it (views/Setup.jsx). Other pages say what a
   result is waiting for and open the same form, so none of them grows boxes of its own. */
import { edit, getState } from "../core/store.js";
import { editAnswer } from "../core/ui.js";
import { inWords, started } from "../core/fields.js";
import { join, unfinished } from "../core/ask.js";
import { Acts, Btn, Link, P } from "../ui/kit.jsx";

/* An "and" inside one of them would run into the one that ends the list, so that list gets a comma before its last. */
const listed = (list) => (list.length > 1 && list.some((x) => x.includes(" and ")) ? `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}` : join(list));
const few = (list) => listed(list.length > 4 ? [...list.slice(0, 3).map((x) => x.what), `${list.length - 3} more things`] : list.map((x) => x.what)), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/* What a result waits for, in a few words: "your age, pay and spending". most: how many are named before "2 more", which is never "1 more". */
const SHORT = { age: "age", income: "pay", stateCode: "state", cash: "cash balance", essentialMonthly: "spending", totalMonthly: "spending", planType: "plan at work", k401Balance: "plan at work", k401DeferralPct: "plan at work", retireAge: "retirement age", goalAnnualSpend: "retirement spending", ssBenefitAt67: "Social Security", partnerRetireAge: "partner's retirement age" };
export const needed = (keys, most = 9) => {
  const all = [...new Set(keys.map((k) => SHORT[k] || inWords(k, getState().profile).replace(/^your /, "")))];
  return "your " + join(all.length > most + 1 ? [...all.slice(0, most), `${all.length - most} more`] : all);
};
/* Whether the card below asks for attention on Overview. */
export const pressing = (s) => unfinished(s).core.length > 0 && !(s.asked || {}).setup;
/* Before anything is entered there's no setup to finish or continue, so it says what the welcome screen says, and starts at the beginning. */
export const Finishing = ({ s, at, className }) => <Link className={className} onClick={() => editAnswer(started(s) ? at : "you")}>{started(s) ? "Finish setting up" : "Set up with my numbers"}</Link>;
/* main: there's no step to show yet, so this is what to do and it can't be put away. */
export function Finish({ s, main }) {
  const { core, rest, waits } = unfinished(s), away = s.asked || {}, put = (k) => edit((d) => { d.asked = { ...d.asked, [k]: 1 }; }, null), begun = started(s);
  if (core.length && (main || !away.setup)) return (
    <section id="finish" aria-labelledby="finish-title" className="card mt-7">
      <h2 id="finish-title" className="h2">{begun ? "Finish setting up" : "Start with your numbers"}</h2>
      <P size="b">Still blank: {few(core)}.</P>
      {waits.length > 0 && <P size="d">{cap(listed(waits))} will show once {core.length > 1 ? "they're" : "it's"} in. Rough numbers are fine.</P>}
      <Acts><Btn kind="primary" onClick={() => editAnswer(begun ? core[0].at : "you")}>{begun ? "Continue setting up" : "Set up with my numbers"}</Btn>{!main && <Btn onClick={() => put("setup")}>Not now</Btn>}</Acts>
    </section>
  );
  const list = core.length ? core : away.rest ? [] : rest;
  return list.length > 0 && (
    <p className="d mt-3" id="finish">Still blank: {few(list)}. {core.length ? <Finishing s={s} at={list[0].at} /> : <Link onClick={() => editAnswer(list[0].at)}>Add them</Link>}{!core.length && <> or <Link onClick={() => put("rest")}>hide this</Link></>}.</p>
  );
}
/* What a page can't say until its numbers are in. */
export const Missing = ({ list }) => <><P size="b">Add {needed(list)} to see this.</P><Acts><Btn kind="primary" onClick={() => editAnswer(list[0])}>Add {list.length > 1 ? "them" : "it"}</Btn></Acts></>;
