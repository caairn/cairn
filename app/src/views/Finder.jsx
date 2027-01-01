import { useEffect, useMemo, useState } from "react";
import { C, num, money, pct } from "../core/engine.js";
import { edit, getState } from "../core/store.js";
import { toast, go, getUI, openPart, show } from "../core/ui.js";
import { searchPlans, sectors, hasFilings } from "../plans/directory.js";
import { blankPlan, matchLabel, planValue, hasFormula } from "../plans/match.js";
import { plansFromCsv, plansToCsv, TEMPLATE } from "../plans/csv.js";
import { missing } from "../core/fields.js";
import { payShare } from "../core/room.js";
import { Acts, Also, Btn, FileButton, Link, Modal, P, Select, Shown, Slider, Sub, TextBox, Top, inline, saveFile, Boxes, Cell, Fig, Figs, Remove, Row, Rows, Said } from "../ui/kit.jsx";
import { canHaveWindow } from "../core/window.js";
import { PlanForm, usePlan, useFilings, menuMix, sourceOf, lineOf } from "./PlanParts.jsx";

const EFAST = "https://www.efast.dol.gov/5500Search/";
/* A plan of your own to edit, started from one in the list. */
const copyOf = (plan) => ({ ...Object.fromEntries(Object.keys(blankPlan()).map((k) => [k, plan[k]])), id: "", source: "yours", checked: "", link: "" });
export function importPlans(text) {
  const { plans, problems } = plansFromCsv(text);
  if (plans.length) edit((d) => { const ids = new Set(plans.map((p) => p.id)); d.plans = (d.plans || []).filter((p) => !ids.has(p.id)).concat(plans); }, "Import plans");
  return { added: plans.length, problems };
}

