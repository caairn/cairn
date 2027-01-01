import { useEffect, useRef, useState } from "react";
import { startGuide } from "./Guide.jsx";
import { C, num, money } from "../core/engine.js";
import { useStore, edit, set, clear, apply, getState, known, startBlank, openSample, restore, isSealed, markAnswered } from "../core/store.js";
import { go, show, toast, openModal } from "../core/ui.js";
import { Acts, Add, Boxes, Btn, Cell, Control, Field, FieldCell, FileButton, Foot, H, Link, Logo, N, NumberBox, P, Seg, Select, Shown, cx, inline, Fold, Row, Rows } from "../ui/kit.jsx";
import { MatchFields, PlanDoubt, PlanPicker } from "./PlanParts.jsx";
import { DebtRows, ExtraRows, addExtra } from "./Lists.jsx";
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
    <main className="shell welcome"><div className="page">
      <Logo size={64} animate />
      <H className="mt-8">See where your money is heading, and what to do next.</H>
      <P>Add your numbers and get your next step, with what it's worth.</P>
      <Acts><Btn kind="primary" onClick={() => { if (!begun) startBlank(); onBegin(); }}>{begun ? "Continue setting up" : "Set up with my numbers"}</Btn>
        <Btn onClick={() => { openSample(); go("overview"); startGuide(); }}>Look around with a sample</Btn>
      </Acts>
      <Rows><Row onClick={() => { openSample(); go("overview"); show({ demo: true }); }}>Watch the demo</Row>
        <FileButton as={Row} accept=".json,application/json" onText={restoreFrom}>Open a backup</FileButton>
        {begun && <Row onClick={() => { startBlank(); onBegin(); }}>Start over</Row>}</Rows>
      <P size="d" className="mt-12">No bank to connect, and your numbers stay on your computer. Free and educational, not investment, tax or legal advice. Read the <Link onClick={() => openModal("terms")}>terms</Link> and the <Link onClick={() => openModal("sources")}>sources</Link>.</P>
    </div></main>
  );
}

/* One setup answer. Nothing looks picked or filled in until the person says so, and a typed 0 stays on screen, since in setup
   it means "none" and an empty box means "not sure". A save from before Cairn kept track of answers can't tell the two apart, so a 0 there is
   only a faint hint of what's counted. A standard assumption goes back to the usual number when it's emptied, as it does on a page.
   also: what an amount typed here says as well, as {field: value}. Emptying the box takes that back too. */
function Q({ name, label, sub, also, className }) {
  const s = useStore(), f = FIELDS[name], path = "profile." + name, said = known(s, name), called = label || f.label, value = said ? s.profile[name] : "";
  const pick = (v) => { if (v !== "") set(path, v, f.label); }, along = (from) => Object.fromEntries(Object.keys(also || {}).map((k) => ["profile." + k, from[k]]));
  return (
    <FieldCell name={name} label={label} sub={sub} className={className}>
      {f.kind !== "choice" ? <Control name={name} says={called} value={s.profile[name]} blank={!said} zero={!!s.answered} onChange={(v, emptied) => (!emptied ? (also && v ? apply({ [path]: v, ...along(also) }, f.label) : set(path, v, f.label)) : f.usual ? set(path, C.defaultState().profile[name], f.label) : clear(path, f.label, along(C.defaultState().profile)))} />
        : f.options.length <= 3 ? <Seg label={called} value={value} options={f.options} onChange={pick} />
        : <Select label={called} value={value} options={said ? f.options : [["", "Choose"], ...f.options]} onChange={pick} />}
    </FieldCell>
  );
}
const More = ({ open, children }) => <Rows><Fold label="More details" open={open}><Boxes>{children}</Boxes></Fold></Rows>;

