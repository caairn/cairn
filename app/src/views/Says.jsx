/* Each step on Plan in a few words: what to do, and what it's worth. The steps themselves, and their sums, are in core/plan.js. */
import { C, model, num, money, pct } from "../core/engine.js";
import { loan } from "../core/fields.js";
import { windowCase } from "../core/window.js";
import { Acts, N, P, T, tie } from "../ui/kit.jsx";

const more = (x) => /\$[\d,]+/.exec(x || "")?.[0];
/* math: the figure it's worth opens how it's worked out. Only the first step's does, on its card. */
export const StepTitle = (p) => tie(parts(p)[0]);
export const StepWorth = (p) => { const x = parts(p)[1]; return x ? tie(x) : null; };
function parts({ s, item, math }) {
  const m = model(s), t = m.tax, p = m.p, pn = C.planName(p), size = item.size, W = ({ children }) => <N why={math ? "move" : undefined}>{children}</N>, plain = <T>{item.title}</T>;
  const debts = s.debts.filter((d) => num(d.balance) > 0 && num(d.apr) > 7 && d.id !== p.mortgageDebtId).sort((a, b) => num(b.apr) - num(a.apr)), top = debts[0];
  const fit = item.id === "act_window" && { strong: ", a strong fit", good: ", a good fit" }[windowCase(s).fit];   // the one step that says how well it suits you
  W.piece = true;
  if (item.closes && item.under) return [plain, null];
  const amount = more(item.impact);
  switch (item.id) {
    case "act_match": if (t.matchGap > 0) return [<>Raise your {pn} to {pct(t.k401FullMatchPct, 1)}</>, <>Your employer adds <W>{money(t.matchGap)}</W> a year</>]; break;
    case "act_partner_match": if (t.partnerMatchGap > 0) return [<>Get your partner's full match</>, <>Their employer adds <W>{money(t.partnerMatchGap)}</W> a year</>]; break;
    case "act_starter_cash": return [<>Put one month of essentials in cash</>, <><W>{amount}</W> to go</>];
    case "act_high_apr": if (top) return [<>Pay off your {loan(top)}{debts.length > 1 ? " first" : ""}</>, <><W>{money(top.balance)}</W> at {pct(top.apr, 1)}</>]; break;
    case "act_emergency_cash": return [<>Build your cash to {m.liq.targetMonths} months of essentials</>, <><W>{amount}</W> to go</>];
    case "act_idle_cash": return [<>Move {money(m.liq.idleCash)} of idle cash</>, <>About <W>{amount}</W> more a year</>];
    case "act_window": return [<>Open your plan's brokerage window</>, amount ? <>About <W>{amount}</W> by {num(p.retireAge)}{fit}</> : fit && fit.replace(/^, a/, "A")];
    case "act_fees": return [<>Cut your fund fees below 0.10%</>, amount && <><W>{amount}</W> {/within a year/.test(item.impact) ? "within a year" : "by retirement"}</>];
    case "act_spare": if (item.split) return [<>Put your spare money to work</>, <><W>{money(item.split.free)}</W> a month</>]; break;
    case "act_hsa": if (size) return [<>Put more in your HSA</>, <><W>{money(size.to - size.from)}</W> for {t.year}</>]; break;
    case "act_ira": if (size && /^Fund/.test(item.title)) return [<>Put more in your {item.title.replace(/^Fund your \d+ /, "")}</>, <><W>{money(size.to - size.from)}</W> for {t.year}</>]; break;
  }
  return [plain, item.kind === "move" && item.impact ? <T>{item.impact}</T> : null];
}
/* The one thing to do now, on Overview and on top of Plan: what it is, what it's worth and its buttons. A press anywhere else on the card is its first button. */
const whole = (e) => { if (!e.target.closest("button, a") && !String(getSelection())) e.currentTarget.querySelector(".btn").click(); };
export const NextCard = ({ s, item, label, children }) => <section id="next" aria-labelledby="next-title" className="card card-go" onClick={whole}><p className="card-l">{label}</p><h2 id="next-title" className="h2"><StepTitle s={s} item={item} /></h2><P className="worth"><StepWorth s={s} item={item} math /></P><Acts>{children}</Acts></section>;
/* "65 of 100", for simulated markets. Never a sure thing. */
export const outOf = (v) => (num(v) >= 99.5 ? "over 99 of 100" : `${Math.round(num(v))} of 100`);
