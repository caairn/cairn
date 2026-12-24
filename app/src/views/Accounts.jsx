/* What you own and what you owe, one line each, to read. Balances and what goes in are typed in setup's form, which Edit opens at
   the right place. The one thing listed here is what a brokerage account holds. */
import { useState } from "react";
import { num, money, pct, whose, C } from "../core/engine.js";
import { set, known } from "../core/store.js";
import { openModal } from "../core/ui.js";
import { isDesktop } from "../core/desktop.js";
import { lumped, named } from "../core/fit.js";
import { optionLabel } from "../core/fields.js";
import { matchDoubt } from "../plans/directory.js";
import { Card, Link, Btn, Chevron, Edit, cx } from "../ui/kit.jsx";
import { DebtList } from "./Goals.jsx";
import { HoldingRows, PriceLine, TotalAsk } from "./Lists.jsx";

/* at: where the form opens to change it. children: a list that's kept here, opened by the title. closed: shows under the title until it is. */
function Account({ id, lit, title, sub, value, at, note, closed, open: start, children }) {
  const [open, setOpen] = useState(!!start), text = <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 font-medium">{title}{children && at && <Chevron className={open ? "rotate-180" : ""} />}</span>{sub && <span className="block text-xs text-muted">{sub}</span>}</span>;
  return (
    <div id={id} className={cx("border-b border-line py-2 last:border-0", lit && "here")}>
      <div className="flex min-h-[2.45rem] items-center gap-3">
        {children ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center text-left">{text}</button> : text}
        <span className="shrink-0 text-right font-medium">{value == null ? <span className="text-muted">–</span> : money(value)}</span>
        {at ? <Edit className="w-7 shrink-0 !text-right" at={at} what={title.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}>{value == null ? <>Add<span className="sr-only"> {title}</span></> : undefined}</Edit> : children ? <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(!open)} className="flex h-7 w-7 shrink-0 items-center justify-end"><Chevron className={open ? "rotate-180" : ""} /></button> : <span className="w-7 shrink-0" />}
      </div>
      {note}
      {open && children && <div className="my-2 border-l-2 border-line pl-3.5 sm:pl-5">{children}</div>}
      {!open && closed}
    </div>
  );
}
const Gap = ({ children, act }) => <div className="my-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-soft px-3 py-2 text-sm"><span>{children}</span>{act}</div>;
const raise = (path, to) => <Btn small kind="primary" onClick={() => set(path, to)}>Set it to {pct(to, 1)}</Btn>;
const sentence = (parts) => parts.filter(Boolean).join(", ").replace(/^[a-z]/, (x) => x.toUpperCase());