/* One balance for the account, or the sum of the holdings once they're listed. They're changed in their own list. */
function Brokerage({ s }) {
  const h = s.holdings.find((x) => x.id === LUMP), total = s.holdings.reduce((a, x) => a + num(x.shares) * num(x.price || x.avgCost), 0);
  return <>
    {lumpOnly(s) ? <Cell id="f-holdings" label="Brokerage balance" note={total > 0 && "Counted as US stocks until you list what it holds on Accounts"}><NumberBox label="Brokerage balance" value={h ? h.price : 0} blank={!h || !num(h.price)} onChange={(v) => edit((d) => setLump(d, v), "Brokerage balance", "lump")} /></Cell>
    : <Shown id="f-holdings" to={["accounts", "brokerage"]} label="Brokerage balance" sub="Change the list on Accounts">{money(total)}</Shown>}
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
    go("overview"); if (gone) toast(gone, true); if (!again) startGuide();
  };
  const jump = (to) => { if (!leave()) return; warned.current = null; setStep(to); if (!again) window.scrollTo(0, 0); };
  const isOn = (k) => on.includes(k) || added.includes(k), qs = (...names) => names.filter(isOn).map((n) => <Q key={n} name={n} />);
  const plus = (list) => { const left = list.filter(([k]) => !isOn(k)); return left.length > 0 && <Adds list={left} add={(k) => setAdded([...added, k])} />; };
  // Money that counts always has its box, whatever the plan type says now.
  const works = p.planType !== "none", more = MORE[id].includes(field), side = ["401k", "403b", "tsp"].includes(p.planType), k457 = side || num(p.k457Balance) > 0 || field === "k457Balance", work = job || works;
  const body = {
    you: () => <><Boxes><Field name="age" />{again ? <Q name="filingStatus" /> : <Field name="filingStatus" />}{qs("partnerAge", "kids")}<Field name="stateCode" />{shown(s).you.includes("localTaxPct") && <Q name="localTaxPct" />}</Boxes>{!shown(s).you.includes("localTaxPct") && again && <More open={more}><Q name="localTaxPct" /></More>}</>,
    work: () => <>
      <Boxes>{qs("income", "seIncome", "partnerIncome", "taxFreeMonthly")}</Boxes>{plus([["seIncome", "Side work or a business"], ["taxFreeMonthly", "Tax-free income"]])}
      {(work || k457 || isOn("k401Balance")) && <><h2 className="h3">Your plan at work</h2><Boxes>
        {work && <Field name="planType" sub="At your job now" />}
        {works && <Cell id="f-planName" label="Employer" note="Cairn knows how the match works at over 100 large employers"><PlanPicker s={s} /></Cell>}
        {(works || isOn("k401Balance")) && <Q name="k401Balance" />}
        {works && <>
          <Q name={p.planType === "sep" ? "profitSharingPct" : "k401DeferralPct"} />
          {p.planType !== "sep" && <MatchFields />}
        </>}
        {!work && k457 && <Q name="k457Balance" />}
      </Boxes></>}
      {works && <PlanDoubt s={s} />}
      {work && <More open={more}><Q name="raisePay" />{num(p.raisePay) > 0 && <Q name="raiseYear" />}{works && <><Q name="k401ContribRothPct" /><Q name="k401RothPct" /><Q name="planAfterTax" /></>}{k457 && <Q name="k457Balance" />}{side && <Q name="k457DeferralPct" />}</More>}
    </>,
    spend: () => <>
      <Boxes>{qs("essentialMonthly", "totalMonthly", "healthPremiumMonthly")}<Q name="cash" /></Boxes>
      {totalLow(s) && spent(p) && <p className="d text-warn">Your total is lower than your essentials, so Cairn will use {money(p.essentialMonthly)} for both.</p>}
      <h2 className="h3">What you owe</h2>
      <div id="f-debts" data-note="The rate decides what to pay first"><DebtRows s={s} /></div>
    </>,
    have: () => <Have s={s} added={added} setAdded={setAdded} more={more} />,
    retire: () => <Retire s={s} free={free} qs={qs} plus={plus} more={more} again={again} jump={(to) => jump(STEPS.findIndex(([x]) => x === to))} />,
  }[id]();
  const note = <Foot of={box}>{!again && (step ? "Enter 0 for none, and leave blank what you don't know." : "Rough numbers are fine. Enter 0 for none, and leave blank what you don't know.")}</Foot>;
  if (again) return (
    <div ref={box} onKeyDown={onEnter} onInput={() => { warned.current = null; }}>
      <div role="group" aria-label="Groups" className="groups">{STEPS.map(([x, , short], i) => <button key={x} type="button" aria-pressed={i === step} onClick={() => i !== step && jump(i)}>{short}</button>)}</div>
      {body}
      <div className="form-foot">{note}<Btn kind="primary" onClick={onClose}>Done</Btn></div>
    </div>
  );
  return (
    <div ref={box} onKeyDown={onEnter} onInput={() => { warned.current = null; }} className="shell first"><div className="page">
      <div className="setup-top"><span className="brand"><Logo />Cairn</span><Btn small className="ml-auto" onClick={() => finish(true)}>Skip for now</Btn></div>
      <div className="setup-at"><span className="setup-bar" aria-hidden="true">{STEPS.map(([x], i) => <i key={x} className={cx(i <= step && "on")} />)}</span><span>{step + 1} of {STEPS.length}</span></div>
      <h1 className="h2">{id === "work" && free ? "Your pay" : name}</h1>
      {body}
      {note}
      <Acts>
        <Btn kind="primary" onClick={() => (last ? finish() : jump(step + 1))}>{last ? "See my plan" : "Continue"}</Btn>
        <Btn onClick={() => (step ? jump(step - 1) : refused() || onClose())}>{step ? "Back" : "Back to start"}</Btn>
      </Acts>
    </div></div>
  );
}
/* What else can go on a screen, each a press away. */
const Adds = ({ list, add }) => <div className="adds" role="group" aria-label="Add">{list.map(([k, label]) => <Add key={k} onClick={() => add(k)}>{label}</Add>)}</div>;

