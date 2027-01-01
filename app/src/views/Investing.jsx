import { useEffect, useMemo, useState } from "react";
import { C, within, num, money, pct } from "../core/engine.js";
import { edit, set, known } from "../core/store.js";
import { editAnswer, go, openPart, toast } from "../core/ui.js";
import { RISKS, missing, optionLabel } from "../core/fields.js";
import { QUIZ, byThen } from "../core/extras.js";
import { badYear, oddsAfter } from "../core/crash.js";
import { fitOf, lumped, trades, unlisted, WORDS } from "../core/fit.js";
import { Acts, Also, Aside, Boxes, Btn, Cell, Field, Fig, Figs, Key, Link, N, NumberBox, Opens, P, Remove, Select, Shown, Sub, T, TextBox, Top, Yours, cx } from "../ui/kit.jsx";
import { Mixes } from "../ui/charts.jsx";
import { canHaveWindow } from "../core/window.js";
import { WindowPart } from "./PlanParts.jsx";
import { outOf } from "./Says.jsx";

const COLORS = { us: "var(--s1)", intl: "var(--s2)", bond: "var(--s3)", cash: "var(--s4)", crypto: "var(--s5)" };
const NAMES = { us: "US stocks", intl: "International stocks", bond: "Bonds", cash: "Cash", crypto: "Crypto" }, SAID = { us: "US stocks", intl: "international stocks", bond: "bonds", cash: "cash", crypto: "crypto" };
const strung = (list) => list.map((x, i) => <span key={i}>{i > 0 && (i === list.length - 1 ? " and " : ", ")}{x}</span>), Part = (p) => <Sub back="Investing" tab="investing" {...p} />;

