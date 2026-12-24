import { useEffect, useRef, useState } from "react";
import { C, num, money } from "../core/engine.js";
import { useStore, edit, set, clear, apply, getState, known, startBlank, openSample, restore, isSealed, markAnswered } from "../core/store.js";
import { go, show, toast, openModal } from "../core/ui.js";
import { Logo, Btn, Link, Ask, Control, Field, NumberBox, Seg, Select, FileButton, cx } from "../ui/kit.jsx";
import { PlanPicker, MatchFields } from "./PlanParts.jsx";
import { DebtRows, ExtraRows } from "./Lists.jsx";
import { FIELDS, debtName, jobless, noPay, started } from "../core/fields.js";
import { join, unfinished } from "../core/ask.js";
import { STEPS, KINDS, MORE, shown, kindsFor, nonePatch, noneLeft, stepFor, tidy, totalLow, lumpOnly, setLump } from "../core/setup.js";
import { LUMP } from "../core/fit.js";

/* file: a backup's text, or one already opened with its password. A locked one asks for that first. */
export function restoreFrom(file) {
  try {
    const raw = typeof file === "string" ? JSON.parse(file) : file;
    if (isSealed(raw)) { show({ modal: "locked-backup", sealed: raw }); return false; }
    restore(raw); toast("Backup opened.", true); go("overview"); return true; }
  catch (e) { toast(e instanceof SyntaxError ? "That file isn't a Cairn backup." : e.message); return false; }
}

export function Welcome({ onBegin }) {
  const s = useStore(), begun = started(s);   // left partway, or the page was reloaded
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-12 text-center">
      <Logo size={52} animate />
      <h1 className="mt-7 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">A clear plan from your own numbers.</h1>
      <p className="mt-4 max-w-xl text-base text-muted">Answer five short screens and Cairn tells you what to do next, what it's worth and why. It all stays on your computer.</p>
      <Btn kind="primary" className="mt-8 !px-6 !py-3 !text-sm" onClick={() => { if (!begun) startBlank(); onBegin(); }}>{begun ? "Continue setting up" : "Set up with my numbers"}</Btn>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Btn onClick={() => { openSample(); go("overview"); }}>Look around with a sample</Btn>
        <Btn onClick={() => { openSample(); go("overview"); show({ demo: true }); }}>Watch the demo</Btn>
        {begun && <Btn onClick={() => { startBlank(); onBegin(); }}>Start over</Btn>}
        <FileButton accept=".json,application/json" onText={restoreFrom}>Open a backup</FileButton>
      </div>
      <p className="mt-10 max-w-md text-xs text-muted">You type in your own numbers, so there's no bank to connect. Cairn is free and educational, and its estimates aren't investment, tax or legal advice. <Link onClick={() => openModal("terms")}>Terms</Link> <Link className="ml-2" onClick={() => openModal("sources")}>Sources</Link></p>
    </main>
  );
}

/* One setup answer. Nothing looks picked or filled in until the person says so, and a typed 0 stays on screen, since in setup
   it means "none" and an empty box means "not sure". A save from before Cairn kept track of answers can't tell the two apart, so a 0 there is
   only a faint hint of what's counted. A standard assumption goes back to the usual number when it's emptied, as it does on a page.
   also: what an amount typed here says as well, as {field: value}. Emptying the box takes that back too. */
function Q({ name, label, sub, also }) {
  const s = useStore(), f = FIELDS[name], path = "profile." + name, said = known(s, name), text = label || f.label, value = said ? s.profile[name] : "";
  const pick = (v) => { if (v !== "") set(path, v, f.label); }, along = (from) => Object.fromEntries(Object.keys(also || {}).map((k) => ["profile." + k, from[k]]));
  return (
    <Ask id={"f-" + name} label={text} sub={sub !== "" && (sub || f.sub)}>
      {f.kind !== "choice" ? <Control name={name} says={text} value={s.profile[name]} blank={!said} zero={!!s.answered} onChange={(v, emptied) => (!emptied ? (also && v ? apply({ [path]: v, ...along(also) }, f.label) : set(path, v, f.label)) : f.usual ? set(path, C.defaultState().profile[name], f.label) : clear(path, f.label, along(C.defaultState().profile)))} />
        : f.options.length <= 3 ? <Seg label={text} value={value} options={f.options} onChange={pick} />
        : <Select label={text} value={value} options={said ? f.options : [["", "Choose"], ...f.options]} onChange={pick} />}
    </Ask>
  );
}
const Part = ({ title, sub, children }) => <section className="pt-6 first:pt-0"><h3 className="font-semibold">{title}</h3>{sub && <p className="text-xs text-muted">{sub}</p>}<div className="pt-1">{children}</div></section>;

