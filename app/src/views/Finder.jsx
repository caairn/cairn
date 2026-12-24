import { useEffect, useMemo, useState } from "react";
import { C, num, money, pct } from "../core/engine.js";
import { edit, getState } from "../core/store.js";
import { toast, go, getUI, show } from "../core/ui.js";
import { searchPlans, sectors, hasFilings } from "../plans/directory.js";
import { blankPlan, matchLabel, planValue, hasFormula } from "../plans/match.js";
import { plansFromCsv, plansToCsv, TEMPLATE } from "../plans/csv.js";
import { missing } from "../core/fields.js";
import { Card, Btn, Edit, Link, Row, Slider, TextBox, FileButton, Modal, saveFile, cx } from "../ui/kit.jsx";
import { canHaveWindow, windowCase } from "../core/window.js";
import { PlanForm, usePlan, useFilings, menuMix, sourceOf, lineOf } from "./PlanParts.jsx";

const YES = { yes: "Yes", no: "No", unknown: "Not known" }, EFAST = "https://www.efast.dol.gov/5500Search/";
/* A plan of your own to edit, started from one in the list. */
const copyOf = (plan) => ({ ...Object.fromEntries(Object.keys(blankPlan()).map((k) => [k, plan[k]])), id: "", source: "yours", checked: "", link: "" });
export function importPlans(text) {
  const { plans, problems } = plansFromCsv(text);
  if (plans.length) edit((d) => { const ids = new Set(plans.map((p) => p.id)); d.plans = (d.plans || []).filter((p) => !ids.has(p.id)).concat(plans); }, "Import plans");
  return { added: plans.length, problems };
}