const AREAS = { "Energy/Tel": "Energy and telecom", "Public/Mil": "Public sector" };
export default function Finder({ s, m, sub }) {
  const [q, setQ] = useState(getUI().find), [open, setOpen] = useState(!!getUI().find), [sector, setSector] = useState(""), [pick, setPick] = useState(null), [form, setForm] = useState(null), [bulk, setBulk] = useState(false), [byMatch, setByMatch] = useState(false), [win, setWin] = useState(false);
  const wanted = getUI().find;
  useEffect(() => { if (wanted) { setQ(wanted); setSector(""); setPick(null); setOpen(true); show({ find: "" }); } }, [wanted]);
  const ready = useFilings(), mine = s.plans || [], p = s.profile, noPay = missing(s, "taxes").includes("income");
  const list = useMemo(() => {
    const found = searchPlans(q, mine, { sector, window: win, limit: 60 });
    if (!byMatch) return found;
    const worth = new Map(found.map((x) => { const v = planValue(x, p, 100); return [x, v.full + v.auto]; }));
    return [...found].sort((a, b) => worth.get(b) - worth.get(a));
  }, [q, sector, mine, byMatch, win, ready, p]);
  const used = useMemo(() => s.planId && (searchPlans(s.planName, mine, { limit: 60 }).find((x) => x.id === s.planId) || searchPlans("", mine).find((x) => x.id === s.planId)), [s.planId, mine, ready]), plan = pick || used || null, shown = list.slice(0, 60);
  const choose = (x) => { setPick(x); setOpen(false); setQ(""); }, start = (x) => setForm(x), browse = () => { setOpen(true); setQ(""); };
  const windows = <>{form && <PlanForm s={s} start={form} onClose={(saved) => { setForm(null); if (saved) { choose(saved); if (sub) go("finder"); } }} />}{bulk && <Bulk onClose={() => setBulk(false)} mine={mine} />}</>;
  if (sub === "add-plan") return <><AddPlan mine={mine} q={q} start={start} bulk={() => setBulk(true)} />{windows}</>;
  return <>
    <Top title="401(k) finder">See what an employer adds to your plan.</Top>
    <div className="find"><Cell label="Find an employer"><TextBox live value={open ? q : plan ? plan.name : q || s.planName} onFocus={(e) => { if (!open) { setOpen(!!q || !plan); setQ(q); } e.target.select(); }} onChange={(v) => { setQ(v); setOpen(true); }} placeholder="Company name" aria-label="Search employers" type="text" /></Cell>{(open || !plan) && <><Cell label="Kind of employer"><Select label="Kind of employer" value={sector} options={["", ...sectors()].map((x) => [x, x ? AREAS[x] || x : "Every kind"])} onChange={(x) => { setSector(x); setQ(""); setOpen(true); }} /></Cell>{[["Has a brokerage window", win, setWin], ["Highest match first", byMatch, setByMatch]].map(([t, on, put]) => <button key={t} type="button" className="chip" aria-pressed={on} onClick={() => { put(!on); setOpen(true); }}>{t}</button>)}</>}</div>
    {(open || !plan) && <section className="plans" aria-label="Employers">
      <p className="d">{!noPay && "Match amounts are at your pay. "}{!q && hasFilings() && "Type a name to search every 401(k) and 403(b) plan with 100 or more people."}</p>
      <div className="plan-list">{shown.map((x) => { const v = !noPay && hasFormula(x) ? planValue(x, p, 100) : null, top = v ? v.full + v.auto : 0; return (
        <button key={x.id} type="button" aria-pressed={!!plan && plan.id === x.id} onClick={() => choose(x)}><strong>{x.name}</strong> <span>{[x.source === "yours" && "Yours", top > 0 ? `Up to ${money(top)} a year` : lineOf(x), x.window === "yes" && "brokerage window"].filter(Boolean).join(", ")}</span></button>
      ); })}</div>
      {!shown.length && <P size="c">No plan by that name{win ? " with a brokerage window" : ""}. Small, government and church plans mostly aren't listed. <Link onClick={() => start({ name: q })}>Add yours</Link></P>}
      {list.length > shown.length && <P size="d">{q ? `The first ${shown.length}. Type more of the name to narrow it.` : `${shown.length} of ${list.length} large employers.`}</P>}
    </section>}
    {plan && !open && <PlanDetail key={plan.id} plan={plan} s={s} m={m} noPay={noPay} onEdit={() => start(plan.source === "yours" ? plan : copyOf(plan))} />}
    <Also items={[!open && plan && ["Look at other employers", browse], ["Mine isn't listed", () => openPart("add-plan")], canHaveWindow(p) && ["The brokerage window", () => go("investing", "window")]]} />
    {windows}
  </>;
}

function AddPlan({ mine, q, start, bulk }) {
  return (
    <Sub id="add-plan" back="401(k) finder" tab="finder" title="Add your plan by hand.">
      <Acts><Btn kind="primary" onClick={() => start({ name: q })}>Add a plan</Btn></Acts>
      <Rows><Row onClick={() => start({ name: q, pasting: true })}>Read it from HR text</Row><Row onClick={bulk}>Add many from a spreadsheet</Row></Rows>
      {mine.length > 0 && <><h2 className="h3">Yours</h2><Rows>{mine.map((x) => <Said key={x.id} sub={matchLabel(x)} end={<><Btn small aria-label={"Edit " + x.name} onClick={() => start(x)}>Edit</Btn><Remove what={x.name} act={() => { edit((d) => { d.plans = d.plans.filter((y) => y.id !== x.id); }, "Remove " + x.name); toast(x.name + " removed.", true); }} /></>}>{x.name}</Said>)}</Rows></>}
      <P size="c">Your Summary Plan Description has the match, vesting and window rules. The yearly Form 5500 often does too: <a className="link" href={EFAST} target="_blank" rel="noreferrer">search filings at the Labor Department</a>.</P>
    </Sub>
  );
}

function PlanDetail({ plan, s, m, noPay, onEdit }) {
  const p = s.profile, [at, setD] = useState(null), pay = num(p.income), most = payShare(pay, planValue(plan, p, 0).limit, 0).max, d = Math.min(at ?? num(p.k401DeferralPct), most), v = planValue(plan, p, d), using = s.planId === plan.id, known = hasFormula(plan), f = plan.filed, grow = (x) => { const r = C.planReturn(p); return x * ((Math.pow(1 + r, 10) - 1) / r); };
  const told = (k) => plan[k] === "yes" || plan[k] === "no", yes = (k) => plan[k] === "yes", unknown = [!plan.vesting && "vesting", !told("afterTax") && "after-tax money", !told("trueUp") && "a year-end true-up", !told("window") && "a brokerage window"].filter(Boolean);
  const menu = plan.funds && plan.funds.length ? menuMix(plan, m.port.target) : null, top = v.full + v.auto;
  const facts = [plan.vesting && ["Yours to keep", /immediate/i.test(plan.vesting) ? "Right away" : plan.vesting], told("window") && ["Brokerage window", yes("window") ? plan.windowProvider || "Yes" : "No"], told("afterTax") && ["After-tax money", yes("afterTax") ? `${money(v.room)} of room for a mega backdoor Roth` : "No"], told("trueUp") && ["Makes up missed match at year end", yes("trueUp") ? "Yes" : "No"], told("catchUp") && num(p.age) >= 50 && ["Catch-up money matched", yes("catchUp") ? "Yes" : "No"], num(plan.planFee) > 0 && ["Average fund fee", pct(plan.planFee, 2)]].filter(Boolean);
  return (
    <section className="flow" aria-label={plan.name}>
      <h2 className="h2">{!known ? (f && !f.matches && !f.each ? "Its filing doesn't report an employer match." : "Its filing doesn't say how the match works.") : noPay ? <>{plan.name}'s match: {inline(matchLabel(plan))}.</> : top > 0 ? <>They add up to {money(top)} a year.</> : "They don't match what you put in."}</h2>
      {!known ? <P size="c">{f && !f.matches && !f.each ? "If yours has one, add it after you pick this plan." : "Pick this plan, then add the match from your plan summary."}</P> : noPay ? <Boxes className="mt-7"><Shown at="income" label="What it's worth to you" blank="Add your pay" /></Boxes> : <>
        <P>{matchLabel(plan)}</P>
        <div className="opens"><div className="key"><Slider label="What if you put in" value={d} min={0} max={most} step={0.1} show={`${pct(d, 1)} of pay, ${money(v.yours)} a year`} onChange={setD} />{most < 100 && d >= most && <p className="d">That's the {money(v.limit)} yearly limit.{num(p.k401DeferralPct) > most && ` Your ${pct(p.k401DeferralPct, 1)} is past it, and the rest stays in your pay.`}</p>}</div>
        <Figs><Fig label="From them each year"><strong>{money(v.now + v.auto)}</strong></Fig>{v.gap > 0 && <Fig label="Left on the table" note={`${pct(v.fullPct, 1)} gets it all`}><strong className="text-danger">{money(v.gap)}</strong></Fig>}{top > 0 && <Fig label="In 10 years, in today's dollars"><strong>{money(grow(v.now + v.auto))}</strong></Fig>}</Figs></div>
        {facts.length > 0 && <ul className="facts">{facts.map(([k, x]) => <li key={k}><span>{k}</span> <strong>{x}</strong></li>)}</ul>}
        {unknown.length > 0 && <P size="d">Its filing doesn't say about {unknown.length > 1 ? unknown.slice(0, -1).join(", ") + " or " + unknown[unknown.length - 1] : unknown[0]}.</P>}
        {menu && menu.er != null && <P size="c">The lowest-cost mix from its menu is {menu.rows.map((r, i) => <span key={r.label}>{i > 0 && (i === menu.rows.length - 1 ? " and " : ", ")}<strong>{r.share}%</strong> {inline(r.label)}{r.fund ? ` in ${r.fund.name} at ${pct(r.fund.er, 2)}` : ", which the menu doesn't have"}</span>)}. It averages <strong>{pct(menu.er, 2)}</strong>. {menu.er <= 0.1 ? "That's already low, so a brokerage window would mainly add choice." : "A brokerage window could cost less."}</P>}
      </>}
      {plan.notes && <P size="c">{plan.notes}</P>}
      <Acts><Btn kind="primary" onClick={() => (using ? go("accounts", "your-plan") : usePlan(plan))}>{using ? "See it on Accounts" : "Use this plan"}</Btn><Btn onClick={onEdit}>{plan.source === "yours" ? "Edit" : "Copy and edit"}</Btn></Acts>
      {f && <P size="d">In its {f.year} filing, the employer put in {f.each ? <>about <strong>{money(f.each)}</strong> a person</> : "nothing"}{f.cents > 0 && <>, or <strong>{f.cents < 100 ? f.cents + " cents" : "$" + (f.cents / 100).toFixed(2)}</strong> for each dollar employees put in</>}, with about {f.people.toLocaleString()} people in the plan.{!known && ` ${f.window ? "It has a brokerage window" : "It doesn't report a brokerage window, though some plans leave that off, so ask HR"}${f.enrolls ? ", and it enrolls new hires by itself" : ""}.`}</P>}
      <P size="d">{using && "You're using this plan. "}{[sourceOf(plan), plan.place, plan.ticker].filter(Boolean).join(", ")}. {plan.source !== "yours" && (plan.checked ? <>Match read in the <a className="link" href={plan.link} target="_blank" rel="noreferrer">{plan.checked}</a>. It can differ by role or hire date.</> : plan.link ? <a className="link" href={plan.link} target="_blank" rel="noreferrer">Open its filing</a> : <a className="link" href={EFAST} target="_blank" rel="noreferrer">Find its filing at the Labor Department</a>)}</P>
    </section>
  );
}

function Bulk({ onClose, mine }) {
  const [text, setText] = useState(""), [out, setOut] = useState(null), run = (t) => setOut(importPlans(t));
  return (
    <Modal title="Add many plans" onClose={onClose} foot={<><Btn kind="primary" disabled={!text.trim()} onClick={() => run(text)}>Add them</Btn><FileButton accept=".csv,.tsv,.txt,text/csv" onText={(t) => { setText(t); run(t); }}>Open a CSV file</FileButton></>}>
      <p className="c">Paste rows or open a CSV file. Only the employer column is required. Write the match like "50% of the first 6%".</p>
      <TextBox live area rows={7} className="mt-4" value={text} onChange={setText} placeholder={"employer,match,vesting,brokerage_window\nExample Co,50% of the first 6%,3-year cliff,yes"} aria-label="Rows" />
      {out && <div className="c mt-4" role="status"><strong>{out.added ? `Added ${out.added} plan${out.added === 1 ? "" : "s"}.` : "Nothing was added."}</strong>{out.problems.slice(0, 6).map((x) => <div key={x} className="d">{x}</div>)}{out.problems.length > 6 && <div className="d">And {out.problems.length - 6} more like these.</div>}</div>}
      <Rows><Row onClick={() => saveFile("cairn-plans-template.csv", TEMPLATE, "text/csv")}>Get the template</Row>{mine.length > 0 && <Row onClick={() => saveFile("cairn-plans.csv", plansToCsv(getState().plans), "text/csv")}>Export my {mine.length}</Row>}</Rows>
    </Modal>
  );
}