const More = ({ open, children }) => <details className="mt-5 border-t border-line pt-3" open={open}><summary className="link w-fit text-sm">More details</summary><div className="pt-2">{children}</div></details>;

/* One balance for the account, or the sum of the holdings once they're listed. They're changed in their own list. */
function Brokerage({ s }) {
  const h = s.holdings.find((x) => x.id === LUMP), total = s.holdings.reduce((a, x) => a + num(x.shares) * num(x.price || x.avgCost), 0);
  return <>
    {lumpOnly(s) ? <Ask id="f-holdings" label="Balance" sub={total > 0 && "Counted as US stocks until you list what it holds on Accounts"}><NumberBox label="Brokerage balance" value={h ? h.price : 0} blank={!h || !num(h.price)} onChange={(v) => edit((d) => setLump(d, v), "Brokerage balance", "lump")} /></Ask>
    : <Ask id="f-holdings" label="Balance" sub="Added up from the holdings you've listed"><div className="text-right"><div className="font-medium">{money(total)}</div><Link onClick={() => go("accounts", "brokerage")}>Change the list on Accounts</Link></div></Ask>}
    {total > 0 && <Q name="brokeragePaid" />}<Q name="planMonthlyContrib" />
  </>;
}

/* The boxes save themselves, so here Enter only moves on: to the next box, then to the main button. */
function onEnter(e) {
  const el = e.target;
  if (e.key !== "Enter" || el.tagName !== "INPUT" || e.defaultPrevented) return;   // a box that couldn't save what was typed keeps the cursor
  e.preventDefault();
  const stops = [...e.currentTarget.querySelectorAll("input:not([type=file]), select, .btn-primary")].filter((x) => !x.closest("details:not([open])")), next = stops[stops.indexOf(el) + 1];
  if (next) next.focus();
}

/* Rows nobody filled in go without a word. A debt that's paid off goes too, with its rate and payment, so that's one step to take back.
   Returns what to say about it, or "". */
export function putAway() {
  const paid = getState().debts.filter((d) => d.paid && !num(d.balance)).map(debtName), many = paid.length > 1;
  edit(tidy, paid.length ? "Remove " + join(paid) : null);
  return paid.length ? `Your ${join(paid)} ${many ? "are" : "is"} paid off, so ${many ? "they're" : "it's"} off your list.` : "";
}

/* The form. The first time, it goes screen by screen. Later (again) it opens over a page, and the groups are buttons. at: a group, or one
   field or list to go to. What's asked, and when, is in core/setup.js. A box left empty stays unknown, and closing it without a change
   changes nothing in the save. closing: a ref the window around it calls first, however it's closed. It answers false to stay open. */
