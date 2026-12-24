/* Pieces shared by setup, Accounts, the finder and the plan page: picking an employer plan, its match, the
   form for adding one by hand, and the brokerage window card. */
import { useEffect, useState } from "react";
import { C, num, money, pct, whose } from "../core/engine.js";
import { apply, edit, getState, known, set } from "../core/store.js";
import { editAnswer, go, toast } from "../core/ui.js";
import { searchPlans, loadFilings, hasFilings, matchDoubt } from "../plans/directory.js";
import { matchLabel, planPatch, planValue, blankPlan, parsePlanText, hasFormula, PLAN_KINDS } from "../plans/match.js";
import { planId } from "../plans/csv.js";
import { checklist } from "../core/plan.js";
import { windowCase, windowMix, WINDOW_PROS, WINDOW_CONS, WINDOW_STEPS, HR_NOTE, TILTS, canHaveWindow } from "../core/window.js";
import { Btn, Edit, Link, Field, Input, NumberBox, TextBox, Select, Seg, Row, Slider, Modal, copyText, nextOnEnter, cx } from "../ui/kit.jsx";

export const sourceOf = (x) => (x.source === "yours" ? "Added by you" : x.checked ? "Match checked" : "Labor Department filing");
/* The second line of a search result. */
export const lineOf = (x) => (hasFormula(x) ? matchLabel(x) : [x.planName || (x.filed && !x.filed.matches ? "No match reported" : "Match formula not in its filing"), x.place, x.filed ? x.filed.people.toLocaleString() + " people" : ""].filter(Boolean).join(", "));
export function usePlan(plan) {
  apply(planPatch(plan, getState()), "Use " + plan.name);
  toast(hasFormula(plan) ? `Using ${whose(plan.name)} match.` : `Using ${plan.name}. Its filing doesn't say how the match works, so add yours.`, true);
}

/* Reading the list takes a moment, so a page that may not need it can wait until it does. */
export function useFilings(wanted = true) {
  const [ready, setReady] = useState(!hasFilings());
  useEffect(() => { if (!wanted) return; let on = true; loadFilings().then(() => on && setReady(true)); return () => { on = false; }; }, [wanted]);
  return ready;
}

/* Type an employer, pick a result. One typed out in full counts as picked when the box is left, and a name that isn't on the list is kept
   as it was typed. It's your own employer unless a name and what to do with a pick are passed in. */
