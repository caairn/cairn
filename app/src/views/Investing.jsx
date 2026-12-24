import { useState } from "react";
import { C, within, num, money, short, pct } from "../core/engine.js";
import { edit, set, known } from "../core/store.js";
import { go, toast } from "../core/ui.js";
import { RISKS, optionLabel } from "../core/fields.js";
import { QUIZ, byThen } from "../core/extras.js";
import { fitOf, lumped, trades, unlisted, WORDS } from "../core/fit.js";
import { Card, Edit, Row, Field, Shown, Btn, Link, Select, NumberBox, TextBox, Chevron, cx } from "../ui/kit.jsx";
import { StackBar } from "../ui/charts.jsx";
import { WindowCard } from "./PlanParts.jsx";

const COLORS = { us: "var(--s1)", intl: "var(--s2)", bond: "var(--s3)", cash: "var(--s4)", crypto: "var(--s5)" };
const NAMES = { us: "US stocks", intl: "International stocks", bond: "Bonds", cash: "Cash", crypto: "Crypto" };

export default function Investing({ s, m, lit }) {
  const fit = fitOf(s), guess = fit.rows.filter((x) => !x.known).map((x) => x.mine.replace(/^your /, "")), dated = known(s, "age", "retireAge");   // accounts nobody has said the contents of
  const p = s.profile, port = m.port, has = port.investedTotal > 0, r = m.risk, stress = within(s, () => C.stressTest({ us: port.us, intl: port.intl, bond: port.bond, cash: port.cashEq, crypto: port.crypto }));
  const T = port.investedTotal, worth = { us: port.us, intl: port.intl, bond: port.bond + port.cashEq, crypto: port.crypto }, goal = { us: port.target.usStock, intl: port.target.intlStock, bond: port.target.bonds, crypto: 0 }, now = Object.fromEntries(Object.keys(goal).map((k) => [k, T > 0 ? worth[k] / T * 100 : 0])), kinds = Object.keys(goal).filter((k) => now[k] > 0 || goal[k] > 0), feeKnown = known(s, "feePct") || m.fee.fromFundsShare > 0;
  const name = (k) => (k === "bond" && port.cashEq >= 1 ? "Bonds and cash" : NAMES[k]);
  const years = Math.max(1, num(p.retireAge) - num(p.age)), drag = has ? within(s, () => C.computeFeeDrag(m.totals.totalInvestments, m.fee.pct, 0.05, years, C.planReturn(p) * 100)) : null;
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Your mix" sub={has ? `${money(m.totals.totalInvestments)} invested. The target is for ${C.riskLabel(p.risk).toLowerCase()} risk${known(s, "risk") ? "" : ", assumed until you pick a level,"}${dated ? " at your age" : known(s, "age") ? ` and assumes you retire at ${num(p.retireAge)}` : ", 30 years from retiring"}.` : ""}>
          {has ? <>
            {[["Now", now], ["Target", goal]].map(([label, x]) => <div key={label} className="mb-2 grid grid-cols-[3.25rem_minmax(0,1fr)] items-center text-xs text-muted">{label}<StackBar plain parts={kinds.map((k) => ({ name: name(k), value: x[k], color: COLORS[k] }))} /></div>)}
            <table className="mt-1 w-full text-[13px]"><thead className="text-xs text-muted"><tr><th className="py-1 text-left font-normal">Held in</th><th className="text-right font-normal">Worth</th><th className="text-right font-normal">Now</th><th className="text-right font-normal">Target</th></tr></thead>
              <tbody>{kinds.map((k) => <tr key={k} className="border-t border-line"><td className="py-1.5"><i className="mr-2 inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: COLORS[k] }} />{name(k)}</td><td className="text-right text-muted">{money(worth[k])}</td><td className="text-right font-medium">{pct(now[k])}</td><td className="text-right text-muted">{pct(goal[k])}</td></tr>)}</tbody></table>
            {guess.length > 0 && <p className="mt-3 text-sm text-muted">You haven't said what your {guess.length > 1 ? `${guess.slice(0, -1).join(", ")} or ${guess[guess.length - 1]}` : guess[0]} holds, so this {!unlisted(s) ? "uses a typical mix" : guess.length > 1 ? "uses a typical mix, and US stocks for the brokerage account" : lumped(s) ? "counts it as US stocks" : "counts the rest of it as US stocks"}. <Link className="text-sm" onClick={() => go("investing", fit.unsaid)}>Say what {guess.length > 1 ? "they hold" : "it holds"}</Link></p>}
            {fit.known && <p className="mt-3 font-medium">{fit.side === "close" ? "Together, your accounts fit your risk level." : `Together, your accounts run ${fit.side} than your risk level, with ${fit.stocks}% in ${fit.what} against a target of ${fit.target}%.`}</p>}
            {fit.known && fit.side !== "close" && trades(port).map(([k, d]) => <Row key={k} label={(d > 0 ? `Add to ${NAMES[k]}` : `Trim ${name(k)}`).replace(/ [IBC]/, (x) => x.toLowerCase())}>{money(Math.abs(d))}</Row>)}
            {fit.move && <p className="pt-2 text-[13px] text-muted">{fit.move}</p>}
          </> : <p className="text-sm text-muted">Shows once you add an investment account.</p>}
        </Card>
        <RiskCard s={s} r={r} working={m.goal.years > 0} />
      </div>
      {has && <EachAccount s={s} fit={fit} />}

      <WindowCard s={s} id="window" lit={lit === "window"} mixShown={has && m.port.accounts.k401} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card id="fees" className={lit === "fees" && "lit"} title="What your funds cost">
          <Field name="feePct" sub={m.fee.fromFundsShare > 0 ? `Used for the ${pct((1 - m.fee.fromFundsShare) * 100)} of your money without a listed fee` : "Each fund's page calls it the expense ratio. Average them by how much you hold."} />
          {has && feeKnown && <><Row label="Fees this year">{money(m.totals.totalInvestments * m.fee.pct / 100)}</Row><Row label="In broad index funds at 0.05%">{money(m.totals.totalInvestments * 0.0005)}</Row><Row label={`Difference ${byThen(m)}`} strong tone={drag.lifetimeCost > 1000 ? "bad" : ""}>{money(Math.max(0, drag.lifetimeCost))}</Row></>}
        </Card>
        <Card title="A bad year" sub="What today's mix would have lost, and it did recover both times">
          {has ? stress.map((x) => <Row key={x.id} label={x.label} sub={pct(Math.abs(x.pct)) + (x.dollars < 0 ? " lower" : " higher")} tone="bad">{money(x.dollars)}</Row>) : <p className="text-sm text-muted">Shows once you add an investment account.</p>}
        </Card>
      </div>
    </div>
  );
}

/* One line for each account, next to the same target. Opening one says more, and it's where you say what it holds. */
function EachAccount({ s, fit }) {
  const { rows, target } = fit;
  return (
    <Card id="holds" title="Each account on its own" sub={`Next to your target of ${target}% in stocks.${rows.length > 1 ? " One can run bolder if the rest balance it out." : ""}`}>
      <div>{rows.map((x) => (
        <details key={x.key} id={"holds-" + x.key} className="group border-b border-line last:border-0">
          <summary className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0"><span className="font-medium">{x.name}</span> <span className="text-muted">{short(x.worth)}</span>{x.holds && <span className="block truncate text-xs text-muted">{x.holds}</span>}</span>
            <span className="flex shrink-0 items-center gap-3 text-right">{x.known ? <span><span className="font-medium">{x.stocks}% {x.what}</span><span className={cx("block text-xs", x.flag ? "text-warn" : x.side === "close" ? "text-accent" : "text-muted")}>{WORDS[x.side]}</span></span> : <span className="link text-[13px]">Say what it holds</span>}<Chevron className="transition-transform group-open:rotate-180" /></span>
          </summary>
          <div className="grid items-start gap-x-8 gap-y-3 pb-4 text-[13px] md:grid-cols-2">
            {x.key !== "brokerage" && <Holds s={s} k={x.key} a={x} mix={x.mix} />}
            {x.known && <div className="space-y-2">
              {x.parts && <div>{x.parts.map((y) => <Row key={y.label} label={y.label} sub={money(y.worth)}>{y.known ? `${y.stocks}% stocks` : `${y.stocks}%, assumed`}</Row>)}</div>}
              {x.year && <p>{x.year.text}</p>}
              <p className="text-muted">{x.lost >= 0 ? `A year like 2008 would have taken about ${money(x.lost)} off it.` : `A year like 2008 would have added about ${money(-x.lost)} to it.`}{x.key === "hsa" && " Money you'll spend on health costs soon should be calmer than your target."}</p>
            </div>}
            {x.key === "brokerage" && <p className="text-muted">Selling here can be taxed. Money you'll spend before you retire should be calmer than your target. <Link onClick={() => go("accounts", "brokerage")}>{lumped(s) ? "List what it holds" : "Change what it holds"}</Link></p>}
          </div>
        </details>
      ))}</div>
    </Card>
  );
}

function RiskCard({ s, r, working }) {
  const p = s.profile, dated = known(s, "age", "retireAge"), [quiz, setQuiz] = useState(false), [ans, setAns] = useState(p.riskQuiz || {}), full = QUIZ.every(([k]) => num(ans[k]) > 0);
  const save = () => {
    edit((d) => { d.profile.riskQuiz = { ...ans, date: new Date().toISOString().slice(0, 10) }; }, null);
    const level = within(C.state, () => C.scoreRisk()).suggested;
    set("profile.risk", level, "Risk level"); setQuiz(false); toast(`Your answers point to ${optionLabel("risk", level)}. It's set.`, true);
  };
  return (
    <Card title="Your risk level" right={!quiz && <span className="flex gap-4"><Edit at="risk" what="risk level" /><Link onClick={() => setQuiz(true)}>{r.answered ? "Retake the check" : "Take the risk check"}</Link></span>}>
      {quiz ? <div className="space-y-4">
        {QUIZ.map(([k, q, opts], n) => <fieldset key={k}><legend className="mb-1.5 font-medium">{n + 1}. {q}</legend><div className="grid gap-1.5 sm:grid-cols-2">{opts.map((o, i) => <button key={o} type="button" aria-pressed={num(ans[k]) === i + 1} onClick={() => setAns({ ...ans, [k]: i + 1 })} className={cx("rounded-lg border px-3 py-2 text-left text-[13px]", num(ans[k]) === i + 1 ? "border-accent bg-soft" : "border-line bg-surface")}>{o}</button>)}</div></fieldset>)}
        <div className="flex gap-2"><Btn kind="primary" disabled={!full} onClick={save}>See my result</Btn><Btn onClick={() => setQuiz(false)}>Cancel</Btn></div>
      </div> : <>
        <div className="grid grid-cols-3 gap-2">{RISKS.map(([v, label]) => { const x = C.riskPlain(p, v); return <div key={v} className={cx("rounded-xl border px-2.5 py-2 text-left sm:px-3", p.risk === v ? "border-accent bg-soft" : "border-line")}><span className="block text-[13px] font-semibold sm:text-sm">{label}{p.risk === v && <span className="sr-only">, {known(s, "risk") ? "your level" : "assumed"}</span>}</span><span className="block text-xs text-muted">{x.stocks}% stocks</span><span className="block text-xs text-muted">$10,000 to {money(x.after)}</span></div>; })}</div>
        <p className="mt-1.5 text-xs text-muted">The dollars show what $10,000 would fall to in a year like 2008.{!dated && (known(s, "age") ? ` The stock shares assume you retire at ${num(p.retireAge)}.` : " The stock shares are for someone 30 years from retiring.")}</p>
        {(working || !dated) && <div className="mt-2 border-y border-line">{!known(s, "age") && <Shown name="age" />}<Shown name="retireAge" /></div>}
        <p className="mt-2 text-sm">{!r.answered && !dated ? "Take the risk check and Cairn suggests a level." : r.answered ? `Your risk check suggests ${optionLabel("risk", r.suggested).toLowerCase()}.` : `Going by your numbers alone, ${optionLabel("risk", r.suggested).toLowerCase()} fits.`} {(r.answered || dated) && r.reasons.length > 0 && <span className="text-muted">What holds it back: {r.reasons.join(", ").toLowerCase().replace("apr", "APR")}.</span>}</p>
        <p className="mt-1 text-xs text-muted">{!known(s, "risk") && `You haven't picked a level, so Cairn assumes ${optionLabel("risk", p.risk).toLowerCase()}. `}Cairn takes the lower of how much risk you want and how much your numbers can take. The mix eases toward bonds as retirement gets close.</p>
      </>}
    </Card>
  );
}

const KINDS = [["unknown", "Not sure"], ["tdf", "One target-date fund"], ["funds", "Funds I picked"], ["mix", "I know the percentages"]];
const TYPES = [["us", "US stocks"], ["intl", "International stocks"], ["bond", "Bonds"], ["cash", "Cash or stable value"], ["balanced", "Balanced"], ["tdf", "Target-date"], ["company", "Company stock"]];
/* What an account is invested in. Editing here changes the mix, fees and target gap everywhere. */
function Holds({ s, k, a, mix }) {
  const c = (s.profile.acctMix || {})[k] || {}, kind = c.kind || "unknown", [q, setQ] = useState("");
  const change = (fn, key) => edit((d) => { const x = (d.profile.acctMix[k] = d.profile.acctMix[k] || {}); fn(x); }, a.name + " holdings", "holds" + k + key);
  const hits = q.length > 1 ? C.fundSuggest(q, { limit: 6, fundsOnly: true, fitYear: C.tdfYearForAge(num(s.profile.age)) }) : [], sum = (c.funds || []).reduce((t, f) => t + num(f.pct), 0);
  const addFund = (f) => { change((x) => { x.funds = (x.funds || []).concat(f.sid ? { name: f.name, type: "tdf:" + f.sid, year: f.year, pct: Math.max(0, 100 - sum), er: "" } : { name: f.name, type: f.cls || "us", pct: Math.max(0, 100 - sum), er: "" }); }, "add"); setQ(""); };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">What it holds</span><Select label={a.name + " holds"} value={kind} options={KINDS} onChange={(v) => change((x) => { x.kind = v; if (v === "tdf" && !x.series) x.series = "vanguard"; if (v === "mix" && !x.us) Object.assign(x, { us: 60, intl: 25, bond: 15, cash: 0 }); }, "kind")} /></div>
      {kind === "tdf" && <div className="mt-2 flex flex-wrap gap-2"><Select label="Fund family" className="max-w-full" value={c.series || "other"} options={[...C.TDF_OPTIONS, ["other", "Another family"]]} onChange={(v) => change((x) => { x.series = v; x.year = v === "other" ? num(x.year) || C.tdfYearForAge(num(s.profile.age)) : C.tdfPick(v, x.year || C.tdfYearForAge(num(s.profile.age))); }, "series")} />{C.TDF[c.series] ? <Select label="Year" value={String(c.year || C.tdfPick(c.series, C.tdfYearForAge(num(s.profile.age))))} options={C.tdfVintages(c.series).map(([v, l]) => [String(v), l])} onChange={(v) => change((x) => { x.year = v === "income" ? v : num(v); }, "year")} /> : <NumberBox label="Year" kind="int" plain max={2075} value={c.year || C.tdfYearForAge(num(s.profile.age))} onChange={(v) => change((x) => { x.year = v; }, "year")} />}</div>}
      {kind === "mix" && <div className="mt-2 flex flex-wrap gap-3">{["us", "intl", "bond", "cash"].map((n) => <label key={n} className="text-xs text-muted">{NAMES[n]}<br /><NumberBox label={NAMES[n]} kind="pct" max={100} className="mt-0.5 w-24" value={c[n] || 0} onChange={(v) => change((x) => { x[n] = v; }, n)} /></label>)}</div>}
      {kind === "funds" && <div className="mt-2">
        {(c.funds || []).map((f, i) => <div key={i} className="flex flex-wrap items-center gap-2 border-b border-line py-1.5"><TextBox className="!w-auto min-w-0 flex-1 basis-44" aria-label="Fund" value={f.name} onChange={(v) => change((x) => { x.funds[i].name = v; }, "n" + i)} />{/^tdf:/.test(f.type) ? <span className="text-xs text-muted">Target-date</span> : <Select label="Holds" value={f.type} options={TYPES} onChange={(v) => change((x) => { x.funds[i].type = v; }, "t" + i)} />}<NumberBox label="Share" kind="pct" max={100} className="w-20" value={f.pct} onChange={(v) => change((x) => { x.funds[i].pct = v; }, "p" + i)} /><NumberBox label="Expense ratio" title="Expense ratio" kind="pct" max={5} placeholder="Fee" className="w-24" value={f.er} blank={!num(f.er)} onChange={(v) => change((x) => { x.funds[i].er = v; }, "e" + i)} /><button type="button" aria-label="Remove" className="px-1 text-muted hover:text-danger" onClick={() => change((x) => { x.funds.splice(i, 1); }, "rm")}>×</button></div>)}
        <div className="relative mt-2"><TextBox live value={q} onChange={setQ} placeholder="Add a fund by name or ticker" aria-label="Add a fund" onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) addFund(hits[0] || { name: q.trim(), cls: C.fundClass ? (C.fundClass(q) || "us") : "us" }); }} />{hits.length > 0 && <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-line bg-card p-1 shadow-xl">{hits.map((h) => <button key={h.ticker + h.year} type="button" className="block w-full rounded-lg px-3 py-1.5 text-left text-[13px] hover:bg-surface" onClick={() => addFund(h)}><strong>{h.ticker}</strong> {h.name}</button>)}</div>}</div>
        {(c.funds || []).length > 0 && Math.abs(sum - 100) > 0.5 && <p className="pt-1 text-xs text-warn">These add up to {pct(sum, 1)}. Cairn scales them to 100%.</p>}
      </div>}
      <p className="mt-1.5 text-xs text-muted">Counts as {[["us", "US stocks"], ["intl", "international stocks"], ["bond", "bonds"], ["cash", "cash"]].filter(([n]) => mix[n] > 0.005).map(([n, l]) => `${pct(mix[n] * 100)} ${l}`).join(", ")}{mix.kind === "assumed" ? " (assumed)" : ""}.</p>
    </div>
  );
}