export function Setup({ onClose, again, at, closing }) {
  const s = useStore(), p = s.profile, [step, setStep] = useState(() => Math.max(0, STEPS.findIndex(([x]) => x === at || x === stepFor(at)))), [opened] = useState(s), [id, name] = STEPS[step], last = step === STEPS.length - 1, free = noPay(s), job = !jobless(s), on = shown(s)[id], box = useRef(null), field = stepFor(at) && at;
  const [added, setAdded] = useState(() => { const all = KINDS.filter((x) => x.fields.includes(field)), k = all.find((x) => x.has(s)) || all[0]; return field ? [field, ...(k ? [k.id] : [])] : []; });
  // A field someone came to change is marked, with the cursor in it, or in the first empty box of a list. It waits a moment, since the dialog takes the cursor as it opens.
  useEffect(() => { const el = field && box.current.querySelector("#f-" + field); if (!el) return; el.classList.add("here"); const t = setTimeout(() => { el.scrollIntoView({ block: "center" }); const all = [...el.querySelectorAll("input, select, button")], input = all.find((x) => x.tagName === "INPUT" && !x.value) || all[0]; if (input) input.focus({ preventScroll: true }); }, 0); return () => clearTimeout(t); }, []);
  // However the form closes, rows nobody filled in go, but only if something was changed.
  useEffect(() => () => { if (again && getState() !== opened) { evenOut(); const gone = putAway(); if (gone) toast(gone, true); } }, []);
  const spent = (q) => !again || ["essentialMonthly", "totalMonthly"].some((k) => q[k] !== opened.profile[k]), evenOut = () => { const now = getState(); if (totalLow(now) && spent(now.profile)) set("profile.totalMonthly", num(now.profile.essentialMonthly), "Total spending"); };
  // Something that couldn't be saved holds the screen once, with the cursor back in its box and the reason under it. The next press goes on.
  const warned = useRef(null), refused = () => { const el = box.current && box.current.querySelector("[aria-invalid=true]"); if (!el || el === warned.current) return false; warned.current = el; el.focus(); el.scrollIntoView({ block: "nearest" }); return true; };
  // The first time, filing status shows as picked, so moving on accepts it. Everything else starts unpicked.
  const leave = () => { if (refused()) return false; if (id === "you" && !again) markAnswered(["profile.filingStatus"]); if (id === "spend") evenOut(); return true; };
  if (closing) closing.current = leave;
  const finish = (skip) => {
    if (skip === true ? refused() : !leave()) return;
    edit((d) => { d.onboarded = true; d.isDemo = false; d.mode = "advanced"; }, null);
    const gone = putAway();
    if (onClose) onClose();
    go("overview"); if (gone) toast(gone, true);
  };
  const jump = (to) => { if (!leave()) return; warned.current = null; setStep(to); if (!again) window.scrollTo(0, 0); };
  const isOn = (k) => on.includes(k) || added.includes(k), qs = (...names) => names.filter(isOn).map((n) => <Q key={n} name={n} />);
  const plus = (list) => { const left = list.filter(([k]) => !isOn(k)); return left.length > 0 && <div className="flex flex-wrap gap-2 pt-3">{left.map(([k, label]) => <Btn small key={k} onClick={() => setAdded([...added, k])}>+ {label}</Btn>)}</div>; };
  // Money that counts always has its box, whatever the plan type says now.
  const works = p.planType !== "none", more = MORE[id].includes(field), side = ["401k", "403b", "tsp"].includes(p.planType), k457 = side || num(p.k457Balance) > 0 || field === "k457Balance", work = job || works;
  const body = {
    you: () => <><Field name="age" />{again ? <Q name="filingStatus" /> : <Field name="filingStatus" />}{qs("partnerAge", "kids")}<Field name="stateCode" />{shown(s).you.includes("localTaxPct") ? <Q name="localTaxPct" /> : again && <More open={more}><Q name="localTaxPct" /></More>}</>,
    work: () => <>
      <Part title="Pay">{qs("income", "seIncome", "partnerIncome", "taxFreeMonthly")}{plus([["seIncome", "Self-employment profit"], ["taxFreeMonthly", "Tax-free income"]])}</Part>
      {(work || k457 || isOn("k401Balance")) && <Part title={work ? "Your plan at work" : "Your plan from work"}>
        {work && <Field name="planType" label="What kind of plan?" sub="At your job now" />}
        {works && <div className="border-b border-line py-3"><div className="font-medium">Who do you work for?</div><div className="mb-2 text-xs text-muted">Cairn knows how the match works at over 100 large employers.</div><PlanPicker s={s} /></div>}
        {(works || isOn("k401Balance")) && <Q name="k401Balance" />}
        {works && <>
          <Q name={p.planType === "sep" ? "profitSharingPct" : "k401DeferralPct"} />
          {p.planType !== "sep" && <MatchFields />}
        </>}
        {!work && k457 && <Q name="k457Balance" />}
      </Part>}
      {work && <More open={more}><Q name="raisePay" />{num(p.raisePay) > 0 && <Q name="raiseYear" />}{works && <><Q name="k401ContribRothPct" /><Q name="k401RothPct" /><Q name="planAfterTax" /></>}{side && <Q name="k457DeferralPct" />}{k457 && <Q name="k457Balance" />}</More>}
    </>,
    spend: () => <>
      <Part title="Spending">{qs("essentialMonthly", "totalMonthly")}{totalLow(s) && spent(p) && <p className="pt-2 text-xs text-warn">Your total is lower than your essentials, so Cairn will use {money(p.essentialMonthly)} for both.</p>}{qs("healthPremiumMonthly")}</Part>
      <Part title="Cash and debts" sub="Add each debt with its rate, since the rate decides what to pay first."><Q name="cash" /><div id="f-debts"><DebtRows s={s} /></div></Part>
    </>,
    have: () => <Have s={s} added={added} setAdded={setAdded} more={more} />,
    retire: () => <Retire s={s} free={free} qs={qs} plus={plus} more={more} again={again} jump={(to) => jump(STEPS.findIndex(([x]) => x === to))} />,
  }[id]();
  const wide = id === "you" ? { "--box": "14rem" } : undefined;   // room for the longest filing status
  const note = <p className="pt-4 text-xs text-muted">{s.isDemo ? "These are the made-up household's numbers. Change anything you like." : "Rough numbers are fine. Enter 0 for none, and leave blank what you're not sure of. Cairn won't guess it."}</p>;
  if (again) return (
    <div ref={box} onKeyDown={onEnter} onInput={() => { warned.current = null; }}>
      <div role="group" aria-label="Groups" className="mb-4 flex flex-wrap gap-1.5 border-b border-line pb-3">{STEPS.map(([x, , short], i) => <button key={x} type="button" aria-pressed={i === step} onClick={() => i !== step && jump(i)} className={cx("rounded-[10px] px-2.5 py-1 text-xs font-medium", i === step ? "bg-soft text-accent" : "text-muted hover:text-ink")}>{short}</button>)}</div>
      <div className="answers" style={wide}>{body}</div>{note}
      <div className="mt-5 flex items-center justify-end"><Btn kind="primary" onClick={onClose}>Done</Btn></div>
    </div>
  );
  return (
    <div ref={box} onKeyDown={onEnter} onInput={() => { warned.current = null; }} className="flex min-h-screen flex-col items-center px-4 py-8 sm:py-14">
      <div className="card w-full max-w-2xl !p-5 sm:!p-7">
        <div className="mb-5 flex items-center justify-between"><div className="flex items-center gap-2.5 font-semibold"><Logo size={26} />Cairn</div><Link onClick={() => finish(true)}>Skip for now</Link></div>
        <div className="flex gap-1.5" aria-hidden="true">{STEPS.map(([x], i) => <button key={x} tabIndex={-1} type="button" onClick={() => i < step && jump(i)} className={cx("h-1.5 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-track")} />)}</div>
        <p className="mt-4 text-xs text-muted">Step {step + 1} of {STEPS.length}</p>
        <h2 className="mb-3 text-xl font-semibold">{id === "work" && free ? "Your pay" : name}</h2>
        <div className="answers" style={wide}>{body}</div>{note}
        <div className="mt-6 flex items-center justify-between">
          <Btn onClick={() => (step ? jump(step - 1) : refused() || onClose())}>{step ? "Back" : "Back to start"}</Btn>
          <Btn kind="primary" onClick={() => (last ? finish() : jump(step + 1))}>{last ? "See my plan" : "Continue"}</Btn>
        </div>
      </div>
    </div>
  );
}