export default function Investing({ s, m, lit, sub }) {
  const p = s.profile, port = m.port, has = port.investedTotal > 0, r = m.risk;
  if (sub === "window") return <WindowPart s={s} />;
  if (sub === "risk") return <RiskCheck s={s} r={r} />;
  if (sub === "fees") return <Fees s={s} m={m} has={has} />;
  if (sub === "holds" && has) return <EachAccount s={s} fit={fitOf(s)} lit={lit} />;
  const fit = fitOf(s), guess = fit.rows.filter((x) => !x.known).map((x) => x.mine.replace(/^your /, "")), dated = known(s, "age", "retireAge");   // guess: accounts nobody has said the contents of
  const fee = feesOf(s, m, has);
  const sum = port.investedTotal, worth = { us: port.us, intl: port.intl, bond: port.bond + port.cashEq, crypto: port.crypto }, goal = { us: port.target.usStock, intl: port.target.intlStock, bond: port.target.bonds, crypto: 0 }, now = Object.fromEntries(Object.keys(goal).map((k) => [k, sum > 0 ? worth[k] / sum * 100 : 0])), kinds = Object.keys(goal).filter((k) => now[k] > 0 || goal[k] > 0);
  const name = (k) => (k === "bond" && port.cashEq >= 1 ? "Bonds and cash" : NAMES[k]), parts = (x) => kinds.map((k) => ({ name: name(k), value: x[k], color: COLORS[k], light: k === "us" }));
  const moves = has ? trades(port) : [], out = moves.filter(([, d]) => d < 0), into = moves.filter(([, d]) => d > 0), stocks = Math.round(now.us + now.intl);
  return <>
    <Top title="Investing">{!has ? "Add an account that's invested to see your mix." : fit.known ? `${{ close: "Close to", bolder: "Bolder than", calmer: "Calmer than" }[fit.side]} the ${fit.target}% your risk level points to.` : `Your risk level points to ${fit.target}% in stocks.`}</Top>
    {has && <Opens><Key label="In stocks now">{pct(stocks)}</Key><Mixes rows={[["Now", parts(now)], ["Target", parts(goal)]]} /></Opens>}
    {!has && <Acts><Btn kind="primary" onClick={() => editAnswer("have")}>Add an account</Btn></Acts>}
    {has && fit.known && fit.side !== "close" && moves.length > 0 && <P>{out.length > 0 && <>Move {strung(out.map(([k, d]) => <><strong>{money(-d)}</strong> out of {k === "bond" && port.cashEq >= 1 ? "bonds and cash" : SAID[k]}</>))}{into.length > 0 ? " into " : "."}</>}{into.length > 0 && <>{out.length ? strung(into.map(([k, d]) => <>{into.length > 1 && <><strong>{money(d)}</strong> of </>}{SAID[k]}</>)) : <>Put {strung(into.map(([k, d]) => <><strong>{money(d)}</strong> in {SAID[k]}</>))}</>}.</>}</P>}
    {has && fit.known && fit.side !== "close" && fit.move && <P size="c"><T>{fit.move}</T></P>}
    {guess.length > 0 && has && <P size="c">You haven't said what your {guess.length > 1 ? `${guess.slice(0, -1).join(", ")} or ${guess[guess.length - 1]}` : guess[0]} holds, so this {!unlisted(s) ? "uses a typical mix" : guess.length > 1 ? "uses a typical mix, and US stocks for the brokerage account" : lumped(s) ? "counts it as US stocks" : "counts the rest of it as US stocks"}. <Link onClick={() => go("investing", fit.unsaid)}>Say what {guess.length > 1 ? "they hold" : "it holds"}</Link></P>}
    <Boxes className="mt-6"><Yours name="risk" used label="Risk level" says="edit risk level" sub={known(s, "risk") ? "" : "Assumed until you pick one"} />{!dated && (known(s, "age") ? <Yours name="retireAge" sub={`The target assumes ${num(p.retireAge)}`} /> : <Yours name="age" sub="The target is for 30 years from retiring" />)}<Shown to={["investing", "risk"]} label={r.answered ? `Risk check, ${optionLabel("risk", r.suggested).toLowerCase()}` : "Not sure which fits?"}>{r.answered ? "Take it again" : "Take the risk check"}</Shown></Boxes>
    {has && <div className="two">
      <BadYears s={s} m={m} />
      <section><h2 className="h2">Fund fees</h2><Figs>{fee.known ? <Fig label="Each year" note={fee.gap >= 1 && `Broad index funds would cost ${money(fee.low)}, worth ${money(fee.gap)} ${byThen(m)}`}><N at={m.fee.fromFundsShare >= 1 ? undefined : "feePct"}>{money(fee.now)}</N></Fig> : <Shown at="feePct" className="fig-wait" label="What fees take" blank="Add your fund fee" />}</Figs></section>
    </div>}
    <Also items={[has && ["Each account on its own", () => openPart("holds")], canHaveWindow(p) && ["The brokerage window", () => go("investing", "window")], (!has || m.fee.fromFundsShare >= 1) && ["What your funds cost", () => go("investing", "fees")]]} />
  </>;
}
/* What a year like 2008 or 2022 would take, and what that does to the odds once there's a plan to have them. */
function BadYears({ s, m }) {
  const years = useMemo(() => [["2008", badYear(m)], ["2022", badYear(m, "y2022")]].map(([year, x]) => {
    if (!(x.dollars < 0) || missing(s, "retirement").length) return { year, ...x, note: x.dollars < 0 && "It recovered later" };
    const was = outOf(m.mc.successRatePct), now = outOf(oddsAfter(s, x.dollars)); return { year, ...x, note: now === was ? `Your odds stay at ${was}` : `Your odds go from ${was.replace(" of 100", "")} to ${now}` };
  }), [s]);
  return <section><h2 className="h2">If markets fell again</h2><Figs>{years.map((x) => <Fig key={x.year} label={`In a year like ${x.year}`} note={x.note}><strong className={x.dollars < 0 ? "text-danger" : ""}>{x.dollars < 0 ? "−" : "+"}{money(Math.abs(x.dollars))}</strong></Fig>)}</Figs></section>;
}
const feesOf = (s, m, has) => { const total = m.totals.totalInvestments, years = Math.max(1, num(s.profile.retireAge) - num(s.profile.age)), drag = has ? within(s, () => C.computeFeeDrag(total, m.fee.pct, 0.05, years, C.planReturn(s.profile) * 100)) : null; return { known: known(s, "feePct") || m.fee.fromFundsShare > 0, now: total * m.fee.pct / 100, low: total * 0.0005, gap: drag ? Math.max(0, drag.lifetimeCost) : 0 }; };

function Fees({ s, m, has }) {
  const f = feesOf(s, m, has), show = has && f.known;
  return (
    <Part id="fees" title={show && f.gap >= 1 ? <>Fund fees could cost you <N>{money(f.gap)}</N> {byThen(m)}.</> : "What do your funds cost?"}>
      <Boxes className="mt-7" foot><Field name="feePct" /></Boxes>
      <P size="d">{m.fee.fromFundsShare > 0 ? `Used for the ${pct((1 - m.fee.fromFundsShare) * 100)} of your money without a listed fee.` : "Each fund's page calls it the expense ratio."}</P>
      {show && <Figs><Fig label="This year"><strong>{money(f.now)}</strong></Fig><Fig label="In broad index funds at 0.05%"><strong>{money(f.low)}</strong></Fig></Figs>}
    </Part>
  );
}

const named = (x) => x.mine.replace(/^your /, "").replace(/^./, (c) => c.toUpperCase());
/* Each account next to the same target. Opening one is where you say what it holds. */
function EachAccount({ s, fit, lit }) {
  const at = /^holds-/.test(lit) ? lit.slice(6) : "", [open, setOpen] = useState(at), { rows, target } = fit; useEffect(() => { if (at) setOpen(at); }, [at]);
  return (
    <Part id="holds" title={<>Your target is <N>{target}%</N> in stocks.</>}>
      {rows.length > 1 && <P size="d">One account can run bolder if the rest balance it out.</P>}
      <Boxes className="mt-6">{rows.map((x) => <button key={x.key} id={"holds-" + x.key} type="button" className={cx("cell shown", !x.known && "cell-blank", open === x.key && "here")} aria-expanded={open === x.key} onClick={() => setOpen(open === x.key ? "" : x.key)}><span className="cell-l">{named(x)}, {money(x.worth)}</span><span className="cell-v">{x.known ? `${x.stocks}% in ${x.what}` : "Say what it holds"}</span>{x.known && <span className={cx("cell-s", x.flag && "text-warn")}>{WORDS[x.side]}</span>}</button>)}</Boxes>
      {rows.filter((x) => open === x.key).map((x) => (
          <Aside key={x.key}>
            <h2 className="h3 !mt-0">{named(x)}</h2>
            {x.key !== "brokerage" ? <Holds s={s} k={x.key} a={x} mix={x.mix} /> : <P size="c">Selling here can be taxed. <Link onClick={() => go("accounts", "brokerage")}>{lumped(s) ? "List what it holds" : "Change what it holds"}</Link></P>}
            {x.known && <P size="d">{x.parts && x.parts.map((y) => <span key={y.label}>{y.label}: <strong>{money(y.worth)}</strong>, {y.stocks}% in stocks{y.known ? "" : ", assumed"}. </span>)}{x.year && <><T>{x.year.text}</T> </>}A year like 2008 would have {x.lost >= 0 ? "taken" : "added"} about <strong>{money(Math.abs(x.lost))}</strong> {x.lost >= 0 ? "off" : "to"} it.{x.key === "hsa" ? " Keep money for health costs soon calmer than your target." : x.key === "brokerage" ? " Keep money you'll spend before you retire calmer than your target." : ""}</P>}
          </Aside>
      ))}
    </Part>
  );
}

function RiskCheck({ s, r }) {
  const p = s.profile, dated = known(s, "age", "retireAge"), [ans, setAns] = useState(p.riskQuiz || {}), full = QUIZ.every(([k]) => num(ans[k]) > 0), low = (v) => optionLabel("risk", v).toLowerCase();
  const save = () => {
    edit((d) => { d.profile.riskQuiz = { ...ans, date: new Date().toISOString().slice(0, 10) }; }, null);
    const level = within(C.state, () => C.scoreRisk()).suggested;
    set("profile.risk", level, "Risk level"); go("investing"); toast(`Your answers point to ${optionLabel("risk", level)}. It's set.`, true);
  };
  return (
    <Part id="risk" title="How much risk fits you?">
      <Figs>{RISKS.map(([v, label]) => { const x = C.riskPlain(p, v); return <Fig key={v} label={`Stocks, ${label.toLowerCase()}${p.risk === v ? (known(s, "risk") ? " (yours)" : " (assumed)") : ""}`} note={`$10,000 falls to ${money(x.after)} in a year like 2008`}><strong>{x.stocks}%</strong></Fig>; })}</Figs>
      <P size="c">{!r.answered && !dated ? "Answer these and Cairn suggests a level." : r.answered ? `Your risk check suggests ${low(r.suggested)}.` : `Going by your numbers alone, ${low(r.suggested)} fits.`} {(r.answered || dated) && r.reasons.length > 0 && `What holds it back: ${r.reasons.join(", ").toLowerCase().replace("apr", "APR")}. `}<Link onClick={() => editAnswer("risk")}>Pick a level yourself</Link></P>
      {!dated && <P size="d">{known(s, "age") ? `The stock shares assume you retire at ${num(p.retireAge)}.` : "The stock shares are for someone 30 years from retiring."}</P>}
      {QUIZ.map(([k, q, opts]) => <fieldset key={k} className="quiz"><legend>{q}</legend><div className="opts">{opts.map((o, i) => <button key={o} type="button" aria-pressed={num(ans[k]) === i + 1} onClick={() => setAns({ ...ans, [k]: i + 1 })}>{o}</button>)}</div></fieldset>)}
      <Acts><Btn kind="primary" disabled={!full} onClick={save}>See my result</Btn><Btn onClick={() => go("investing")}>Cancel</Btn></Acts>
    </Part>
  );
}

const KINDS = [["unknown", "Not sure"], ["tdf", "One target-date fund"], ["funds", "Funds you picked"], ["mix", "A mix, by percent"]];
const TYPES = [["us", "US stocks"], ["intl", "International stocks"], ["bond", "Bonds"], ["cash", "Cash or stable value"], ["balanced", "Balanced"], ["tdf", "Target-date"], ["company", "Company stock"]];
/* What an account is invested in. Editing here changes the mix, fees and target gap everywhere. */
function Holds({ s, k, a, mix }) {
  const c = (s.profile.acctMix || {})[k] || {}, kind = c.kind || "unknown", [q, setQ] = useState("");
  const change = (fn, key) => edit((d) => { const x = (d.profile.acctMix[k] = d.profile.acctMix[k] || {}); fn(x); }, a.name + " holdings", "holds" + k + key);
  const hits = q.length > 1 ? C.fundSuggest(q, { limit: 6, fundsOnly: true, fitYear: C.tdfYearForAge(num(s.profile.age)) }) : [], sum = (c.funds || []).reduce((t, f) => t + num(f.pct), 0);
  const addFund = (f) => { change((x) => { x.funds = (x.funds || []).concat(f.sid ? { name: f.name, type: "tdf:" + f.sid, year: f.year, pct: Math.max(0, 100 - sum), er: "" } : { name: f.name, type: f.cls || "us", pct: Math.max(0, 100 - sum), er: "" }); }, "add"); setQ(""); };
  const fitYear = C.tdfYearForAge(num(s.profile.age));
  return (
    <div>
      <Boxes>
        <Cell label="It holds"><Select label={a.name + " holds"} value={kind} options={KINDS} onChange={(v) => change((x) => { x.kind = v; if (v === "tdf" && !x.series) x.series = "vanguard"; if (v === "mix" && !x.us) Object.assign(x, { us: 60, intl: 25, bond: 15, cash: 0 }); }, "kind")} /></Cell>
        {kind === "tdf" && <><Cell label="Fund family"><Select label="Fund family" value={c.series || "other"} options={[...C.TDF_OPTIONS, ["other", "Another family"]]} onChange={(v) => change((x) => { x.series = v; x.year = v === "other" ? num(x.year) || fitYear : C.tdfPick(v, x.year || fitYear); }, "series")} /></Cell><Cell label="Year">{C.TDF[c.series] ? <Select label="Year" value={String(c.year || C.tdfPick(c.series, fitYear))} options={C.tdfVintages(c.series).map(([v, l]) => [String(v), l])} onChange={(v) => change((x) => { x.year = v === "income" ? v : num(v); }, "year")} /> : <NumberBox label="Year" kind="int" plain max={2075} value={c.year || fitYear} onChange={(v) => change((x) => { x.year = v; }, "year")} />}</Cell></>}
        {kind === "mix" && ["us", "intl", "bond", "cash"].map((n) => <Cell key={n} label={NAMES[n]}><NumberBox label={NAMES[n]} kind="pct" max={100} value={c[n] || 0} onChange={(v) => change((x) => { x[n] = v; }, n)} /></Cell>)}
      </Boxes>
      {kind === "funds" && <div className="lines mt-3">{(c.funds || []).map((f, i) => <div key={i} className="line" role="group" aria-label={f.name || "Fund"}><Cell className="cell-name" label="Fund"><TextBox aria-label="Fund" value={f.name} onChange={(v) => change((x) => { x.funds[i].name = v; }, "n" + i)} /></Cell><Cell label="Share"><NumberBox label="Share" kind="pct" max={100} value={f.pct} onChange={(v) => change((x) => { x.funds[i].pct = v; }, "p" + i)} /></Cell>{!/^tdf:/.test(f.type) && <Cell label="Holds"><Select label="Holds" value={f.type} options={TYPES} onChange={(v) => change((x) => { x.funds[i].type = v; }, "t" + i)} /></Cell>}<Cell label="Fee"><NumberBox label="Expense ratio" kind="pct" max={5} value={f.er} blank={!num(f.er)} onChange={(v) => change((x) => { x.funds[i].er = v; }, "e" + i)} /></Cell><Remove what={f.name || "fund"} act={() => change((x) => { x.funds.splice(i, 1); }, "rm")} /></div>)}
        <div className="line"><Cell className="cell-name" label="Add a fund"><span className="pick-in"><TextBox live value={q} onChange={setQ} placeholder="Name or ticker" aria-label="Add a fund" onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) addFund(hits[0] || { name: q.trim(), cls: C.fundClass ? (C.fundClass(q) || "us") : "us" }); }} />{hits.length > 0 && <span className="pick-list" onMouseDown={(e) => e.preventDefault()}>{hits.map((h) => <button key={h.ticker + h.year} type="button" onClick={() => addFund(h)}><strong>{h.ticker}</strong> {h.name}</button>)}</span>}</span></Cell></div></div>}
      {kind === "funds" && (c.funds || []).length > 0 && Math.abs(sum - 100) > 0.5 && <p className="d text-warn">These add up to {pct(sum, 1)}. Cairn scales them to 100%.</p>}
      <p className="d mt-3">Counts as {[["us", "US stocks"], ["intl", "international stocks"], ["bond", "bonds"], ["cash", "cash"]].filter(([n]) => mix[n] > 0.005).map(([n, l]) => `${pct(mix[n] * 100)} ${l}`).join(", ")}{mix.kind === "assumed" ? " (assumed)" : ""}.</p>
    </div>
  );
}
