/* Pieces shared by setup, Accounts, the finder and the plan page: picking an employer plan, its match, the
   form for adding one by hand, and the brokerage window card. */
import { useEffect, useState } from "react";
import { C, num, money, oddsPct, pct, whose } from "../core/engine.js";
import { apply, edit, getState, known, set } from "../core/store.js";
import { go, toast } from "../core/ui.js";
import { searchPlans, loadFilings, hasFilings, matchDoubt } from "../plans/directory.js";
import { matchLabel, planPatch, planValue, blankPlan, parsePlanText, hasFormula, PLAN_KINDS } from "../plans/match.js";
import { planId } from "../plans/csv.js";
import { checklist, results } from "../core/plan.js";
import { keepTrying, stopTrying, triedState, tryingPatch } from "../core/trying.js";
import { explain } from "../pebble/language.js";
import { windowCase, windowMix, WINDOW_PROS, WINDOW_CONS, WINDOW_STEPS, HR_NOTE, TILTS, canHaveWindow } from "../core/window.js";
import { Acts, Add, Boxes, Btn, Cell, Fig, Figs, Field, Fold, N, NumberBox, P, Remove, Rows, Said, Shown, TextBox, Select, Seg, Slider, Sub, T, Modal, copyText, nextOnEnter, cx } from "../ui/kit.jsx";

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
  const hits = q.trim().length > 1 ? searchPlans(q, s.plans || [], { limit: 6 }) : [];
  return (
    <span className="pick-in">
      <TextBox live value={open ? q : q || (name ?? s.planName)} aria-label={name == null ? "Employer" : "New employer"} placeholder="Company name" onFocus={() => { setQ(""); setOpen(true); }} onBlur={leave} onChange={(v) => { setQ(v); setOpen(true); }} />
      {open && q.trim().length > 1 && (
        <span className="pick-list">
          {hits.map((h) => <button key={h.id} type="button" onMouseDown={(e) => { e.preventDefault(); onPick(h); setQ(""); setOpen(false); e.currentTarget.blur(); }}><strong>{h.name}</strong><span>{lineOf(h)}</span></button>)}
          <button type="button" onMouseDown={(e) => { e.preventDefault(); onName(q.trim()); setOpen(false); }}>{hits.length ? "Not listed? " : "No match found. "}Use "{q.trim()}" and enter the match yourself</button>
        </span>
      )}
    </span>
  );
}
/* Under the match in setup: what the filing couldn't say, or a nudge to compare. */
export function PlanDoubt({ s }) {
  const doubt = matchDoubt(s); if (!s.planId) return null;
  return <p className="d">{doubt && !doubt.plan ? <><strong className={num(s.profile.k401MatchRatePct) ? "" : "text-warn"}>Add the match.</strong> {whose(s.planName)} public filing doesn't say how it works.</> : "Check the match against your plan summary. It can differ by role or hire date."}</p>;
}

/* The match, asked the way other calculators ask it: percent, and up to what percent of pay. More steps on request. */
const CAPS = ["k401MatchCapPct", "k401Match2CapPct", "k401Match3CapPct"], UNITS = [[0, "Percent"], [1, "Dollars"]];
export function MatchFields() {
  const p = C.state.profile, [more, setMore] = useState(false), [third, setThird] = useState(false), dollars = num(p.k401MatchInDollars) > 0;
  const full = more || dollars || num(p.k401Match2RatePct) > 0 || num(p.k401MatchMaxDollars) > 0 || num(p.profitSharingPct) > 0, unit = dollars ? "a year" : "of pay";
  const units = (v) => { if (v !== +dollars) apply(Object.fromEntries([["profile.k401MatchInDollars", v], ...CAPS.map((k) => ["profile." + k, Math.round(num(p[k]) * (v ? num(p.income) / 100 : 100 / Math.max(1, num(p.income))) * (v ? 1 : 10)) / (v ? 1 : 10)])]), "Match steps"); };
  const half = num(p.k401MatchRatePct) > 0 && !(num(p.k401MatchCapPct) > 0) ? "limit" : num(p.k401MatchCapPct) > 0 && !(num(p.k401MatchRatePct) > 0) ? "match" : "";
  // Only a match that reaches past the regular limit can depend on this, so it's asked only then.
  const most = (v) => C.computeTaxProfile({ ...p, k401MatchCatchUp: v }).k401MaxMatch, late = num(p.age) >= 50 && most("yes") - most("no") > 1;
  const two = full && (more || num(p.k401Match2RatePct) > 0), three = num(p.k401Match2RatePct) > 0 && (third || num(p.k401Match3RatePct) > 0);
  return (
    <>
      <Field name="k401MatchRatePct" /><Field name="k401MatchCapPct" sub={dollars ? "On the first dollars you put in each year" : num(p.k401MatchCapPct) >= 100 ? "100% means everything you put in, up to the yearly limit" : undefined} />
      {two && <StepField rate="k401Match2RatePct" cap="k401Match2CapPct" unit={unit} />}
      {three && <StepField rate="k401Match3RatePct" cap="k401Match3CapPct" unit={unit} />}
      {full && <><Field name="profitSharingPct" /><Field name="k401MatchMaxDollars" /><Cell label="Match limits are in" className="cell-seg"><Seg label="Steps are set in" value={+dollars} options={UNITS} onChange={units} /></Cell></>}
      {late && <Field name="k401MatchCatchUp" />}
      {num(p.k401Match2RatePct) > 0 && !three && <Add onClick={() => setThird(true)}>Third step</Add>}
      {!full && <Add onClick={() => setMore(true)}>More match steps, or a cap</Add>}
      {half && <p className="d boxes-all">Add the {half} too, so Cairn can count your match.</p>}
    </>
  );
}
const StepField = ({ rate, cap, unit }) => <><Field name={rate} /><Field name={cap} unit={unit} /></>;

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
  const v = planValue(d, s.profile), num1 = (label, k, kind, max, extra) => <NumberBox live label={label} kind={kind} max={max} value={d[k]} blank={d[k] === "" || !num(d[k])} onChange={put(k)} {...extra} />;
  return (
    <Modal wide title={start && start.name ? "Edit plan" : "Add a plan"} onClose={() => onClose()} foot={<><Btn kind="primary" onClick={() => save(true)} disabled={!d.name.trim()}>Save and use it</Btn><Btn onClick={() => save(false)} disabled={!d.name.trim()}>Save to my list</Btn></>}><div onKeyDown={nextOnEnter(() => d.name.trim() && save(true))}>
      <Rows className="!mt-0 mb-5"><Fold label="Fill this in from HR text" open={!!(start && start.pasting)}>
        <p className="d mb-2">Paste a paragraph from your offer letter or plan summary. It's read on this computer.</p>
        <TextBox live area rows={3} aria-label="HR text" value={paste} onChange={setPaste} placeholder="We match 100% of the first 3% of pay and 50% of the next 2%. Company contributions vest over 3 years." />
        <div className="acts !mt-2"><Btn small kind="primary" disabled={!paste.trim()} onClick={doRead}>Read it</Btn>{read && <span className="d">{read.found.length ? `Found ${read.found.join(", ")}. ${(read.notes || []).join(" ")} Check it below.` : "Couldn't find a match rule in that. Fill it in below."}</span>}</div>
      </Fold></Rows>
      <Boxes>
        <Cell label="Employer"><TextBox live aria-label="Employer" value={d.name} onChange={put("name")} placeholder="Company name" autoFocus /></Cell>
        <Cell label="Plan type"><Select label="Plan type" value={d.type} options={PLAN_KINDS} onChange={put("type")} /></Cell>
      </Boxes>
      <h3 className="h3">Match</h3>
      <div className="lines">
        {d.tiers.map((t, i) => <div className="line max-w-2xl" key={i}><Cell className="cell-name" label={i ? "Then they match" : "They match"} unit="of what you put in"><NumberBox live label="Match rate" kind="pct" max={500} value={t[0]} blank={!num(t[0])} onChange={tier(i, 0)} /></Cell><Cell className="cell-name" label={i ? "On the next" : "On the first"} unit={d.inDollars ? "a year" : "of pay"}><NumberBox live label={d.inDollars ? "Dollars you put in" : "Percent of pay"} kind={d.inDollars ? "money" : "pct"} max={d.inDollars ? 1e5 : 100} value={t[1]} blank={!num(t[1])} onChange={tier(i, 1)} /></Cell>{i > 0 && <Remove what={`step ${i + 1}`} act={() => put("tiers")(d.tiers.filter((_, k) => k !== i))} />}</div>)}
      </div>
      {d.tiers.length < 3 && <Add className="mt-3" onClick={() => put("tiers")([...d.tiers, [0, 0]])}>Add another step</Add>}
      <Boxes className="mt-5">
        <Cell label="Match limits are in" className="cell-seg"><Seg label="Steps are set in" value={+!!d.inDollars} options={UNITS} onChange={(v) => setD((x) => (v === +!!x.inDollars ? x : { ...x, inDollars: !!v, tiers: x.tiers.map(([r]) => [r, 0]) }))} /></Cell>
        <Cell label="Most in a year">{num1("Match cap", "max", "money", 1e6)}</Cell><Cell label="Automatic money" unit="of pay">{num1("Automatic percent", "auto", "pct", 25)}</Cell>
        <Cell label="Yours to keep after"><TextBox live aria-label="Vesting" list="vesting" value={d.vesting} onChange={put("vesting")} placeholder="Immediate" /></Cell>
      </Boxes>
      <datalist id="vesting">{["Immediate", "2-year cliff", "3-year cliff", "4-year graded", "5-year graded", "6-year graded"].map((x) => <option key={x}>{x}</option>)}</datalist>
      <h3 className="h3">What it allows</h3>
      <Boxes>
        <Cell label="Roth money" className="cell-seg"><Seg label="Roth" value={d.roth} options={YNU} onChange={put("roth")} /></Cell>
        <Cell label="After-tax past the usual limit" className="cell-seg"><Seg label="After-tax" value={d.afterTax} options={YNU} onChange={put("afterTax")} /></Cell>
        <Cell label="Brokerage window" className="cell-seg"><Seg label="Brokerage window" value={d.window} options={YNU} onChange={put("window")} /></Cell>
        {d.window === "yes" && <><Cell label="Which window"><TextBox live aria-label="Which window" list="windows" value={d.windowProvider} onChange={put("windowProvider")} placeholder="Schwab PCRA" /></Cell>
          <Cell label="Window fee" unit="a year"><NumberBox live label="Window fee" value={d.windowFee} blank={d.windowFee === ""} onChange={put("windowFee")} /></Cell><Cell label="It takes up to" unit="of your balance">{num1("Window cap", "windowCap", "pct", 100)}</Cell><datalist id="windows"><option>Schwab PCRA</option><option>Fidelity BrokerageLink</option></datalist></>}
      </Boxes>
      <h3 className="h3">Funds</h3>
      <Boxes><Cell label="Average plan fee" unit="a year">{num1("Plan fee", "planFee", "pct", 5)}</Cell></Boxes>
      <div className="lines">
        {d.funds.map((f, i) => <div key={i} className="line"><Cell className="cell-name" label="Fund name"><TextBox live value={f.name} onChange={fund(i, "name")} aria-label="Fund name" /></Cell><Cell label="Holds"><Select label="Holds" value={f.type || "us"} options={CLASSES} onChange={fund(i, "type")} /></Cell><Cell label="Fee" unit="a year"><NumberBox live label="Expense ratio" kind="pct" max={5} value={f.er} blank={f.er == null || f.er === ""} placeholder="0.05" onChange={fund(i, "er")} /></Cell><Remove what="fund" act={() => put("funds")(d.funds.filter((_, n) => n !== i))} /></div>)}
        <Add onClick={() => put("funds")([...d.funds, { name: "", type: "us", er: "" }])}>A fund on the menu</Add>
      </div>
      {d.funds.length > 0 && <p className="d">Cairn finds the lowest-cost way to build your mix from these.</p>}
      <TextBox live area rows={2} className="mt-6" value={d.notes} onChange={put("notes")} placeholder="Notes: eligibility, true-up, who to call" aria-label="Notes" />
      {num(s.profile.income) > 0 && v.full + v.auto > 0 && <p className="c mt-5"><strong>{money(v.full + v.auto)}</strong> a year at your pay, if you put in {pct(v.fullPct, 1)}.</p>}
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
export function WindowPart({ s }) {
  const w = windowCase(s), p = s.profile, pn = C.planName(p), listed = checklist(s).open.some((i) => i.id === "act_window");
  if (!canHaveWindow(p)) return <Sub back="Investing" tab="investing" title="Your plan can't have a brokerage window." />;
  if (w.status === "no") return <Sub id="window" back="Investing" tab="investing" title="Your plan has no brokerage window."><P>Its own index funds can still set your mix. When you change jobs, check whether the new plan has one.</P><Acts><Btn onClick={() => set("profile.planWindow", "unknown")}>It might have one</Btn></Acts></Sub>;
  return (
    <Sub id="window" back="Investing" tab="investing" title={w.known && w.bal > 0 && w.gain > 0 ? <>A brokerage window could be worth <N>{money(w.gain)}</N> {w.by}.</> : w.known && w.bal > 0 ? <>A brokerage window would cost you {money(-w.gain)} {w.by}.</> : "Does your plan have a brokerage window?"}>
      <P size="c">An account inside your {pn} where you choose your own low-cost funds, like Schwab PCRA (Personal Choice Retirement Account) or Fidelity BrokerageLink.</P>
      <Boxes className="mt-6"><Field name="planWindow" />{!w.known && <Shown at="feePct" label="Average fund fee" blank />}{!(w.bal > 0) && <Shown at="k401Balance" label="Plan balance" blank />}</Boxes>
      {w.bal > 0 && <Figs>{w.known && <Fig label="Your plan's funds now, a year" note={`On ${money(w.moved)}`}>{money(w.planYearly)}</Fig>}<Fig label="With a window, a year" note={`A flat ${money(w.winFee)}${w.feeTyped ? "" : ", assumed"}, plus ${money(w.yearly - w.winFee)} for index funds`}>{money(w.yearly)}</Fig><Fig label="Your plan in stocks" note={`${w.assumed ? "Assumed. " : ""}${w.target}% fits ${known(s, "risk") ? "your" : "a"} ${C.riskLabel(p.risk).toLowerCase()} risk level${known(s, "risk") ? "" : ", assumed until you pick one"}`}>{w.stocks}%</Fig></Figs>}
      <P size="c"><strong>{TONE[w.fit]}.</strong> <T>{w.verdict.replace("It fits you well. ", "")}</T></P>
      <Acts>{listed && <Btn kind="primary" onClick={() => go("plan", "step-act_window")}>Keep track of it on Plan</Btn>}<Btn onClick={() => { copyText(HR_NOTE); toast("Copied. Paste it into an email to HR."); }}>Copy a note to HR</Btn></Acts>
      <Weigh pros={WINDOW_PROS} cons={WINDOW_CONS} />
      <Rows><Fold label="How to open one"><P size="c">{WINDOW_STEPS.map(([k, title, sub]) => <span key={k}><strong>{title}.</strong>{sub ? ` ${sub}${/\.$/.test(sub) ? "" : "."}` : ""} </span>)}</P></Fold>
        <WindowMix s={s} w={w} />
        <WindowHoldings s={s} w={w} /></Rows>
      <P size="d">Fee ranges: ERISA Advisory Council, 2021, and Morningstar's US fund fee study, 2026. Schwab lists no commission on online stock and ETF trades in a PCRA. Your plan can add its own fee.</P>
    </Sub>
  );
}
/* What's being tried, over the numbers that are saved: one row that says it in a line with the odds under it, and the way to keep it or drop it.
   A press on the row lists each change and what else moves. Plan, Retirement and Pebble all show this one, so they can't disagree. */
const ASIDE = { retireAge: (v) => `Stop at ${v}`, goalAnnualSpend: (v) => `Spend ${money(v)}`, k401DeferralPct: (v) => `${pct(v, 1)} of pay`, planMonthlyContrib: (v) => `Invest ${money(v)} a month`, ssClaimAge: (v) => `Claim at ${v}` };
/* odds: the odds before and after, when a page counts more in them than the plan does, such as a crash. */
export function Trying({ s, id, className, odds: said }) {
  const patch = tryingPatch(s), changes = patch ? explain(patch, s) : []; if (!changes.length) return null;
  const x = triedState(s), rows = results(s, x).filter((r) => !r.wait).map((r) => (r.why === "odds" && said ? { ...r, from: oddsPct(said[0]), to: oddsPct(said[1]), changed: Math.abs(said[1] - said[0]) >= 0.5, better: said[1] > said[0] } : r)), odds = rows.find((r) => r.why === "odds"), spare = rows.find((r) => r.why === "spare"), over = spare && spare.changed && spare.value < 0 ? -spare.value : 0, moved = rows.filter((r) => r.changed), top = over ? spare : odds || moved[0], rest = moved.filter((r) => r !== top);
  const [one] = changes, key = Object.keys(patch).length === 1 && Object.keys(patch)[0].replace("profile.", ""), name = changes.length > 1 ? `${changes.length} changes` : ASIDE[key] ? ASIDE[key](num(x.profile[key])) : `${one.label}: ${one.to}`;   // a phone has room for a few words beside the buttons
  const color = (r) => cx(r.better === true && "text-link", r.better === false && "text-danger"), line = (r) => <li key={r.label}>{r.label}: {r.from} to <strong className={color(r)}>{r.to}</strong></li>;
  const title = <strong><span className="try-long">{changes.length > 1 ? `Trying ${name}` : `${one.label}: ${one.from} to ${one.to}`}, not saved</span><span className="try-short">{name}</span></strong>;
  const says = over ? <span className="text-danger">{money(over)} a month short</span> : !top ? "None of your main numbers move" : top.changed ? <>{top === odds ? "Odds" : top.label + ":"} {top.from} to <strong className={color(top)}>{top.to}</strong></> : `Odds stay ${top.to}`;
  return (
    <section id={id} aria-live="polite" className={className}>
      <Rows>{changes.length > 1 || rest.length > 0 ? <Fold label={title} sub={says}><ul className="try-list">{changes.length > 1 && changes.map(line)}{rest.map(line)}</ul></Fold> : <Said sub={says}>{title}</Said>}</Rows>
      <div className="acts"><Btn small kind="primary" onClick={keepTrying}>Keep this</Btn><Btn small onClick={stopTrying}>Clear</Btn></div>
    </section>
  );
}
/* A small step inside an opened one on Plan, the only place Cairn has boxes to tick. */
export const Tick = ({ on, onChange, title }) => <label className="tick"><input type="checkbox" checked={on} onChange={onChange} /><span className={cx(on && "text-muted line-through")}><T>{title}</T></span></label>;
/* brief: only what each point is called, for an opened step. The window's own page has them in full. */
export const Weigh = ({ pros, cons, brief }) => <div className="weigh">{[["What it can do", pros], ["What to weigh", cons]].map(([h, list]) => <div key={h}><h2 className="h3">{h}</h2><ul>{list.map(([b, t]) => <li key={b}>{brief ? b : <><strong>{b}.</strong> {t}</>}</li>)}</ul></div>)}</div>;

/* A target for the window: broad funds first, with small tilts taken out of the stock part. */
function WindowMix({ s, w }) {
  const [amount, setAmount] = useState(null), total = amount ?? w.moved, mix = windowMix(s, total), tilts = (s.windowPlan || {}).tilts || {}, [pick, setPick] = useState(false);
  const setTilt = (k, v) => edit((d) => { d.windowPlan = { tilts: { ...((d.windowPlan || {}).tilts || {}), [k]: v } }; }, "Tilt", "tilt" + k);
  return (
    <Fold label="A mix to set there">
      <Boxes><Cell label="Amount to move"><NumberBox live label="Amount to move" value={Math.round(total)} blank={!total} onChange={setAmount} /></Cell></Boxes>
      <Figs>{mix.rows.map((r) => <Fig key={r.name} label={r.name} note={total > 0 && money(r.dollars)}>{pct(r.share, 1)}</Fig>)}</Figs>
      {!pick && !mix.tilt ? <Acts><Btn small onClick={() => setPick(true)}>Tilt toward a sector</Btn></Acts> : <div className="mt-4 grid gap-x-8 gap-y-1 sm:grid-cols-3">
        {TILTS.map(([k, name]) => <Slider key={k} label={name} value={num(tilts[k])} min={0} max={10} show={pct(num(tilts[k]))} onChange={(v) => setTilt(k, v)} />)}
        <p className="d sm:col-span-3">{mix.tilt > 15 ? <strong className="text-warn">That's {pct(mix.tilt)} in single sectors. Many planners keep the total near 10% or less. </strong> : ""}A tilt is a bet on one part of the market. Broad US funds already hold every sector.</p></div>}
      <P size="d">Kinds of investment, not fund picks. Look for broad index funds under 0.10%.</P>
    </Fold>
  );
}
function WindowHoldings({ s, w }) {
  if (w.status !== "yes") return null;
  const list = ((s.profile.acctMix || {}).k401 || {}).window || [], change = (fn) => edit((d) => { const m = (d.profile.acctMix.k401 = d.profile.acctMix.k401 || {}); m.window = m.window || []; fn(m); }, "Window holdings", "winhold");
  return (
    <Fold label="Already have money there?" open={list.length > 0}><P size="d">Part of your plan balance, not on top of it.</P>
      <div className="lines">{list.map((h, i) => <div key={i} className="line"><Cell className="cell-name" label="Ticker"><TextBox value={h.symbol} aria-label="Ticker" onChange={(v) => change((m) => { m.window[i].symbol = v.toUpperCase(); })} /></Cell><Cell label="Value"><NumberBox label="Value" value={h.value} blank={!num(h.value)} onChange={(v) => change((m) => { m.window[i].value = v; })} /></Cell><Remove what={h.symbol || "holding"} act={() => change((m) => { m.window.splice(i, 1); })} /></div>)}
        <Add onClick={() => change((m) => { m.window.push({ symbol: "", value: 0 }); })}>What I hold there</Add></div>
    </Fold>
  );
}