/* What someone has shows as they add it, the way Accounts does it. "None of these" is an answer; walking past isn't. */
function Have({ s, added, setAdded, more }) {
  const p = s.profile, kinds = kindsFor(s), open = kinds.filter((k) => k.has(s) || added.includes(k.id)), rest = kinds.filter((k) => !open.includes(k)), ids = open.map((k) => k.id), none = noneLeft(s, ids), both = ids.includes("roth") && ids.includes("trad");
  const their = ["partnerK401Balance", ...(p.partnerPlanType === "sep" ? ["partnerProfitSharingPct"] : ["partnerDeferralPct", "partnerMatchRatePct", "partnerMatchCapPct"])];
  const inside = {
    roth: () => <><Q name="iraRothBalance" label="Balance" sub="" /><Q name="iraAnnualContrib" sub={both ? "Traditional and Roth together" : undefined} also={num(p.iraAnnualContrib) > 0 ? undefined : { iraContribType: "roth" }} />{both && num(p.iraAnnualContrib) > 0 && <Q name="iraContribType" />}</>,
    trad: () => <><Q name="iraBalance" label="Balance" />{!ids.includes("roth") && <Q name="iraAnnualContrib" also={{ iraContribType: "traditional" }} />}</>,
    extra: () => <div id="f-extraAccounts"><ExtraRows s={s} /></div>,
    hsa: () => <><Q name="hsaType" />{(known(s, "hsaType") || num(p.hsaBalance) > 0) && <><Q name="hsaBalance" label="Balance" />{(p.hsaType !== "none" || num(p.hsaAnnualContrib) > 0) && <Q name="hsaAnnualContrib" />}</>}</>,
    brokerage: () => <Brokerage s={s} />,
    home: () => <><Q name="homeValue" label="What it would sell for today" /><Q name="propertyTax" /></>, car: () => <Q name="vehicleValue" label="What they'd sell for today" />,
    theirs: () => <><Q name="partnerPlanType" />{their.filter((n) => (known(s, "partnerPlanType") && p.partnerPlanType !== "none") || (n === "partnerK401Balance" && num(p[n]) > 0)).map((n) => <Q key={n} name={n} />)}</>,
    theirRoth: () => <><Q name="partnerIraRothBalance" label="Balance" /><Q name="partnerIraAnnualContrib" /></>, theirTrad: () => <Q name="partnerIraBalance" label="Balance" />,
  };
  return <>
    {!open.length && <p className="text-sm text-muted">Add what you have, and Cairn asks for the balance.</p>}
    {open.map((k) => <Part key={k.id} title={k.name}>{inside[k.id]()}</Part>)}
    {rest.length > 0 && <div className={cx(open.length > 0 && "mt-5 border-t border-line pt-1")}>
      <div className="flex flex-wrap gap-2 pt-3">{rest.map((k) => <Btn small key={k.id} onClick={() => setAdded([...added, k.id])}>+ {k.name}</Btn>)}</div>
      {s.answered && <div className="pt-4">{none ? <p className="text-sm text-muted" role="status">{open.length ? "Got it, nothing else." : "Got it, none of these."}</p> : <Btn onClick={() => apply(nonePatch(s, ids), "None of these")}>{open.length ? "Nothing else" : "None of these"}</Btn>}</div>}
    </div>}
    {(more || num(p.iraAnnualContrib) > 0) && !(both && num(p.iraAnnualContrib) > 0) && <More open={more}><Q name="iraContribType" /></More>}
  </>;
}

