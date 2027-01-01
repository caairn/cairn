/* The monthly check-in (core/checkin.js): what Overview says of it, the dialog the balances are typed in, and what they show. */
import { useRef, useState } from "react";
import { lay, num, money, plural } from "../core/engine.js";
import { edit, canUndo } from "../core/store.js";
import { useUI, show, go, editAnswer, openModal, cheer, toast } from "../core/ui.js";
import { rowsFor, withBalances, list, before, checkedIn, goingIn, outcome, sinceStart, progress, isDue, isFix, canCheck, nextDay, dayOf, gaps } from "../core/checkin.js";
import { readPositions, placesFor, matchUp, fillFrom, extraIn, settle, basisFrom, basisAfter } from "../core/positions.js";
import { loan, stopped } from "../core/fields.js";
import { LUMP } from "../core/fit.js";
import { Acts, Aside, Btn, FileButton, Link, Modal, NumberBox, P, Seg, Select, T, nextOnEnter, cx, Boxes, Cell, Fold, Rows } from "../ui/kit.jsx";
import { ProgressChart } from "../ui/charts.jsx";

/* How far the investments are from the line the plan drew, for the row on Overview. */
export const aheadOfPlan = (s) => { const x = outcome(s); return x && x.kind === "plan" && x.verdict !== "near" && !isDue(s) ? { by: x.gap } : null; };
/* Checking in again is always possible once there's something to compare with. When it's due, the line below says so and has the button. */
export const checkInLink = (s) => list(s)[0] && !isDue(s) && canCheck(s) && ["checkin", outcome(s) ? (isFix(s) ? "Change a check-in balance" : "Check in again") : "Check in"];
export function CheckInLine({ s }) {
  const x = outcome(s), all = list(s);
  if (!all[0]) return null;
  if (!isDue(s)) return x ? null : <P size="d" id="checkin">Next check-in: <strong className="text-ink">{dayOf(nextDay(s))}</strong></P>;
  return <section id="checkin" className="card mt-7"><h2 className="h2">Time for your monthly check-in</h2><P size="d">Your last balances are from {dayOf(all[all.length - 1].at)}.</P><Acts><Btn onClick={() => openModal("checkin")}>Check in</Btn>{x && <Btn onClick={() => openModal("checkin:result")}>See the last one</Btn>}</Acts></section>;
}
/* What the last one showed, as a row for "Also here". Before a second one there's nothing to compare. */
export function checkInRow(s) {
  const x = outcome(s), vs = aheadOfPlan(s);
  if (!x || isDue(s)) return null;
  return [vs ? `${money(Math.abs(vs.by))} ${vs.by >= 0 ? "ahead of" : "behind"} your plan` : x.title, () => openModal("checkin:result"), "", (vs ? "At your last check-in" : x.sub.replace(/\.$/, "")) + (x.todo.title !== "Nothing to change" ? `. ${x.todo.title}` : "")];
}