export function PlanPicker({ s, name, onPick = usePlan, onName = (q) => set("planName", q, "Employer") }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false);
  useFilings(name == null || open);
  const leave = () => { const t = q.trim().toLowerCase(); if (t && t !== String(name ?? s.planName ?? "").toLowerCase()) { const hit = searchPlans(q, s.plans || [], { limit: 6 }).find((x) => x.name.toLowerCase() === t); if (hit) onPick(hit); else onName(q.trim()); setQ(""); } setTimeout(() => setOpen(false), 180); };
  const hits = q.trim().length > 1 ? searchPlans(q, s.plans || [], { limit: 6 }) : [], doubt = matchDoubt(s);
  return (
    <div className="relative">
      <TextBox live value={open ? q : q || (name ?? s.planName)} aria-label={name == null ? "Employer" : "New employer"} placeholder="Search by employer" onFocus={() => { setQ(""); setOpen(true); }} onBlur={leave} onChange={(v) => { setQ(v); setOpen(true); }} />
      {open && q.trim().length > 1 && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-line bg-card p-1 shadow-xl">
          {hits.map((h) => <button key={h.id} type="button" onMouseDown={(e) => { e.preventDefault(); onPick(h); setQ(""); setOpen(false); e.currentTarget.blur(); }} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-surface"><span className="font-medium">{h.name}</span><span className="block text-xs text-muted">{lineOf(h)}</span></button>)}
          <button type="button" onMouseDown={(e) => { e.preventDefault(); onName(q.trim()); setOpen(false); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-accent hover:bg-surface">{hits.length ? "Not listed? " : "No match found. "}Use "{q.trim()}" and enter the match below</button>
        </div>
      )}
      {name == null && s.planId && !open && <p className="mt-1.5 text-xs text-muted">{doubt && !doubt.plan ? <><strong className={num(s.profile.k401MatchRatePct) ? "" : "text-warn"}>Add the match below.</strong> {whose(s.planName)} public filing doesn't say how it works. Your plan summary or HR will.</> : "Compare these with your plan summary. A match can differ by role or hire date."}</p>}
    </div>
  );
}

/* The match, asked the way other calculators ask it: percent, and up to what percent of pay. More steps on request. */
const CAPS = ["k401MatchCapPct", "k401Match2CapPct", "k401Match3CapPct"], UNITS = [[0, "Percent of pay"], [1, "Dollars you put in"]];
export function MatchFields() {
  const p = C.state.profile, [more, setMore] = useState(false), [third, setThird] = useState(false), dollars = num(p.k401MatchInDollars) > 0;
  const full = more || dollars || num(p.k401Match2RatePct) > 0 || num(p.k401MatchMaxDollars) > 0 || num(p.profitSharingPct) > 0, of = dollars ? "you put in" : "of pay";
  const units = (v) => { if (v !== +dollars) apply(Object.fromEntries([["profile.k401MatchInDollars", v], ...CAPS.map((k) => ["profile." + k, Math.round(num(p[k]) * (v ? num(p.income) / 100 : 100 / Math.max(1, num(p.income))) * (v ? 1 : 10)) / (v ? 1 : 10)])]), "Match steps"); };
  const half = num(p.k401MatchRatePct) > 0 && !(num(p.k401MatchCapPct) > 0) ? "limit" : num(p.k401MatchCapPct) > 0 && !(num(p.k401MatchRatePct) > 0) ? "match" : "";
  // Only a match that reaches past the regular limit can depend on this, so it's asked only then.
  const most = (v) => C.computeTaxProfile({ ...p, k401MatchCatchUp: v }).k401MaxMatch, late = num(p.age) >= 50 && most("yes") - most("no") > 1;
  return (
    <>
      <Field name="k401MatchRatePct" /><Field name="k401MatchCapPct" sub={dollars ? "On the first dollars you put in each year" : num(p.k401MatchCapPct) >= 100 ? "100% means everything you put in, up to the yearly limit" : undefined} />
      {full && <>
        <StepField rate="k401Match2RatePct" cap="k401Match2CapPct" label="Then a second step" of={of} />
        {num(p.k401Match2RatePct) > 0 && (third || num(p.k401Match3RatePct) > 0 ? <StepField rate="k401Match3RatePct" cap="k401Match3CapPct" label="And a third" of={of} /> : <Link className="py-1.5" onClick={() => setThird(true)}>Add a third step</Link>)}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2"><div className="font-medium">Steps are set in</div><Seg label="Steps are set in" value={+dollars} options={UNITS} onChange={units} /></div>
        <Field name="profitSharingPct" /><Field name="k401MatchMaxDollars" />
      </>}
      {late && <Field name="k401MatchCatchUp" />}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs text-muted"><span>{half ? `Add the ${half} too, so Cairn can count your match` : C.matchText(p)}{num(p.profitSharingPct) > 0 ? `, plus ${pct(p.profitSharingPct, 1)} automatically` : ""}</span>{!full && <Link onClick={() => setMore(true)}>My match has more steps or a cap</Link>}</div>
    </>
  );
}
const StepField = ({ rate, cap, label, of }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2"><div className="font-medium">{label}</div><div className="flex items-center gap-2 text-xs text-muted"><Input name={rate} className="w-24" /> on the next <Input name={cap} className={of === "of pay" ? "w-20" : "w-28"} /> {of}</div></div>
);

/* ---------- Add or edit a plan by hand ---------- */
const YNU = [["yes", "Yes"], ["no", "No"], ["unknown", "Not sure"]];
const CLASSES = [["us", "US stocks"], ["intl", "International stocks"], ["bond", "Bonds"], ["cash", "Stable value or cash"], ["tdf", "Target-date"], ["balanced", "Balanced"], ["other", "Other"]];
export function PlanForm({ s, start, onClose }) {
  const [d, setD] = useState(() => { const x = { ...blankPlan(), ...(start || {}) }; return { ...x, tiers: (x.tiers.length ? x.tiers : [[0, 0]]).map((t) => [...t]), funds: (x.funds || []).map((f) => ({ ...f })) }; });
  const [paste, setPaste] = useState(""), [read, setRead] = useState(null);
  const put = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  const tier = (i, j) => (v) => setD((x) => ({ ...x, tiers: x.tiers.map((t, k) => (k === i ? (j ? [t[0], v] : [v, t[1]]) : t)) }));
  const fund = (i, k) => (v) => setD((x) => ({ ...x, funds: x.funds.map((f, n) => (n === i ? { ...f, [k]: v } : f)) }));
  const doRead = () => {
    const r = parsePlanText(paste);
    setRead(r || { found: [] });
    if (r) setD((x) => ({ ...x, ...Object.fromEntries(Object.entries(r).filter(([k, v]) => !["found", "notes", "tiers"].includes(k) && v)), tiers: r.tiers.length ? r.tiers : x.tiers }));
  };
  const save = (use) => {
    const plan = { ...d, name: d.name.trim(), source: "yours", tiers: d.tiers.filter(([r, u]) => num(r) > 0 && num(u) > 0), id: start && start.source === "yours" && start.id ? start.id : "my-" + planId(d.name) + "-" + Date.now().toString(36).slice(-3), updated: new Date().toISOString().slice(0, 10) };
    edit((x) => { x.plans = (x.plans || []).filter((p) => p.id !== plan.id).concat(plan); }, "Save " + plan.name);
    if (use) usePlan(plan); else toast(plan.name + " saved.", true);
    onClose(plan);
  };
  const v = planValue(d, s.profile), L = ({ t, sub, children }) => <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0"><div className="min-w-0 flex-1 basis-40"><div className="font-medium">{t}</div>{sub && <div className="text-xs text-muted">{sub}</div>}</div>{children}</div>;
  return (
    <Modal wide title={start && start.name ? "Edit plan" : "Add a plan"} onClose={() => onClose()} foot={<><Btn onClick={() => save(false)} disabled={!d.name.trim()}>Save to my list</Btn><Btn kind="primary" onClick={() => save(true)} disabled={!d.name.trim()}>Save and use it</Btn></>}><div onKeyDown={nextOnEnter(() => d.name.trim() && save(true))}>
      <details className="mb-4 rounded-xl bg-surface p-3" open={!!(start && start.pasting)}>
        <summary className="font-medium text-accent">Fill this in from HR text</summary>
        <p className="mb-2 mt-1 text-xs text-muted">Paste a paragraph from your offer letter, benefits page or plan summary. It's read here, on this computer.</p>
        <TextBox live area rows={3} value={paste} onChange={setPaste} placeholder="We match 100% of the first 3% of pay and 50% of the next 2%. Company contributions vest over 3 years." />
        <div className="mt-2 flex flex-wrap items-center gap-3"><Btn small kind="primary" disabled={!paste.trim()} onClick={doRead}>Read it</Btn>{read && <span className="text-xs text-muted">{read.found.length ? `Found ${read.found.join(", ")}. ${(read.notes || []).join(" ")} Check it below.` : "Couldn't find a match rule in that. Fill it in below."}</span>}</div>
      </details>
      {L({ t: "Employer", children: <TextBox live className="w-64" value={d.name} onChange={put("name")} placeholder="Company name" autoFocus /> })}
      {L({ t: "Plan type", children: <Select label="Plan type" value={d.type} options={PLAN_KINDS} onChange={put("type")} /> })}
      {d.tiers.map((t, i) => <div key={i}>{L({ t: i ? (i > 1 ? "And then" : "Then") : "Employer match", sub: i ? "" : "Use 100% of pay if they match everything you put in", children: <div className="flex items-center gap-2 text-xs text-muted"><NumberBox live label="Match rate" kind="pct" max={500} className="w-24" value={t[0]} blank={!num(t[0])} onChange={tier(i, 0)} />{i ? "on the next" : "on the first"}<NumberBox live label={d.inDollars ? "Dollars you put in" : "Percent of pay"} kind={d.inDollars ? "money" : "pct"} max={d.inDollars ? 1e5 : 100} className={d.inDollars ? "w-28" : "w-20"} value={t[1]} blank={!num(t[1])} onChange={tier(i, 1)} />{d.inDollars ? "you put in" : "of pay"}</div> })}</div>)}
      <div className="flex items-center justify-between py-1.5">{d.tiers.length < 3 ? <Link onClick={() => put("tiers")([...d.tiers, [0, 0]])}>Add another step</Link> : <span />}<Link onClick={() => setD((x) => ({ ...x, inDollars: !x.inDollars, tiers: x.tiers.map(([r]) => [r, 0]) }))}>{d.inDollars ? "Set steps as a percent of pay" : "Set steps in dollars"}</Link>{d.tiers.length > 1 && <Link onClick={() => put("tiers")(d.tiers.slice(0, -1))}>Remove the last step</Link>}</div>
      {L({ t: "Most they'll match in a year", sub: "Blank if there's no dollar cap", children: <NumberBox live label="Match cap" value={d.max} blank={!num(d.max)} onChange={put("max")} /> })}
      {L({ t: "Automatic employer money", sub: "Paid whether or not you put in", children: <NumberBox live label="Automatic percent" kind="pct" max={25} className="w-24" value={d.auto} blank={!num(d.auto)} onChange={put("auto")} /> })}
      {L({ t: "Vesting", sub: "When their money is yours to keep", children: <TextBox live className="w-48" list="vesting" value={d.vesting} onChange={put("vesting")} placeholder="Immediate" /> })}
      <datalist id="vesting">{["Immediate", "2-year cliff", "3-year cliff", "4-year graded", "5-year graded", "6-year graded"].map((x) => <option key={x}>{x}</option>)}</datalist>
      {L({ t: "Roth contributions", children: <Seg label="Roth" value={d.roth} options={YNU} onChange={put("roth")} /> })}
      {L({ t: "After-tax contributions", sub: "On top of the usual limit, for a mega backdoor Roth", children: <Seg label="After-tax" value={d.afterTax} options={YNU} onChange={put("afterTax")} /> })}
      {L({ t: "Brokerage window", sub: "Schwab PCRA, Fidelity BrokerageLink or similar", children: <Seg label="Brokerage window" value={d.window} options={YNU} onChange={put("window")} /> })}
      {d.window === "yes" && <div className="flex flex-wrap items-end gap-3 border-b border-line py-2 text-xs text-muted">
        <label>Which one<TextBox live className="mt-0.5 w-52" list="windows" value={d.windowProvider} onChange={put("windowProvider")} placeholder="Schwab PCRA" /></label><datalist id="windows"><option>Schwab PCRA</option><option>Fidelity BrokerageLink</option></datalist>
        <label>Yearly fee<br /><NumberBox live label="Window fee" className="mt-0.5 w-24" value={d.windowFee} blank={d.windowFee === ""} onChange={put("windowFee")} /></label>
        <label>Most you can move<br /><NumberBox live label="Window cap" kind="pct" max={100} className="mt-0.5 w-24" value={d.windowCap} blank={!num(d.windowCap)} onChange={put("windowCap")} /></label></div>}
      {L({ t: "What your funds cost", sub: "Average expense ratio, or list the funds below", children: <NumberBox live label="Plan fee" kind="pct" max={5} className="w-24" value={d.planFee} blank={!num(d.planFee)} onChange={put("planFee")} /> })}
      <div className="py-3">
        <div className="font-medium">Funds on the menu</div><p className="mb-2 text-xs text-muted">Optional. Cairn then finds the lowest-cost way to build your mix inside the plan and compares it with a window.</p>
        {d.funds.map((f, i) => <div key={i} className="flex flex-wrap items-center gap-2 py-1"><TextBox live className="!w-auto min-w-0 flex-1 basis-40" value={f.name} onChange={fund(i, "name")} placeholder="Fund name" aria-label="Fund name" /><Select label="Holds" value={f.type || "us"} options={CLASSES} onChange={fund(i, "type")} /><NumberBox live label="Expense ratio" kind="pct" max={5} className="w-24" value={f.er} blank={f.er == null || f.er === ""} placeholder="0.05" onChange={fund(i, "er")} /><button type="button" aria-label="Remove fund" className="px-1 text-muted hover:text-danger" onClick={() => put("funds")(d.funds.filter((_, n) => n !== i))}>×</button></div>)}
        <Btn small className="mt-1" onClick={() => put("funds")([...d.funds, { name: "", type: "us", er: "" }])}>+ Fund</Btn>
      </div>
      <TextBox live area rows={2} value={d.notes} onChange={put("notes")} placeholder="Notes: eligibility, true-up, who to call" aria-label="Notes" />
      {num(s.profile.income) > 0 && v.full + v.auto > 0 && <p className="mt-3 rounded-xl bg-soft p-3 text-sm">At your pay this plan adds up to <strong>{money(v.full + v.auto)}</strong> a year. You'd put in {pct(v.fullPct, 1)} of pay to get all of the match.</p>}
    </div></Modal>
  );
}

/* The cheapest way to build the target mix from a plan's own menu: its lowest-fee fund in each asset class. */
export function menuMix(plan, target) {
  const best = (type) => (plan.funds || []).filter((f) => f.type === type && f.er !== "" && f.er != null && f.name).sort((a, b) => num(a.er) - num(b.er))[0];
  const rows = [["US stocks", "us", target.usStock], ["International stocks", "intl", target.intlStock], ["Bonds", "bond", target.bonds]].map(([label, k, share]) => ({ label, share, fund: best(k) })).filter((r) => r.share > 0);
  const have = rows.filter((r) => r.fund), covered = have.reduce((t, r) => t + r.share, 0);
  return { rows, covered, er: covered > 0 ? have.reduce((t, r) => t + r.share * num(r.fund.er), 0) / covered : null };
}

/* ---------- The brokerage window ---------- */
export const TONE = { strong: "Strong fit", good: "Good fit", cheap: "Optional", small: "Not yet", later: "Later" };
export function WindowCard({ s, id, lit, mixShown }) {
  const w = windowCase(s), p = s.profile, [open, setOpen] = useState(false);
  if (!canHaveWindow(p)) return null;
  const listed = checklist(s).open.some((i) => i.id === "act_window");
  if (w.status === "no") return (
    <section id={id} className="card flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Your plan has no brokerage window</h2><p className="text-xs text-muted">Its own index funds can still set your mix. When you change jobs, check whether the new plan has one.</p></div><Link onClick={() => set("profile.planWindow", "unknown")}>It might have one</Link></section>
  );
  const good = w.fit === "strong" || w.fit === "good";
  return (
    <section id={id} className={cx("card", good && "!border-accent", lit && "lit")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-[15px] font-semibold">Open your plan's brokerage window</h2><span className={cx("badge", !good && "!bg-surface !text-muted")}>{TONE[w.fit]}</span></div>
          <p className="mt-1 text-sm">{w.verdict}</p>
          <p className="mt-1 text-xs text-muted">It's an account inside your {C.planName(p)} where you choose your own low-cost funds. Schwab's is called PCRA (Personal Choice Retirement Account) and Fidelity's is BrokerageLink.</p>
        </div>
        <div><div className="mb-1 text-xs text-muted">Does your plan have one?</div><Input name="planWindow" /></div>
      </div>
      <div className="mt-2">
        <Row label={`Fees a year on ${money(w.moved)}`} sub={w.bal > 0 ? `${money(w.yearly)} in a window: a flat ${money(w.winFee)}${w.feeTyped ? "" : ", assumed until you add your plan's own"}, and ${money(w.yearly - w.winFee)} for index funds` : <Edit at="k401Balance">Add your plan balance</Edit>}>{w.known ? money(w.planYearly) + " now" : <Link onClick={() => editAnswer("feePct")}>Add your fund fee</Link>}</Row>
        {!mixShown && <Row label="Stocks in your plan" sub={`${w.target}% fits ${known(s, "risk") ? "your" : "a"} ${C.riskLabel(p.risk).toLowerCase()} risk level${known(s, "risk") ? "" : ", assumed until you pick one"}`}>{w.bal > 0 ? w.stocks + (w.assumed ? "%, assumed" : "% now") : "–"}</Row>}
        <Row label={`Difference ${w.by}`} sub="From fees alone, on today's balance" tone={w.known && w.bal > 0 && w.gain > 0 ? "good" : ""}>{w.known && w.bal > 0 ? (w.gain >= 0 ? "+" : "-") + money(Math.abs(w.gain)) : "–"}</Row>
      </div>
      <button type="button" className="link mt-3 text-xs" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "How it works, what to weigh and how to open one"}</button>
      {open && <div className="mt-3 space-y-5 border-t border-line pt-4">
        <Weigh pros={WINDOW_PROS} cons={WINDOW_CONS} />
        <div><h3 className="mb-1 font-semibold">How to open one</h3><ol className="list-decimal space-y-1.5 pl-5">{WINDOW_STEPS.map(([k, title, sub]) => <li key={k}>{title}<span className="block text-xs text-muted">{sub}</span></li>)}</ol>
          <div className="mt-2.5 flex flex-wrap gap-2"><Btn small onClick={() => { copyText(HR_NOTE); toast("Copied. Paste it into an email to HR."); }}>Copy a note to HR</Btn>{listed && <Btn small onClick={() => go("plan", "step-act_window")}>Keep track of it on Plan</Btn>}</div></div>
        <WindowMix s={s} w={w} />
        <WindowHoldings s={s} w={w} />
        <p className="text-xs text-muted">Fee ranges: ERISA Advisory Council, 2021, and Morningstar's US fund fee study, 2026. Schwab lists no commission on online stock and ETF trades in a PCRA. Your plan can add its own fee.</p>
      </div>}
    </section>
  );
}
/* A small step inside an opened one on Plan, the only place Cairn has boxes to tick. */
export const Tick = ({ on, onChange, title }) => <label className="flex cursor-pointer items-start gap-2.5 py-1.5"><input type="checkbox" className="mt-[3px] h-4 w-4 shrink-0" checked={on} onChange={onChange} /><span className={cx(on && "text-muted line-through")}>{title}</span></label>;
export const Weigh = ({ pros, cons }) => <div className="grid gap-4 sm:grid-cols-2">{[["What it can do", pros], ["What to weigh", cons]].map(([h, list]) => <div key={h}><h3 className="mb-1.5 font-semibold">{h}</h3><ul className="space-y-1.5 text-sm">{list.map(([b, t]) => <li key={b}><strong className="font-semibold">{b}.</strong> <span className="text-muted">{t}</span></li>)}</ul></div>)}</div>;

/* A target for the window: broad funds first, with small tilts taken out of the stock part. */
function WindowMix({ s, w }) {
  const [amount, setAmount] = useState(null), total = amount ?? w.moved, mix = windowMix(s, total), tilts = (s.windowPlan || {}).tilts || {}, [pick, setPick] = useState(false);
  const setTilt = (k, v) => edit((d) => { d.windowPlan = { tilts: { ...((d.windowPlan || {}).tilts || {}), [k]: v } }; }, "Tilt", "tilt" + k);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">A mix to set there</h3><label className="flex items-center gap-2 text-xs text-muted">Amount to move <NumberBox live label="Amount to move" className="w-32" value={Math.round(total)} blank={!total} onChange={setAmount} /></label></div>
      <div className="mt-1">{mix.rows.map((r) => <Row key={r.name} label={r.name} sub="">{pct(r.share, 1)}{total > 0 && <span className="ml-3 inline-block w-24 text-right text-muted">{money(r.dollars)}</span>}</Row>)}</div>
      {!pick && !mix.tilt ? <Link className="mt-1" onClick={() => setPick(true)}>Tilt toward a sector</Link> : <div className="mt-3 grid gap-x-6 gap-y-3 rounded-xl bg-surface p-3 sm:grid-cols-3">
        {TILTS.map(([k, name]) => <Slider key={k} label={name} value={num(tilts[k])} min={0} max={10} show={pct(num(tilts[k]))} onChange={(v) => setTilt(k, v)} />)}
        <p className="text-xs text-muted sm:col-span-3">{mix.tilt > 15 ? <strong className="text-warn">That's {pct(mix.tilt)} in single sectors. Many planners keep the total near 10% or less. </strong> : ""}A tilt is a bet that one part of the market beats the whole. Keep it small enough that being wrong wouldn't change your plan. Broad US funds already hold every sector.</p></div>}
      <p className="mt-2 text-xs text-muted">Asset classes, not fund picks. Look for a broad index fund in each with an expense ratio under 0.10%.</p>
    </div>
  );
}
function WindowHoldings({ s, w }) {
  if (w.status !== "yes") return null;
  const list = ((s.profile.acctMix || {}).k401 || {}).window || [], change = (fn) => edit((d) => { const m = (d.profile.acctMix.k401 = d.profile.acctMix.k401 || {}); m.window = m.window || []; fn(m); }, "Window holdings", "winhold");
  return (
    <div>
      <h3 className="font-semibold">Already have money there?</h3><p className="mb-1 text-xs text-muted">List what you hold in the window so it counts in your mix. It's part of your plan balance, not on top of it.</p>
      {list.map((h, i) => <div key={i} className="flex items-center gap-2 py-1"><TextBox className="!w-28" value={h.symbol} aria-label="Ticker" placeholder="Ticker" onChange={(v) => change((m) => { m.window[i].symbol = v.toUpperCase(); })} /><NumberBox label="Value" value={h.value} blank={!num(h.value)} onChange={(v) => change((m) => { m.window[i].value = v; })} /><button type="button" aria-label="Remove" className="px-1 text-muted hover:text-danger" onClick={() => change((m) => { m.window.splice(i, 1); })}>×</button></div>)}
      <Btn small className="mt-1" onClick={() => change((m) => { m.window.push({ symbol: "", value: 0 }); })}>+ Holding</Btn>
    </div>
  );
}