function Retire({ s, free, qs, plus, more, again, jump }) {
  const p = s.profile, year = Math.round((num(p.totalMonthly) * 12) / 1000) * 1000, blank = again ? [] : unfinished(s).core.map((x) => stepFor(x.at)), waits = STEPS.filter(([x]) => x !== "retire" && blank.includes(x)), rest = ["ssBenefitAt67", "ssClaimAge", ...(p.filingStatus === "mfj" ? ["partnerRetireAge", "partnerSsAt67", "partnerSsClaimAge"] : []), "retireStateCode"].filter((k) => !shown(s).retire.includes(k));
  return <>
    <Q name="retireAge" label={free ? "Age you retired, or will" : "Age you'd like to retire"} />{qs("partnerRetireAge")}
    <Q name="goalAnnualSpend" />
    {!known(s, "goalAnnualSpend") && year > 0 && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-xs text-muted"><span>You spend about {money(year)} a year now.</span><Btn small onClick={() => set("profile.goalAnnualSpend", year, "Retirement spending")}>Use {money(year)}</Btn></div>}
    {shown(s).retire.filter((k) => ["spendHasMortgage", "ssBenefitAt67", "ssClaimAge", "partnerSsAt67"].includes(k)).map((k) => <Q key={k} name={k} />)}{qs("pensionMonthly")}{num(p.pensionMonthly) > 0 && <><Q name="pensionAge" /><Q name="pensionRises" /></>}
    <Q name="risk" sub="How much you're comfortable keeping in stocks. The check on Investing can suggest one" />
    {plus([["pensionMonthly", "Pension"]])}
    {rest.length > 0 && <More open={more}>{rest.map((k) => <Q key={k} name={k} sub={k === "ssBenefitAt67" ? "From your statement at ssa.gov. Until you add it, Cairn estimates it from your pay" : undefined} />)}</More>}
    {waits.length > 0 && <div className="mt-5 rounded-xl bg-surface p-4"><div className="font-medium">Some results will wait</div><p className="text-xs text-muted">A few answers on these screens are still blank. You can fill them in now or come back later.</p><div className="mt-2 flex flex-wrap gap-2">{waits.map(([x, name]) => <Btn small key={x} onClick={() => jump(x)}>{name}</Btn>)}</div></div>}
  </>;
}
