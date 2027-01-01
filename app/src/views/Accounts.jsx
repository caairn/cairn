/* What you own and what you owe, a box for each. Balances and what goes in are typed in setup's form, which any box opens at the right place.
   The one thing listed here is what a brokerage account holds. */
import { num, money, pct, plural, whose, C } from "../core/engine.js";
import { set, known } from "../core/store.js";
import { go, isLit, openModal } from "../core/ui.js";
import { extraName, owed, owned } from "../core/pieces.js";
import { lumped } from "../core/fit.js";
import { matchDoubt } from "../plans/directory.js";
import { place } from "../core/desktop.js";
import { Add, Also, Boxes, Btn, Key, Link, N, Opens, P, Shown, Sub, Top, Yours, cx } from "../ui/kit.jsx";
import { Pieces } from "../ui/charts.jsx";
import { extraIcon } from "../ui/icons.jsx";
import { DebtBoxes } from "./Goals.jsx";
import { HoldingRows, PriceLine, TotalAsk } from "./Lists.jsx";

const raise = (path, to, kind) => <Btn small kind={kind} onClick={() => set(path, to)}>Set it to {pct(to, 1)}</Btn>;
const Group = ({ title, id, lit, children }) => <section id={id} className={cx(lit && "lit")}><h2 className="h3">{title}</h2><Boxes>{children}</Boxes></section>;