export default function Accounts({ s, m, lit }) {
  const p = s.profile, t = m.totals, tax = m.tax, joint = p.filingStatus === "mfj", doubt = matchDoubt(s), lump = lumped(s), toRoth = num(p.iraAnnualContrib) > 0 && p.iraContribType !== "traditional";
  const has = (key) => (known(s, key) ? num(p[key]) : null), yearly = (key, more = "") => (num(p[key]) > 0 ? `${money(p[key])} a year going in${more}` : ""), works = (key) => p[key] !== "none";
  const line = (show, id, props) => show && <Account key={id} id={id} lit={lit === id} {...props} />;
  return (
    <div className="space-y-4">
      <section id="you" className={cx("card flex flex-wrap items-center justify-between gap-x-4 gap-y-1", lit === "you" && "lit")}>
        <div className="min-w-0"><h2 className="text-[15px] font-semibold leading-6">You</h2><p className="text-sm text-muted">{sentence([known(s, "age") && num(p.age) > 0 && `age ${p.age}`, known(s, "filingStatus") && optionLabel("filingStatus", p.filingStatus).toLowerCase(), tax.stateName, known(s, "income") && num(p.income) > 0 && `${money(num(p.income) + (joint ? num(p.partnerIncome) : 0))} a year`, num(p.kids) > 0 && `${p.kids} under 17`]) || "Nothing entered yet"}</p></div>
        <span className="flex gap-4"><Edit at="you" what="your details" /><Link onClick={() => openModal("settings")}>Tax year and more</Link></span>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="What you own" right={<span className="text-base font-semibold">{t.grossAssets > 0 || known(s, "cash") ? money(t.grossAssets) : "–"}</span>}>
          <div>
            {line(true, "cash", { title: "Cash", sub: "Checking, savings and money market", value: has("cash"), at: "cash" })}
            {line(works("planType") || num(p.k401Balance) > 0, "k401", { title: p.planType === "none" ? "Plan from work" : `Your ${C.planName(p)}`, sub: p.planType === "none" ? s.planName || "From a job you've left" : sentence([s.planName, p.planType !== "sep" && known(s, "k401DeferralPct") && `you put in ${pct(p.k401DeferralPct, 1)} of pay`, num(p.k401MatchRatePct) > 0 && `they match ${C.matchText(p).replace(/^./, (x) => x.toLowerCase())}`]), value: has("k401Balance"), at: "k401Balance",
              note: doubt && !doubt.plan && !num(p.k401MatchRatePct) ? <Gap act={<Edit className="!text-sm" at="k401MatchRatePct">Add the match</Edit>}>{whose(s.planName)} filing doesn't say how the match works.</Gap> : tax.matchGap > 0 && <Gap act={raise("profile.k401DeferralPct", tax.k401FullMatchPct)}>You're missing <strong>{money(tax.matchGap)}</strong> a year of match.</Gap> })}
            {line(num(p.k457Balance) > 0, "k457", { title: "457(b)", value: has("k457Balance"), at: "k457Balance" })}
            {line(num(p.iraRothBalance) > 0 || toRoth, "ira", { title: "Roth IRA", sub: toRoth ? yearly("iraAnnualContrib") : "", value: has("iraRothBalance"), at: "iraRothBalance" })}
            {line(num(p.iraBalance) > 0 || (num(p.iraAnnualContrib) > 0 && !toRoth), "trad", { title: "Traditional IRA", sub: num(p.iraAnnualContrib) > 0 && !toRoth ? yearly("iraAnnualContrib") : "Pre-tax, rollover, SEP or SIMPLE", value: has("iraBalance"), at: "iraBalance" })}
            {line(works("hsaType") || num(p.hsaBalance) > 0, "hsa", { title: "HSA", sub: works("hsaType") ? yearly("hsaAnnualContrib") : "Not covered now", value: has("hsaBalance"), at: "hsaBalance" })}
            {line(true, "brokerage", { title: "Brokerage", sub: [!lump && named(s.holdings.slice(0, 3)).join(", ") + (s.holdings.length > 3 ? ` and ${s.holdings.length - 3} more` : ""), num(p.planMonthlyContrib) > 0 && `${money(p.planMonthlyContrib)} a month going in`].filter(Boolean).join(". ") || "Investments outside a retirement account", value: s.holdings.length ? t.brokerageVal : null, at: s.holdings.length && !lump ? "" : "holdings", note: <PriceLine s={s} />, closed: <TotalAsk s={s} />, open: lit === "brokerage", children: <HoldingRows s={s} /> })}
            {line(s.extraAccounts.length > 0, "extra", { title: "Old 401(k)s and more IRAs", sub: s.extraAccounts.map((a) => a.label).filter(Boolean).join(", ") || "From past jobs or other providers", value: s.extraAccounts.reduce((a, x) => a + num(x.balance), 0), at: "extraAccounts" })}
            {line(num(p.homeValue) > 0, "home", { title: "Home", sub: "What it would sell for today", value: has("homeValue"), at: "homeValue" })}
            {line(num(p.vehicleValue) > 0, "car", { title: "Vehicles", sub: "What they'd sell for today", value: has("vehicleValue"), at: "vehicleValue" })}
            {joint && line(works("partnerPlanType") || num(p.partnerK401Balance) > 0, "theirs", { title: p.partnerPlanType === "none" ? "Partner's plan from work" : `Partner's ${tax.partnerPlanName}`, sub: p.partnerPlanType !== "sep" && known(s, "partnerDeferralPct") ? `They put in ${pct(p.partnerDeferralPct, 1)} of pay` : "", value: has("partnerK401Balance"), at: "partnerK401Balance",
              note: tax.partnerMatchGap > 0 && <Gap act={raise("profile.partnerDeferralPct", Math.round((num(p.partnerDeferralPct) + tax.partnerNeedMoreDeferralPct) * 10) / 10)}>They're missing <strong>{money(tax.partnerMatchGap)}</strong> a year of match.</Gap> })}
            {joint && line(num(p.partnerIraRothBalance) > 0 || num(p.partnerIraAnnualContrib) > 0, "theirRoth", { title: "Partner's Roth IRA", sub: yearly("partnerIraAnnualContrib"), value: has("partnerIraRothBalance"), at: "partnerIraRothBalance" })}
            {joint && line(num(p.partnerIraBalance) > 0, "theirTrad", { title: "Partner's traditional IRA", value: has("partnerIraBalance"), at: "partnerIraBalance" })}
          </div>
          <Btn small className="mt-3" onClick={() => openModal("setup:have")}>Add an account</Btn>
        </Card>
        <div className="space-y-4">
          <Card id="debts" className={lit === "debts" && "lit"} title="What you owe" right={<span className={cx("text-base font-semibold", t.totalDebt > 0 && "text-danger")}>{s.debts.length || !s.answered ? money(t.totalDebt) : "–"}</span>}><DebtList s={s} /></Card>
          <div className="card flex flex-wrap items-center justify-between gap-3"><div className="min-w-0 flex-1 basis-52"><div className="font-semibold">Keep a copy</div><p className="text-xs text-muted">{isDesktop() ? "Everything is saved on this PC only. A copy elsewhere survives a lost or broken one." : "Everything is saved in this browser only. Clearing its data would erase it."}</p></div><Btn onClick={() => openModal("backup")}>Backup and restore</Btn></div>
        </div>
      </div>
    </div>
  );
}