/* What someone has shows as they add it, the way Accounts does it. "None of these" is an answer; walking past isn't. */
function Have({ s, added, setAdded, more }) {
  const p = s.profile, kinds = kindsFor(s), open = kinds.filter((k) => k.has(s) || added.includes(k.id)), rest = kinds.filter((k) => !open.includes(k)), ids = open.map((k) => k.id), none = noneLeft(s, ids), both = ids.includes("roth") && ids.includes("trad");
  const their = ["partnerK401Balance", ...(p.partnerPlanType === "sep" ? ["partnerProfitSharingPct"] : ["partnerDeferralPct", "partnerMatchRatePct", "partnerMatchCapPct"])];
  const inside = {
    roth: () => <><Q name="iraRothBalance" sub="" /><Q name="iraAnnualContrib" sub={both ? "Traditional and Roth together" : undefined} also={num(p.iraAnnualContrib) > 0 ? undefined : { iraContribType: "roth" }} />{both && num(p.iraAnnualContrib) > 0 && <Q name="iraContribType" />}</>,
    trad: () => <><Q name="iraBalance" />{!ids.includes("roth") && <Q name="iraAnnualContrib" also={{ iraContribType: "traditional" }} />}</>,
    extra: () => <div id="f-extraAccounts" className="boxes-all"><ExtraRows s={s} /></div>,
    hsa: () => <><Q name="hsaType" />{(known(s, "hsaType") || num(p.hsaBalance) > 0) && <><Q name="hsaBalance" label="HSA balance" />{(p.hsaType !== "none" || num(p.hsaAnnualContrib) > 0) && <Q name="hsaAnnualContrib" />}</>}</>,
    brokerage: () => <Brokerage s={s} />,
    home: () => <><Q name="homeValue" /><Q name="propertyTax" /></>, car: () => <Q name="vehicleValue" />,
    theirs: () => <><Q name="partnerPlanType" />{their.filter((n) => (known(s, "partnerPlanType") && p.partnerPlanType !== "none") || (n === "partnerK401Balance" && num(p[n]) > 0)).map((n) => <Q key={n} name={n} />)}</>,
    theirRoth: () => <><Q name="partnerIraRothBalance" /><Q name="partnerIraAnnualContrib" /></>, theirTrad: () => <Q name="partnerIraBalance" />,
  };
  return <>
    {open.map((k) => <div key={k.id} className="boxes" role="group" aria-label={k.name}>{inside[k.id]()}</div>)}
    {rest.length > 0 && <Adds list={rest.map((k) => [k.id, k.name])} add={(k) => { setAdded([...added, k]); if (k === "extra") addExtra(); }} />}
    {rest.length > 0 && s.answered && (none ? <p className="d mt-4" role="status">{open.length ? "Got it, nothing else." : "Got it, none of these."}</p> : <Btn small className="mt-4" onClick={() => apply(nonePatch(s, ids), "None of these")}>{open.length ? "Nothing else" : "None of these"}</Btn>)}
    {(more || num(p.iraAnnualContrib) > 0) && !(both && num(p.iraAnnualContrib) > 0) && <More open={more}><Q name="iraContribType" /></More>}
  </>;
}

function Retire({ s, free, qs, plus, more, again, jump }) {
  const p = s.profile, year = Math.round((num(p.totalMonthly) * 12) / 1000) * 1000, blank = again ? [] : unfinished(s).core.map((x) => stepFor(x.at)), waits = STEPS.filter(([x]) => x !== "retire" && blank.includes(x)), rest = ["ssBenefitAt67", "ssClaimAge", ...(p.filingStatus === "mfj" ? ["partnerRetireAge", "partnerSsAt67", "partnerSsClaimAge"] : []), "retireStateCode"].filter((k) => !shown(s).retire.includes(k));
  return <>
    <Boxes><Q name="retireAge" sub={free ? "When you stopped working, or will" : undefined} /><Q name="goalAnnualSpend" />{qs("partnerRetireAge")}
      {shown(s).retire.filter((k) => ["spendHasMortgage", "ssBenefitAt67", "ssClaimAge", "partnerSsAt67"].includes(k)).map((k) => <Q key={k} name={k} />)}{qs("pensionMonthly")}{num(p.pensionMonthly) > 0 && <><Q name="pensionAge" /><Q name="pensionRises" /></>}
      <Q name="risk" sub="How much you're comfortable keeping in stocks. The check on Investing can suggest one" /></Boxes>
    {!known(s, "goalAnnualSpend") && year > 0 && <p className="d mt-4">You spend about {money(year)} a year now. <Link onClick={() => set("profile.goalAnnualSpend", year, "Retirement spending")}>Use {money(year)}</Link>.</p>}
    {plus([["pensionMonthly", "A pension"]])}
    {rest.length > 0 && <More open={more}>{rest.map((k) => <Q key={k} name={k} sub={k === "ssBenefitAt67" ? "From your statement at ssa.gov. Until you add it, Cairn estimates it from your pay" : undefined} />)}</More>}
    {waits.length > 0 && <p className="d mt-6">Some results will wait. Still blank: {waits.map(([x, name], i) => <span key={x}>{i > 0 && (i === waits.length - 1 ? " and " : ", ")}<N long onClick={() => jump(x)}>{inline(name)}</N></span>)}.</p>}
  </>;
}