export default function Accounts({ s, m, lit, sub }) {
  const p = s.profile, t = m.totals, tax = m.tax, joint = p.filingStatus === "mfj", doubt = matchDoubt(s), lump = lumped(s), rothIn = num(p.iraAnnualContrib) > 0 && p.iraContribType !== "traditional", works = (key) => p[key] !== "none", at = (id) => ({ id, className: cx(isLit(lit, id) && "lit") }), full = Math.round((num(p.partnerDeferralPct) + tax.partnerNeedMoreDeferralPct) * 10) / 10;
  if (sub === "holdings") return <Sub id="brokerage" back="Accounts" tab="accounts" title={s.holdings.length ? <>Your brokerage account has {money(t.brokerageVal)}.</> : "What's in your brokerage account?"}><HoldingRows s={s} /><PriceLine s={s} /></Sub>;
  const k = works("planType") || num(p.k401Balance) > 0, own = t.grossAssets > 0 || known(s, "cash"), whole = Math.max(t.grossAssets, t.totalDebt),   // both bars on one scale
    ira = num(p.iraAnnualContrib) > 0 && `${money(p.iraAnnualContrib)} a year going in`;
  const says = (name, unit) => num(p[name]) > 0 && `${name.endsWith("Pct") ? pct(p[name], 1) : money(p[name])} ${unit} going in`, plan = (name, type, unit) => (p[type] !== "none" && p[type] !== "sep" && known(s, name) && (num(p[name]) > 0 || (s.answered && s.answered["profile." + name])) ? `${pct(p[name], 1)} ${unit} going in` : "");
  const theirs = joint && [works("partnerPlanType") || num(p.partnerK401Balance) > 0 ? <Yours key="p" {...at("their-plan")} icon="work" name="partnerK401Balance" label={p.partnerPlanType === "none" ? "Plan from work" : tax.partnerPlanName} sub={plan("partnerDeferralPct", "partnerPlanType", "of pay")} /> : null,
    num(p.partnerIraRothBalance) > 0 || num(p.partnerIraAnnualContrib) > 0 ? <Yours key="r" {...at("their-roth")} icon="grow" name="partnerIraRothBalance" label="Roth IRA" sub={says("partnerIraAnnualContrib", "a year")} /> : null,
    num(p.partnerIraBalance) > 0 ? <Yours key="i" {...at("their-ira")} icon="grow" name="partnerIraBalance" label="Traditional IRA" /> : null,
    num(p.partnerHsaBalance) > 0 ? <Shown key="h" {...at("their-hsa")} icon="health" at="have" label="HSA">{money(p.partnerHsaBalance)}</Shown> : null].filter(Boolean);
  return <>
    <Top title="Accounts">{own ? "Press a balance to change it." : "Add what you have."}</Top>
    {own && <Opens><Key label="What you own"><N why="networth">{money(t.grossAssets)}</N></Key>
      <div className="sides"><Pieces list={owned(s, m)} whole={whole} label="What you own, by account" names below />
      <p className="key-s">{s.debts.length || !s.answered ? <>You owe <N at="debts" tone={t.totalDebt > 0 ? "bad" : ""}>{t.totalDebt > 0 ? money(t.totalDebt) : "nothing"}</N>.</> : "You owe nothing you've entered."}</p>
      {t.totalDebt > 0 && <Pieces list={owed(s)} whole={whole} label="What you owe, by debt" below />}</div></Opens>}
    <Group title="What you have">
      {k && <Yours {...at("your-plan")} icon="work" name="k401Balance" label={p.planType === "none" ? "Plan from work" : C.planName(p)} sub={plan("k401DeferralPct", "planType", "of pay")} />}
      {num(p.k457Balance) > 0 && <Yours {...at("your-457")} icon="work" name="k457Balance" label="457(b)" sub={says("k457DeferralPct", "of pay")} />}
      {(num(p.iraRothBalance) > 0 || rothIn) && <Yours {...at("your-roth")} icon="grow" name="iraRothBalance" sub={rothIn && ira} />}
      {(num(p.iraBalance) > 0 || (num(p.iraAnnualContrib) > 0 && !rothIn)) && <Yours {...at("your-ira")} icon="grow" name="iraBalance" sub={!rothIn && ira} />}
      {(works("hsaType") || num(p.hsaBalance) > 0) && <Yours {...at("your-hsa")} icon="health" name="hsaBalance" label="HSA" sub={says("hsaAnnualContrib", "a year")} />}
      {s.extraAccounts.map((a) => { const name = extraName(a).replace(/^./, (x) => x.toUpperCase()); return <Shown key={a.id} {...at("x-" + a.id)} icon={extraIcon(a)} at="extraAccounts" says="edit old accounts" label={joint && a.owner === "partner" ? `Partner's ${extraName(a)}` : name} blank={!num(a.balance)}>{money(a.balance)}</Shown>; })}
      <Yours {...at("cash")} icon="cash" name="cash" />
      {s.holdings.length > 0 && <Shown {...at("brokerage-now")} icon="market" {...(lump ? { at: "holdings", says: "edit brokerage balance" } : { to: ["accounts", "brokerage"] })} label="Brokerage" sub={says("planMonthlyContrib", "a month") || (!lump && plural(s.holdings.length, "holding"))}>{money(t.brokerageVal)}</Shown>}
      {!s.holdings.length && num(p.planMonthlyContrib) > 0 && <Yours name="planMonthlyContrib" icon="market" />}
      {num(p.homeValue) > 0 && <Yours {...at("home")} icon="home" name="homeValue" label="Home" />}{num(p.vehicleValue) > 0 && <Yours {...at("vehicles")} icon="car" name="vehicleValue" />}
      {t.college529 > 0 && <Shown {...at("college-now")} icon="school" to={["goals", "college"]} label="College savings">{money(t.college529)}</Shown>}
      <Add onClick={() => openModal("setup:have")}>Add an account</Add>
    </Group>
    {doubt && !doubt.plan && !num(p.k401MatchRatePct) ? <P size="c">{whose(s.planName)} filing doesn't say how the match works. <Link onClick={() => openModal("setup:k401MatchRatePct")}>Add the match</Link></P> : tax.matchGap > 0 && <div className="say"><P size="c">You're missing <strong>{money(tax.matchGap)}</strong> a year of match.</P>{raise("profile.k401DeferralPct", tax.k401FullMatchPct, "primary")}</div>}
    <TotalAsk s={s} />
    {theirs && theirs.length > 0 && <Group title="Your partner's">{theirs}</Group>}
    {tax.partnerMatchGap > 0 && <div className="say"><P size="c">They're missing <strong>{money(tax.partnerMatchGap)}</strong> a year of match.</P>{raise("profile.partnerDeferralPct", full)}</div>}
    <div className="two"><Group title="What you owe" id="debts" lit={lit === "debts"}><DebtBoxes s={s} lit={lit} icons /></Group>
    <Group title="About you" id="you" lit={lit === "you"}><Yours name="age" /><Yours name="filingStatus" label="Filing status" /><Yours name="stateCode" label="State" />{(num(p.kids) > 0 || joint) && <Yours name="kids" />}</Group></div>
    <PriceLine s={s} />
    <Also items={[(lump || !s.holdings.length) && ["What's in your brokerage account", () => go("accounts", "brokerage")], works("planType") && ["Your employer's match", () => go("finder")], !s.isDemo && ["Back up your numbers", () => openModal("backup"), "", `They're saved ${place()} only`]]} />
  </>;
}
