/* The monthly check-in (core/checkin.js): the card on Overview, the dialog the balances are typed in, and what they show. */
import { useRef, useState } from "react";
import { lay, num, money, plural } from "../core/engine.js";
import { edit, canUndo } from "../core/store.js";
import { useUI, show, go, editAnswer, openModal, cheer, toast } from "../core/ui.js";
import { rowsFor, withBalances, list, before, checkedIn, goingIn, outcome, sinceStart, progress, isDue, isFix, canCheck, nextDay, dayOf, gaps } from "../core/checkin.js";
import { readPositions, placesFor, matchUp, fillFrom, extraIn, settle, basisFrom, basisAfter } from "../core/positions.js";
import { stopped } from "../core/fields.js";
import { LUMP } from "../core/fit.js";
import { Btn, Card, FileButton, Link, Modal, NumberBox, Row, Seg, Select, nextOnEnter, cx } from "../ui/kit.jsx";
import { ProgressChart } from "../ui/charts.jsx";

const signed = (v) => (v < 0 ? "-" : "+") + money(Math.abs(v));

export function CheckInCard({ s }) {
  const x = outcome(s), due = isDue(s), first = list(s)[0], line = x && progress(s);
  if (!first) return null;
  const [title, text] = due ? ["Time for your monthly check-in", `Your last balances are from ${dayOf(list(s)[list(s).length - 1].at)}. Type in what each account says today, and Cairn shows whether you're keeping up with your plan. It takes about a minute.`]
    : x ? [x.title, x.todo.title === "Nothing to change" ? x.sub : `${x.sub} ${x.todo.title}.`]
    : ["Your monthly check-in", `Come back around ${dayOf(nextDay(s))} and type in your new balances. Cairn will show whether you're keeping up with your plan.`];
  return (
    <section id="checkin" className="card" aria-labelledby="checkin-title">
      <div className={cx("grid items-center gap-x-8 gap-y-3", line && "md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]")}>
        <div>
          <h2 id="checkin-title" className={cx("font-semibold leading-6", x && !due ? "text-lg" : "text-[15px]")}>{title}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{text}</p>
          {(due || x || canCheck(s)) && <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">{due || !x ? <Btn small kind="soft" onClick={() => openModal("checkin")}>Check in</Btn> : <><Btn small kind="soft" onClick={() => openModal("checkin:result")}>See why</Btn><Link onClick={() => openModal("checkin")}>{isFix(s) ? "Change a balance" : "Check in again"}</Link></>}{due && x && <Link onClick={() => openModal("checkin:result")}>See the last one</Link>}</div>}
        </div>
        {line && <div className="max-md:hidden"><ProgressChart {...line} height={118} /></div>}
      </div>
    </section>
  );
}

/* A broker's file, read here on the page, and which of your accounts each one in it is. file: { accounts, to, skip }. */
function FromFile({ s, file, fill, basis, places, onChange }) {
  const [how, setHow] = useState(false), [trouble, setTrouble] = useState(""), old = file && file.accounts.map((a) => a.at).filter((at) => at && Date.now() - at > 3 * 864e5).sort()[0];
  const open = (text) => {
    const got = readPositions(text); setTrouble(got.problem); if (got.problem) return;
    const fresh = got.accounts.map((a) => ({ ...a, at: got.at })), accounts = (file ? file.accounts.filter((a) => !fresh.some((x) => x.id === a.id)) : []).concat(fresh);
    onChange({ skip: [], ...file, accounts, to: matchUp(s, accounts, places, file && file.to) }, true);
  };
  const pick = <FileButton small accept=".csv,text/csv" onText={open}>{file ? "Add another file" : "Fill in from a Fidelity or Schwab file"}</FileButton>;
  return (
    <section className="mt-3 rounded-xl bg-soft px-4 py-3 text-[13px]" aria-label="Fill in from a file">
      {file && <><h3 className="text-sm font-semibold">In your file</h3>
        {file.accounts.map((a) => <div key={a.id} data-account={a.name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line py-2"><div className="min-w-0 flex-1 basis-24"><div className="font-medium">{a.name}</div><div className="text-xs text-muted">{money(a.total)}</div></div>
          <Select label={`Where ${a.name} goes`} className="w-44 sm:w-52" value={file.to[a.id] ?? "?"} options={[...(file.to[a.id] === undefined ? [["?", "Choose one"]] : []), ...places.map((p) => [p.to, p.title + (p.fresh ? ", new" : "")]), ["", "Leave it out"]]} onChange={(to) => onChange({ ...file, to: { ...file.to, [a.id]: to } })} /></div>)}
        {old > 0 && <p className="mt-2 text-warn">These balances are from {dayOf(old)}. Download a new file for today's.</p>}
        {fill.cash >= 1 && <p className="mt-2 text-muted">{money(fill.cash)} of cash sits in your brokerage account. Count it under Cash if you haven't.</p>}
        {fill.odd >= 1 && <p className="mt-2 text-muted">{money(fill.odd)} is in something without a ticker, such as an option or a bond, so it isn't filled in.</p>}
        {basis != null && <p className="mt-2 text-muted">It says you paid {money(basis)} for what's in your brokerage account. Cairn will use that for the tax on selling.</p>}</>}
      <div className={cx("flex flex-wrap items-center gap-x-4 gap-y-2", file && "mt-3")}>{pick}{file ? <Link onClick={() => { setTrouble(""); onChange(null); }}>Take the file out</Link> : <Link aria-expanded={how} onClick={() => setHow(!how)}>Where to get it</Link>}</div>
      <p className="mt-2 text-muted">Untested with a real file from either one, so check what it fills in.</p>
      <p aria-live="polite" className={cx("mt-2 text-warn", !trouble && "sr-only")}>{trouble}</p>
      {how && !file && <div className="mt-2 space-y-1.5 text-muted"><p>At Fidelity, open Positions with all accounts showing. Click the three dots, then Download.</p><p>At Schwab, open Accounts, then Positions. Pick all accounts and click Export near the top right.</p><p>Cairn reads the file on this computer and doesn't send it anywhere.</p></div>}
    </section>
  );
}

/* What's typed so far is kept while the page is open, so closing the dialog by accident loses nothing. */
const NEW = { typed: {}, said: "", by: 0, file: null };
const today = (rows) => Object.fromEntries(rows.flatMap((r) => r.boxes).filter(([, , , now]) => now != null).map(([key, , , now]) => [key, now]));
export function CheckInDialog({ s, close }) {
  const { checkin } = useUI(), last = list(s)[list(s).length - 1], fix = isFix(s), form = useRef(null), [note, setNote] = useState(null);
  const draft = checkin && checkin.sample === !!s.isDemo ? checkin : fix ? { ...NEW, typed: today(rowsFor(s)), said: last.said || "", by: Math.abs(num(last.by)) } : NEW, { typed: mine, said, by, file } = draft;
  const laid = (f) => { const rows = rowsFor(s, f ? Object.values(f.to) : []); return { rows, fill: f && fillFrom(s, f.accounts, f.to, rows) }; }, { rows, fill } = laid(file), adds = fill ? fill.adds.filter((x) => !file.skip.includes(x.symbol)) : [];
  const prev = before(s).slice(-1)[0], since = prev && dayOf(prev.at), due = prev ? goingIn(s, prev.at, Date.now()) : null, wait = gaps(s), living = due < 0 || stopped(s), homeless = !living && num(s.profile.planMonthlyContrib) > 0 && !s.holdings.length;
  // What the file has that wasn't listed comes out of "Everything else" by itself, unless they say more went in. Its box shows what's left, and what they type there wins.
  const rest = `h|${s.holdings.findIndex((h) => h.id === LUMP)}|price`, covers = !!file && Object.values(file.to).includes("brokerage") && rows.some((r) => r.boxes[0][0] === rest), told = said === "more" && !living ? num(by) : 0, found = covers ? extraIn(s, mine, adds, last ? (num(s.profile.planMonthlyContrib) * 12 * (Date.now() - last.at)) / (365.25 * 864e5) : 0, told) : null, given = mine[rest] !== undefined, typed = found ? { [rest]: found.left, ...mine } : mine;
  const put = (change) => { setNote(null); show({ checkin: { ...draft, ...change, sample: !!s.isDemo } }); }, type = (key, v, emptied) => { const next = { ...mine }; if (emptied) delete next[key]; else next[key] = v; put({ typed: next }); };
  // What everything will look like, for the boxes filled in so far.
  const filled = () => { const next = withBalances(s, Object.fromEntries(rows.flatMap((r) => r.boxes).filter(([key]) => typed[key] !== undefined).map(([key]) => [key, typed[key]])), found && !given ? found.out : undefined); if (file) settle(next, adds); return next; }, basis = file ? basisFrom(filled(), file.accounts, file.to) : null;
  // A new file's numbers go in the boxes. Moving an account to another place only changes what the file had filled in.
  const useFile = (next, opened) => { const was = fill ? fill.typed : {}, now = next ? laid(next).fill.typed : {}, out = { ...mine }; delete out[rest]; for (const k in was) if (out[k] === was[k]) delete out[k]; for (const k in now) if (out[k] === undefined || (opened && now[k] !== was[k])) out[k] = now[k]; put({ file: next, typed: out }); }, skipping = (skip) => { const out = { ...mine }; delete out[rest]; put({ file: { ...file, skip }, typed: out }); };   // with another holding in or out, what's left is another amount
  const blank = rows.flatMap((r) => r.boxes).filter(([key]) => typed[key] === undefined).map(([key]) => key), moved = ["less", "more"].includes(said), fresh = !fix && last && num(s.balancesAt) - last.at > 864e5 && blank.length > 0;
  const finish = () => {
    const lost = file && file.accounts.find((a) => file.to[a.id] === undefined);
    if (lost) { setNote([`Choose where ${lost.name} goes, or leave it out.`]); form.current.querySelector(`[data-account="${CSS.escape(lost.name)}"] select`).focus(); return; }
    if (blank.length) { const box = form.current.querySelector(`[data-box="${CSS.escape(blank[0])}"] input`); setNote([`${plural(blank.length, "balance")} still blank. Press Same for any that hasn't changed.`]); if (box) box.focus(); return; }
    if (moved && !(by > 0)) { setNote(["Type how much, or pick Yes if it went in as planned."]); form.current.querySelector("[data-box=by] input").focus(); return; }
    const next = filled(), paid = basis ?? basisAfter(s, next); if (file) next.fileAccounts = { ...s.fileAccounts, ...file.to }; if (paid !== num(s.profile.brokeragePaid)) lay(next, { "profile.brokeragePaid": paid }); next.checkins = checkedIn(next, { said, by: moved ? ((said === "less") === !living ? -by : by) : 0 }, Date.now(), s);
    const x = outcome(next);
    if (x && x.odd && !(note && note[1])) { setNote([`Your investments moved ${money(Math.abs(x.market - x.hoped))} further than your plan expects in ${plural(x.days, "day")}, which is more than the market usually does. Look for a typo above, or add any money that moved in or out.`, true]); return; }
    edit((d) => { if (!next.unsure) delete d.unsure; Object.assign(d, next); }, "Check-in"); show({ checkin: null, modal: "checkin:result" }); cheer();
  };
  const line = (r, i) => {
    const same = r.boxes.every(([, , , now]) => now != null), full = r.boxes.every(([key]) => typed[key] !== undefined), read = fill && r.boxes.every(([key]) => key in fill.typed && typed[key] === fill.typed[key]), gone = fill && fill.gone.includes(r.boxes[0][0]), part = covers && r.boxes[0][0] === rest;
    return (
      <div key={r.id + i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line py-2 last:border-0">
        <div className="min-w-0 flex-1 basis-32"><div className="font-medium">{r.title}</div><div className="text-xs text-muted">{same ? `${r.boxes.length > 1 || r.boxes[0][2] === "count" ? `${num(r.boxes[0][3]).toLocaleString("en-US")} shares, ` : "Was "}${money(r.worth)}` : "Not entered yet"}{read && ", now from your file"}{gone && ". Not in your file. Type 0 if you sold it."}</div></div>
        <div className="ml-auto flex items-end gap-2">
          {same && <button type="button" aria-label={`Same, ${r.title}`} className={cx("link self-center px-1 text-xs", full && !(part && typed[rest] !== r.boxes[0][3]) && "invisible")} onClick={() => put({ typed: { ...mine, ...Object.fromEntries(r.boxes.map(([key, , , now]) => [key, now])) } })}>Same</button>}
          {r.boxes.map(([key, label, kind]) => <label key={key} data-box={key} className="block text-2xs text-muted">{label !== r.title && <span className="mb-0.5 block">{label}</span>}<NumberBox live label={label === r.title ? r.title : `${r.title} ${label.toLowerCase()}`} kind={kind} className={r.boxes.length > 1 ? "w-24" : "w-32"} value={typed[key]} blank={typed[key] === undefined} onChange={(v, emptied) => type(key, v, emptied)} /></label>)}
        </div>
        {part && !given && <p className="basis-full text-xs text-muted">{found && told ? `The new money you typed below counts as buying the extra ${money(found.extra)} in your file. If it went to another account, type ${money(Math.max(0, r.worth - found.extra))} here.` : found ? `The extra ${money(found.extra)} in your file comes out of here${due != null && !living ? ", unless you say below that it's new money." : ". Press Same if you bought it with new money."} ` : ""}{found && (told || found.extra >= r.worth) ? "" : "Type 0 if the file is the whole account."}</p>}
      </div>
    );
  };
  const own = rows.filter((r) => !r.owe), owe = rows.filter((r) => r.owe), much = money(Math.round(Math.abs(due || 0) / 10) * 10 || Math.abs(due || 0));
  return (
    <Modal title="Monthly check-in" onClose={close} foot={<><p aria-live="polite" className={cx("basis-full text-[13px] text-warn", !note && "sr-only")}>{note && note[0]}</p><Btn kind="primary" onClick={finish}>{note && note[1] ? "The numbers are right" : "See how you're doing"}</Btn></>}>
      <div ref={form} onKeyDown={nextOnEnter(() => finish())}>
        <p className="text-[13px] text-muted">Type what each one says today.{fresh && <> You've changed some balances since {dayOf(last.at)}. <Link className="!text-[13px]" onClick={() => put({ typed: today(rows) })}>Use what's on Accounts</Link></>}</p>
        <FromFile s={s} file={file} fill={fill} basis={basis} places={placesFor(s, rowsFor(s))} onChange={useFile} />
        <h3 className="mt-4 font-semibold">What you own</h3>{own.map(line)}
        {fill && fill.adds.map((x) => { const out = file.skip.includes(x.symbol); return <Row key={x.symbol} className="!py-2.5" label={<span className="font-medium text-ink">{x.symbol}</span>} sub={out ? "Left out" : `New from your file, ${x.shares.toLocaleString("en-US")} shares at ${x.price.toLocaleString("en-US", { style: "currency", currency: "USD" })}`}><Link className="mr-4" aria-label={`${out ? "Put back" : "Leave out"} ${x.symbol}`} onClick={() => skipping(out ? file.skip.filter((k) => k !== x.symbol) : [...file.skip, x.symbol])}>{out ? "Put it back" : "Leave it out"}</Link>{!out && money(x.value)}</Row>; })}
        {owe.length > 0 && <><h3 className="mt-5 font-semibold">What you owe</h3>{owe.map(line)}</>}
        {prev && due != null && <section className="mt-5"><h3 className="font-semibold">{due ? `Did about ${much} ${living ? "come out" : "go in"}?` : "Did you move any money?"}</h3>
          <p className="mb-2 mt-0.5 text-[13px] text-muted">{due ? (living ? `That's what your plan has taken from savings to live on since ${since}.` : `That's what your plan has going into your investments since ${since}, counting anything from an employer.`) : `Your plan has nothing going into your investments since ${since}.`}</p>
          <Seg label="Did the planned amount go through" value={said} options={due ? [["yes", "Yes"], ["less", "Less"], ["more", "More"]] : [["yes", "No"], ["more", "I put some in"], ["less", "I took some out"]]} onChange={(v) => put({ said: v })} />
          {moved && <div className="mt-2 flex flex-wrap items-center justify-between gap-2" data-box="by"><span className="min-w-0 flex-1 basis-48 text-[13px]">{!due ? "How much?" : `How much ${said}?`} <span className="text-muted">{living ? "" : said === "more" ? "Count a bonus, a rollover, or cash you moved over." : due ? "Count anything you took out." : ""}</span></span><NumberBox live label="How much" value={by} blank={!by} onChange={(v) => put({ by: v })} /></div>}
          {!said && <p className="mt-2 text-xs text-muted">Not sure? Skip this, and Cairn goes by your plan.</p>}
        </section>}
        {prev && wait && <p className="mt-4 rounded-xl bg-soft px-3 py-2 text-[13px]">Cairn can't compare these with your plan until you add {wait.words}. <Link className="!text-[13px]" onClick={() => go(...wait.go.slice(1))}>{wait.go[0]}</Link></p>}
        {homeless && <p className="mt-4 rounded-xl bg-soft px-3 py-2 text-[13px]">Your plan has {money(s.profile.planMonthlyContrib)} a month of extra investing, and no brokerage account is entered. If that's where it goes, add the account first. <Link className="!text-[13px]" onClick={() => editAnswer("holdings")}>Add it</Link></p>}
      </div>
    </Modal>
  );
}

export function CheckInResult({ s, close }) {
  const x = outcome(s), line = x && progress(s), whole = x && x.kind === "plan" && sinceStart(s), [span, setSpan] = useState("last"), fix = isFix(s), earlier = list(s).slice(0, -1).reverse();
  if (!x) return <Modal title="Your check-in" onClose={close} foot={<Btn kind="primary" onClick={close}>Done</Btn>}><p>Your starting point is saved. Check in again in a month.</p></Modal>;
  const { here, todo } = x, [act, ...to] = todo.go || [], rows = span === "all" && whole ? whole.rows : x.rows, done = () => { close(); if (fix) toast(`Next check-in around ${dayOf(nextDay(s))}.`, canUndo() === "Check-in"); };
  return (
    <Modal title={`Your check-in, ${dayOf(here.at)}`} onClose={done} foot={<>{fix && <Btn onClick={() => openModal("checkin")}>Change a balance</Btn>}<Btn kind="primary" onClick={done}>Done</Btn></>}>
      <h3 className="text-[22px] font-semibold leading-7 tracking-tight">{x.title}</h3>
      <p className="mt-1 text-[13px] text-muted">{x.sub}</p>
      <div className="mt-4 rounded-xl bg-soft px-4 py-3"><div className="font-semibold">{todo.title}</div><p className="mt-0.5 text-[13px]">{todo.text}</p>{act && <Btn small className="mt-2" onClick={() => go(...to)}>{act}</Btn>}</div>
      {rows.length > 0 && <section className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">What moved it</h3>{whole && <Seg label="Since" value={span} options={[["last", `Since ${x.since}`], ["all", `Since ${whole.since}`]]} onChange={setSpan} />}</div>
        <div className="mt-1">{rows.map((r, i) => <Row key={r.label} label={r.label} sub={r.sub}>{i ? signed(r.v) : money(r.v)}</Row>)}<Row label="Invested now" strong>{money(here.inv)}</Row></div>
        {x.notes.map((n) => <p key={n} className="mt-2 text-xs text-muted">{n}</p>)}
      </section>}
      {line && <section className="mt-5"><h3 className="mb-2 font-semibold">You and your plan so far</h3><ProgressChart {...line} /><p className="mt-1.5 text-xs text-muted">The plan is hypothetical. It grows {line.rate.toFixed(1)}% a year, which is your plan's growth plus 2% for rising prices, and adds what you have going in.</p></section>}
      <section className="mt-5"><h3 className="font-semibold">Cash and debts since {x.since}</h3>
        <Row label="Cash" sub={money(here.cash)}>{x.cash ? signed(x.cash) : "Same"}</Row>
        {(here.owe > 0 || x.owe !== 0) && <Row label="What you owe" sub={here.owe > 0 ? money(here.owe) : "Nothing left"}><span className={cx(x.owe > 0 && "text-warn")}>{x.owe ? signed(x.owe) : "Same"}</span></Row>}
      </section>
      {earlier.length > 1 && <details className="mt-4"><summary className="link w-fit text-xs">Earlier check-ins</summary><div className="mt-1">{earlier.map((k) => <Row key={k.at} label={dayOf(k.at)} sub={k.plan == null ? "" : Math.abs(k.inv - k.plan) < 1 ? "On your plan" : `${money(Math.abs(k.inv - k.plan))} ${k.inv > k.plan ? "ahead of" : "behind"} your plan`}>{money(k.inv)}</Row>)}</div></details>}
    </Modal>
  );
}