export default function Finder({ s, m }) {
  const [q, setQ] = useState(getUI().find), [sector, setSector] = useState(""), [pick, setPick] = useState(s.planId || ""), [form, setForm] = useState(null), [bulk, setBulk] = useState(false), [byMatch, setByMatch] = useState(false), [win, setWin] = useState(false);
  const wanted = getUI().find;
  useEffect(() => { if (wanted) { setQ(wanted); setSector(""); setPick(""); show({ find: "" }); } }, [wanted]);
  const ready = useFilings(), mine = s.plans || [], p = s.profile, noPay = missing(s, "taxes").includes("income");
  const list = useMemo(() => {
    const found = searchPlans(q, mine, { sector, window: win, limit: 60 });
    if (!byMatch) return found;
    const worth = new Map(found.map((x) => { const v = planValue(x, p, 100); return [x, v.full + v.auto]; }));
    return [...found].sort((a, b) => worth.get(b) - worth.get(a));
  }, [q, sector, mine, byMatch, win, ready, p]);
  const plan = list.find((x) => x.id === pick) || searchPlans("", mine).find((x) => x.id === pick) || list[0], shown = list.slice(0, 60);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card title="Find your plan" sub={`Search ${hasFilings() ? "every 401(k) and 403(b) plan with 100 or more people that files with the Labor Department" : "large employers"}, or add yours by hand.`}>
          <TextBox live value={q} onChange={(v) => { setQ(v); setPick(v ? "" : s.planId || ""); }} placeholder="Employer name or ticker" aria-label="Search employers" type="search" className="!py-2.5" />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">{["", ...sectors()].map((x) => <button key={x} type="button" aria-pressed={sector === x} onClick={() => { setSector(x); setQ(""); }} className={cx("rounded-full border px-2.5 py-1 text-xs", sector === x && !q ? "border-accent bg-soft text-accent" : "border-line text-muted hover:text-ink")}>{x ? { "Energy/Tel": "Energy and telecom", "Public/Mil": "Public sector" }[x] || x : "All"}</button>)}</div>
            <div className="flex flex-wrap gap-1.5">{[["Has a brokerage window", win, setWin], ["Highest match first", byMatch, setByMatch]].map(([t, on, put]) => <button key={t} type="button" aria-pressed={on} onClick={() => put(!on)} className={cx("rounded-full border px-2.5 py-1 text-xs", on ? "border-accent bg-soft text-accent" : "border-line text-muted hover:text-ink")}>{t}</button>)}</div>
          </div>
          <div className="fade-end mt-3 grid max-h-[325px] sm:max-h-[440px] gap-2 overflow-y-auto pb-5 pr-1 sm:grid-cols-2">
            {shown.map((x) => { const v = hasFormula(x) ? planValue(x, p, 100) : null; return (
              <button key={x.id} type="button" aria-pressed={plan && plan.id === x.id} onClick={() => setPick(x.id)} className={cx("flex flex-col rounded-xl border p-3 text-left", plan && plan.id === x.id ? "border-accent bg-soft" : "border-line bg-surface hover:border-accent")}>
                <div className="flex items-start justify-between gap-2"><span className="font-semibold">{x.name}</span>{x.source === "yours" && <span className="badge !px-2 !py-0 !text-2xs">Yours</span>}{x.source === "reported" && x.checked && <span className="badge !px-2 !py-0 !text-2xs">Checked</span>}</div>
                <div className="text-xs text-muted">{lineOf(x)}</div>
                <div className="mt-1 text-xs font-medium text-accent">{[v && !noPay && v.full + v.auto > 0 ? `Up to ${money(v.full + v.auto)} a year` : "", x.window === "yes" ? "Brokerage window" : ""].filter(Boolean).join(", ").replace(", B", ", b")}</div>
              </button>
            ); })}
          </div>
          {!shown.length && <p className="rounded-xl bg-surface p-4 text-sm text-muted">No plan by that name{win ? " with a brokerage window" : ""}. Small plans aren't in the list, and neither are most government and church plans. Add yours below; it takes about a minute with your plan summary open.</p>}
          {list.length > shown.length && <p className="pt-2 text-xs text-muted">{q ? `Showing the first ${shown.length}. Type more of the name to narrow it.` : `Showing ${shown.length} of ${list.length} large employers. Type a name to search every plan.`}</p>}
        </Card>

        <Card title="Not listed? Add it yourself" sub="Your plans are saved with your numbers and show up first in search.">
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => setForm({ name: q })}>Add a plan</Btn>
            <Btn onClick={() => setForm({ name: q, pasting: true })}>Read it from HR text</Btn>
            <Btn onClick={() => setBulk(true)}>Add many from a spreadsheet</Btn>
          </div>
          {mine.length > 0 && <div className="mt-3 border-t border-line pt-1">{mine.map((x) => <div key={x.id} className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0"><div className="min-w-0"><div className="font-medium">{x.name}</div><div className="truncate text-xs text-muted">{matchLabel(x)}</div></div><div className="flex shrink-0 gap-3"><Link onClick={() => setForm(x)}>Edit</Link><Link onClick={() => { edit((d) => { d.plans = d.plans.filter((y) => y.id !== x.id); }, "Remove " + x.name); toast(x.name + " removed.", true); }}>Remove</Link></div></div>)}</div>}
          <details className="mt-3"><summary className="link w-fit text-xs">Where to find your plan's rules</summary><p className="mt-1.5 text-xs text-muted">Your Summary Plan Description has the match, vesting and window rules. Plans with 100 or more people also attach audited notes to their yearly Form 5500, which often spell out the match: <a className="link" href={EFAST} target="_blank" rel="noreferrer">search filings at the Labor Department</a>.</p></details>
        </Card>
      </div>

      <div className="space-y-4">
        {plan && <PlanDetail key={plan.id} plan={plan} s={s} m={m} noPay={noPay} onEdit={() => setForm(plan.source === "yours" ? plan : copyOf(plan))} />}
        {canHaveWindow(p) && <Card title="A brokerage window" right={<Link onClick={() => go("investing", "window")}>See if it fits you</Link>}><p className="text-sm text-muted">{windowCase(s).verdict}</p></Card>}
      </div>
      {form && <PlanForm s={s} start={form} onClose={(saved) => { setForm(null); if (saved) { setQ(""); setPick(saved.id); } }} />}
      {bulk && <Bulk onClose={() => setBulk(false)} mine={mine} />}
    </div>
  );
}

function PlanDetail({ plan, s, m, noPay, onEdit }) {
  const p = s.profile, [d, setD] = useState(num(p.k401DeferralPct)), v = planValue(plan, p, d), using = s.planId === plan.id, known = hasFormula(plan), f = plan.filed, grow = (x) => { const r = C.planReturn(p); return x * ((Math.pow(1 + r, 10) - 1) / r); };
  const told = (k) => plan[k] === "yes" || plan[k] === "no", unknown = [!plan.vesting && "vesting", !told("afterTax") && "after-tax contributions", !told("trueUp") && "year-end true-up", !told("window") && "brokerage window"].filter(Boolean);
  const menu = plan.funds && plan.funds.length ? menuMix(plan, m.port.target) : null;
  return (
    <Card title={plan.name} sub={[sourceOf(plan), plan.place, plan.ticker].filter(Boolean).join(", ")} right={using ? <span className="badge">In use</span> : <Link onClick={onEdit}>{plan.source === "yours" ? "Edit" : "Copy and edit"}</Link>}>
      <p className="text-[15px] font-medium">{known ? matchLabel(plan) : plan.planName || "Match formula not in its filing"}</p>
      {!known ? <p className="mt-1 text-sm text-muted">{f && !f.matches && !f.each ? "Its filing doesn't report an employer match. If yours has one, add it after you pick this plan." : "Its filing shows employer money but not how the match works. Pick this plan, then add the match from your plan summary."}</p> : noPay ? <p className="mt-3 rounded-xl bg-surface p-3 text-sm text-muted"><Edit at="income">Add your pay</Edit> to see what this match is worth to you.</p> : <>
        <div className="mt-3"><Slider label="What if you put in" value={d} min={0} max={Math.min(100, Math.max(15, Math.ceil(v.limit / Math.max(1, num(p.income)) * 100)))} step={0.5} show={`${pct(d, 1)} of pay, ${money(v.yours)} a year`} onChange={setD} sub="Only to compare. It doesn't change your plan." /></div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="tile"><div className="text-xs text-muted">They add</div><div className="text-lg font-semibold text-accent">{money(v.now + v.auto)}</div><div className="text-xs text-muted">a year</div></div>
          <div className="tile"><div className="text-xs text-muted">Left on the table</div><div className={cx("text-lg font-semibold", v.gap > 0 && "text-warn")}>{money(v.gap)}</div><div className="text-xs text-muted">{v.gap > 0 ? `${pct(v.fullPct, 1)} gets it all` : "You'd get it all"}</div></div>
        </div>
        <div className="mt-2">
          <Row label="Their money after 10 years" sub="Grown at your plan's return, today's dollars">{money(grow(v.now + v.auto))}</Row>
          {plan.vesting && <Row label="Vesting">{plan.vesting}</Row>}
          {told("afterTax") && <Row label="After-tax contributions" sub={plan.afterTax === "yes" ? `${money(v.room)} of room for a mega backdoor Roth` : ""}>{YES[plan.afterTax]}</Row>}
          {told("trueUp") && <Row label="Year-end true-up" sub="Makes up match you miss by maxing out early">{YES[plan.trueUp]}</Row>}
          {told("catchUp") && num(p.age) >= 50 && <Row label="Matches catch-up money" sub="The extra you can put in from age 50">{YES[plan.catchUp]}</Row>}
          {told("window") && <Row label="Brokerage window">{plan.window === "yes" ? plan.windowProvider || "Yes" : YES[plan.window]}</Row>}
          {num(plan.planFee) > 0 && <Row label="Average fund fee">{pct(plan.planFee, 2)}</Row>}
          {unknown.length > 0 && <p className="pt-2 text-xs text-muted">Not known: {unknown.join(", ")}. Your plan summary has them.</p>}
        </div>
        {menu && menu.er != null && <div className="mt-3 rounded-xl bg-surface p-3"><div className="font-semibold">Lowest-cost mix from this menu</div>{menu.rows.map((r) => <Row key={r.label} label={`${r.share}% ${r.label.toLowerCase()}`}>{r.fund ? `${r.fund.name}, ${pct(r.fund.er, 2)}` : "Nothing on the menu"}</Row>)}<p className="pt-2 text-xs text-muted">Averages {pct(menu.er, 2)}. {menu.er <= 0.1 ? "That's already low, so a brokerage window would mainly add choice." : "A brokerage window could cost less. See below."}</p></div>}
      </>}
      {plan.notes && <p className="mt-2 text-sm text-muted">{plan.notes}</p>}
      {f && <div className="mt-3 border-t border-line pt-3">
        <h3 className="font-semibold">What its {f.year} filing shows</h3>
        <Row label="Employer put in, per person" sub="Match and automatic money, on average">{f.each ? "About " + money(f.each) : "Nothing"}</Row>
        {f.cents > 0 && <Row label="For each dollar employees put in">{f.cents < 100 ? f.cents + " cents" : "$" + (f.cents / 100).toFixed(2)}</Row>}
        <Row label="People in the plan">About {f.people.toLocaleString()}</Row>
        {!known && <><Row label="Brokerage window" sub={f.window ? "" : "Some plans leave this off the form, so ask HR"}>{f.window ? "Yes" : "Not reported"}</Row><Row label="Enrolls new hires automatically">{f.enrolls ? "Yes" : "Not reported"}</Row></>}
      </div>}
      <Btn kind="primary" className="mt-4 w-full" disabled={using} onClick={() => usePlan(plan)}>{using ? "Used in your plan" : "Use this plan"}</Btn>
      {plan.source !== "yours" && <p className="mt-2 text-xs text-muted">{plan.checked ? <>Match read in the <a className="link" href={plan.link} target="_blank" rel="noreferrer">{plan.checked}</a>. Rules can still differ by role or hire date, and can change each year.</> : plan.link ? <a className="link" href={plan.link} target="_blank" rel="noreferrer">Open its filing</a> : <a className="link" href={EFAST} target="_blank" rel="noreferrer">Find its filing at the Labor Department</a>}</p>}
      {using && <Link className="mt-2" onClick={() => go("accounts", "k401")}>See it on Accounts</Link>}
    </Card>
  );
}

function Bulk({ onClose, mine }) {
  const [text, setText] = useState(""), [out, setOut] = useState(null), run = (t) => setOut(importPlans(t));
  return (
    <Modal title="Add many plans" onClose={onClose} foot={<><Btn onClick={() => saveFile("cairn-plans-template.csv", TEMPLATE, "text/csv")}>Get the template</Btn>{mine.length > 0 && <Btn onClick={() => saveFile("cairn-plans.csv", plansToCsv(getState().plans), "text/csv")}>Export my {mine.length}</Btn>}<Btn kind="primary" disabled={!text.trim()} onClick={() => run(text)}>Add them</Btn></>}>
      <p className="text-sm">Paste rows from a spreadsheet or open a CSV file. Only the employer column is required. The match can be plain words, like "100% of the first 3% and 50% of the next 2%", or short form, like 100@3+50@2.</p>
      <TextBox live area rows={7} className="mt-3 !text-xs" value={text} onChange={setText} placeholder={"employer,match,vesting,brokerage_window\nExample Co,50% of the first 6%,3-year cliff,yes"} aria-label="Rows" />
      <div className="mt-2"><FileButton small accept=".csv,.tsv,.txt,text/csv" onText={(t) => { setText(t); run(t); }}>Open a CSV file</FileButton></div>
      {out && <div className="mt-3 rounded-xl bg-soft p-3 text-sm"><strong>{out.added ? `Added ${out.added} plan${out.added === 1 ? "" : "s"}.` : "Nothing was added."}</strong>{out.problems.slice(0, 6).map((x) => <div key={x} className="text-xs text-muted">{x}</div>)}{out.problems.length > 6 && <div className="text-xs text-muted">And {out.problems.length - 6} more like these.</div>}</div>}
    </Modal>
  );
}