/* A broker's file, read here on the page, and which of your accounts each one in it is. file: { accounts, to, skip }. */
function FromFile({ s, file, fill, basis, places, onChange }) {
  const [trouble, setTrouble] = useState(""), old = file && file.accounts.map((a) => a.at).filter((at) => at && Date.now() - at > 3 * 864e5).sort()[0];
  const open = (text) => {
    const got = readPositions(text); setTrouble(got.problem); if (got.problem) return;
    const fresh = got.accounts.map((a) => ({ ...a, at: got.at })), accounts = (file ? file.accounts.filter((a) => !fresh.some((x) => x.id === a.id)) : []).concat(fresh);
    onChange({ skip: [], ...file, accounts, to: matchUp(s, accounts, places, file && file.to) }, true);
  };
  const pick = <FileButton small accept=".csv,text/csv" onText={open}>{file ? "Add another file" : "Fill in from a Fidelity or Schwab file"}</FileButton>;
  return (
    <section aria-label="Fill in from a file" className="mt-4">
      {file && <div className="aside"><h3 className="h2">In your file</h3>
        <Boxes className="mt-3">{file.accounts.map((a) => <div key={a.id} data-account={a.name}><Cell label={`${a.name}, ${money(a.total)}`}><Select label={`Where ${a.name} goes`} value={file.to[a.id] ?? "?"} options={[...(file.to[a.id] === undefined ? [["?", "Choose one"]] : []), ...places.map((p) => [p.to, p.title + (p.fresh ? ", new" : "")]), ["", "Leave it out"]]} onChange={(to) => onChange({ ...file, to: { ...file.to, [a.id]: to } })} /></Cell></div>)}</Boxes>
        {old > 0 && <p className="d !text-warn">These balances are from {dayOf(old)}. Download a new file for today's.</p>}
        {fill.cash >= 1 && <p className="d">{money(fill.cash)} of cash sits in your brokerage account. Count it under Cash if you haven't.</p>}
        {fill.odd >= 1 && <p className="d">{money(fill.odd)} is in something without a ticker, such as an option or a bond, so it isn't filled in.</p>}
        {basis != null && <p className="d">It says you paid {money(basis)} for what's in your brokerage account. Cairn will use that for the tax on selling.</p>}</div>}
      <div className="acts !mt-3">{pick}{file && <Btn small onClick={() => { setTrouble(""); onChange(null); }}>Take the file out</Btn>}</div>
      <p className="d !mt-2">Untested with a real file from either one, so check what it fills in.</p>
      <p aria-live="polite" className={cx("d !text-warn", !trouble && "sr-only")}>{trouble}</p>
      {!file && <Rows className="!mt-3"><Fold label="Where to get the file"><p className="d">At Fidelity, open Positions with all accounts showing. Click the three dots, then Download.</p><p className="d">At Schwab, open Accounts, then Positions. Pick all accounts and click Export near the top right.</p><p className="d">Cairn reads the file on this computer and doesn't send it anywhere.</p></Fold></Rows>}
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
    const was = (kind, now) => (kind === "count" ? num(now).toLocaleString("en-US") : money(now)), sayBox = ([key, label, kind]) => <div key={key} data-box={key} className="grow"><Cell label={r.boxes.length > 1 ? label : kind === "count" ? "Shares" : "Balance"}><NumberBox live label={label === r.title ? r.title : `${r.title} ${label.toLowerCase()}`} kind={kind} value={typed[key]} blank={typed[key] === undefined} onChange={(v, emptied) => type(key, v, emptied)} /></Cell></div>;
    return (
      <div key={r.id + i}><div className="line">
        <div className="line-name"><strong>{r.owe ? loan({ name: r.title }).replace(/^./, (c) => c.toUpperCase()) : r.title}</strong><span>{read && r.boxes.every(([, , , now]) => !num(now)) ? "New to Cairn" : same ? `Was ${r.boxes.map(([, , kind, now]) => was(kind, now)).join(" at ")}` : "Not entered yet"}{read && ", now from your file"}</span></div>
        {r.boxes.map(sayBox)}
        {same && <button type="button" aria-label={`Same, ${r.title}`} className={cx("btn btn-sm self-center", full && !(part && typed[rest] !== r.boxes[0][3]) && "invisible")} onClick={() => put({ typed: { ...mine, ...Object.fromEntries(r.boxes.map(([key, , , now]) => [key, now])) } })}>Same</button>}</div>
        {gone && <p className="line-note">Not in your file. Type 0 if you sold it.</p>}
        {part && !given && !found && <p className="line-note">Type 0 if the file is the whole account.</p>}
        {part && !given && found && <div className="line-note stack">{[[told, `The new money you typed below counts as buying the extra ${money(found.extra)} in your file. If it went to another account, type ${money(Math.max(0, r.worth - found.extra))} here.`], [!told, `The extra ${money(found.extra)} in your file comes out of here${due != null && !living ? ", unless you say below that it's new money." : ". Press Same if you bought it with new money."}${found.extra >= r.worth ? "" : " Type 0 if the file is the whole account."}`]].map(([on, words], k) => <p key={k} aria-hidden={!on || undefined}>{words}</p>)}</div>}
      </div>
    );
  };
  const own = rows.filter((r) => !r.owe), owe = rows.filter((r) => r.owe), much = money(Math.round(Math.abs(due || 0) / 10) * 10 || Math.abs(due || 0));
  return (
    <Modal title="Monthly check-in" wide onClose={close} foot={<><p aria-live="polite" className={cx("basis-full text-[17px] text-warn", !note && "sr-only")}>{note && note[0]}</p><Btn kind="primary" onClick={finish}>{note && note[1] ? "The numbers are right" : "See how you're doing"}</Btn></>}>
      <div ref={form} onKeyDown={nextOnEnter(() => finish())}>
        <p className="d">Type what each one says today.{fresh && <> You've changed some balances since {dayOf(last.at)}. <Link onClick={() => put({ typed: today(rows) })}>Use what's on Accounts</Link></>}</p>
        <div className="lines mt-5">{own.map(line)}
          {fill && fill.adds.map((x) => { const out = file.skip.includes(x.symbol); return <div key={x.symbol} className="line"><div className="line-name"><strong>{x.symbol}</strong><span>{out ? "Left out" : `New, ${x.shares.toLocaleString("en-US")} shares at ${x.price.toLocaleString("en-US", { style: "currency", currency: "USD" })}`}</span></div>{!out && <div className="line-sum"><strong>{money(x.value)}</strong></div>}<Btn small className="self-center" aria-label={`${out ? "Put back" : "Leave out"} ${x.symbol}`} onClick={() => skipping(out ? file.skip.filter((k) => k !== x.symbol) : [...file.skip, x.symbol])}>{out ? "Put it back" : "Leave it out"}</Btn></div>; })}
          {owe.map(line)}</div>
        <FromFile s={s} file={file} fill={fill} basis={basis} places={placesFor(s, rowsFor(s))} onChange={useFile} />
        {prev && due != null && <section className="mt-7"><h3 className="h2">{due ? `Did about ${much} ${living ? "come out" : "go in"}?` : "Did you move any money?"}</h3>
          <p className="d !mt-1.5">{due ? (living ? `What your plan has taken from savings since ${since}.` : `What your plan has going into your investments since ${since}, employer money included.`) : `Your plan has nothing going into your investments since ${since}.`}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4"><Seg label="Did the planned amount go through" value={said} options={due ? [["yes", "Yes"], ["less", "Less"], ["more", "More"]] : [["yes", "No"], ["more", "I put some in"], ["less", "I took some out"]]} onChange={(v) => put({ said: v })} />
          {moved && <div data-box="by"><Cell label={!due ? "How much?" : `How much ${said}?`}><NumberBox live label="How much" value={by} blank={!by} onChange={(v) => put({ by: v })} /></Cell></div>}</div>
          {moved && !living && <p className="d !mt-2">{said === "more" ? "Count a bonus, a rollover, or cash you moved over." : due ? "Count anything you took out." : ""}</p>}
          {!said && <p className="d !mt-2">Not sure? Skip this.</p>}
        </section>}
        {prev && wait && <Aside><T>{`Cairn can't compare these with your plan until you add ${wait.words}.`}</T> <Link onClick={() => go(...wait.go.slice(1))}>{wait.go[0]}</Link></Aside>}
        {homeless && <Aside><T>{`Your plan has ${money(s.profile.planMonthlyContrib)} a month of extra investing, and no brokerage account is entered. If that's where it goes, add the account first.`}</T> <Link onClick={() => editAnswer("holdings")}>Add it</Link></Aside>}
      </div>
    </Modal>
  );
}

export function CheckInResult({ s, close }) {
  const x = outcome(s), line = x && progress(s), whole = x && x.kind === "plan" && sinceStart(s), [span, setSpan] = useState("last"), fix = isFix(s), earlier = list(s).slice(0, -1).reverse();
  if (!x) return <Modal title="Your check-in" onClose={close} foot={<Btn kind="primary" onClick={close}>Done</Btn>}><p>Your starting point is saved. Check in again in a month.</p></Modal>;
  const { here, todo } = x, [act, ...to] = todo.go || [], rows = span === "all" && whole ? whole.rows : x.rows, done = () => { close(); if (fix) toast(`Next check-in around ${dayOf(nextDay(s))}.`, canUndo() === "Check-in"); };
  return (
    <Modal title={`Your check-in, ${dayOf(here.at)}`} onClose={done} foot={<><Btn kind="primary" onClick={done}>Done</Btn>{(fix || checkInLink(s)) && <Btn onClick={() => openModal("checkin")}>{fix ? "Change a balance" : "Check in again"}</Btn>}</>}>
      <h3 className="h2 !text-[30px]"><T>{x.title}</T>.</h3>
      <p className="c"><T>{x.sub}</T></p>
      <Aside><strong>{todo.title}.</strong> <T>{todo.text}</T>{act && <Acts className="!mt-3"><Btn small onClick={() => go(...to)}>{act}</Btn></Acts>}</Aside>
      {rows.length > 0 && <section className="mt-7"><h3 className="h3">What moved it</h3>{whole && <Seg label="Since" value={span} options={[["last", `Since ${x.since}`], ["all", `Since ${whole.since}`]]} onChange={setSpan} />}
        <ul className="sums">{rows.map((r, i) => <li key={r.label}><strong>{i ? (r.v < 0 ? "−" : "+") : ""}{money(Math.abs(r.v))}</strong> <span>{i ? r.label : "Invested before"}{r.sub && <small>{r.sub}</small>}</span></li>)}<li className="sums-all"><strong>{money(here.inv)}</strong> <span>Invested now</span></li></ul>
        {x.notes.map((n) => <p key={n} className="d">{n}</p>)}
      </section>}
      {line && <section className="mt-7"><h3 className="h3">You and your plan so far</h3><ProgressChart {...line} /><p className="d">The plan is hypothetical. It grows {line.rate.toFixed(1)}% a year, counting 2% for rising prices, and adds what you have going in.</p></section>}
      <h3 className="h3">Since {x.since}</h3>
      <ul className="sums"><li><strong>{money(here.cash)}</strong> <span>Cash<small>{x.cash ? `${x.cash > 0 ? "Up" : "Down"} ${money(Math.abs(x.cash))}` : "The same"}</small></span></li>{(here.owe > 0 || x.owe !== 0) && <li><strong>{here.owe > 0 ? money(here.owe) : "Nothing"}</strong> <span>Owed<small className={cx(x.owe > 0 && "text-warn")}>{x.owe ? `${x.owe > 0 ? "Up" : "Down"} ${money(Math.abs(x.owe))}` : "The same"}</small></span></li>}</ul>
      {earlier.length > 1 && <Rows><Fold label="Earlier check-ins"><ul className="sums">{earlier.map((k) => <li key={k.at}><strong>{money(k.inv)}</strong> <span>{dayOf(k.at)}{k.plan != null && <small>{Math.abs(k.inv - k.plan) < 1 ? "On your plan" : `${money(Math.abs(k.inv - k.plan))} ${k.inv > k.plan ? "ahead of" : "behind"} your plan`}</small>}</span></li>)}</ul></Fold></Rows>}
    </Modal>
  );
}
