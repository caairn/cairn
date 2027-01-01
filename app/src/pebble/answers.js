/* What Pebble knows how to answer. Each topic: the words that point to it, a question to offer, and an answer
   built from the same results the pages show. An answer is plain data:
   { say, more, rows, table, steps, fields, patch, levers, acts, chips, face }
   face is what Pebble looks like while saying it (the names are in ui/Mascot.jsx). It follows the answer, and the ones in BIG show large above it.
   mark puts a small heart, star or laugh on what the person said.
   acts are buttons: [label, action], where action is one of the things Pebble.jsx can carry out. */
import { C, model, within, patched, num, money, short, pct, oddsPct, plural, months, whose } from "../core/engine.js";
import { missing, noPay, retired, FIELDS, fullLabel, optionLabel } from "../core/fields.js";
import { isDesktop, place } from "../core/desktop.js";
import { pricesOn, wanted } from "../core/prices.js";
import { checklist, effect, ending } from "../core/plan.js";
import { paycheck, paidThrough } from "../core/paycheck.js";
import { windowCase, windowMix, INDEX_FEE, WINDOW_PROS, WINDOW_CONS } from "../core/window.js";
import { iraWay, payShare, planMost, taxedWhy } from "../core/room.js";
import { called, spareMoney, spareNotes, splitSpare, lineNote, used, waitNote } from "../core/spare.js";
import { cashFlow, feesIn, begun, byThen, markAge, reaches, taxBill, splitWindfall, rothOrPreTax, rothRoom, oddsWith, solveSaving, solveRetireAge, solveSpend, solveDebtBy } from "../core/extras.js";
import { matchLabel, planValue, planPatch, hasFormula, tierFields } from "../plans/match.js";
import { datesAhead } from "../core/ahead.js";
import { offerNeeds, offerReady, compareOffer } from "../core/offer.js";
import { findPlan, reportedPlan, bare } from "../plans/directory.js";
import { stateName } from "./language.js";
import { fullMatch, limitText } from "./match.js";
import { badYear, oddsAfter } from "../core/crash.js";
import { fitOf, trades } from "../core/fit.js";
import { heard, ofStep, way } from "./ways.js";

/* Small phrasings the answers share: what's left after essentials, how long the cash lasts, cash past the emergency goal, a change in odds. */
export const rest = (c) => Math.max(0, num(c.m.p.totalMonthly) - c.m.liq.essUsed), covers = (n) => n < 1 ? "less than a month" : months(n);
export const beyond = (c) => { const v = c.m.liq.cash - c.m.liq.targetCash; return v >= 1 ? money(v) : "nothing"; };
export const aside = (m) => (m.liq.forGoals >= 1 ? ` That leaves out ${money(m.liq.forGoals)} set aside for your goals.` : "");
export const moves = (from, to) => oddsPct(from) === oddsPct(to) ? `your odds stay at ${oddsPct(to)}` : `your odds go from ${oddsPct(from)} to ${oddsPct(to)}`;
export const row = (label, value, tone) => ({ label, value, tone });
export const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
export const lower = (x) => x.charAt(0).toLowerCase() + x.slice(1);
/* Everything together against the target, for the answers about risk and mix. Without what the accounts hold it's only a guess, and says so. */
export const together = (f) => (f.known ? `Together your accounts are ${f.stocks}% ${f.what} against a target of ${f.target}%${f.side === "close" ? ", which fits." : `, so they run ${f.side} than your risk level.`}` : `I can't tell yet, because you haven't said what's in ${list(f.rows.filter((x) => !x.known).map((x) => x.mine))}. With a typical mix there you'd be at ${f.stocks}% ${f.what} against a target of ${f.target}%.`);
export const word = (o) => (o >= 90 ? "That's strong." : o >= 80 ? "That's a solid plan." : o >= 65 ? "That's close, but I'd want 80% or more." : "That needs a change.");
const diff = (v) => (v >= 0 ? "more" : "less");

/* Asks for what's missing, right in the chat, instead of answering from blanks. */
export function need(c, page, what) {
  const keys = missing(c.s, page);
  if (!keys.length) return null;
  return { say: `I can answer that once I have ${keys.length > 3 ? "a few numbers" : list(keys.map((k) => lower(FIELDS[k].label)))}. Rough is fine.`, fields: keys, again: c.raw, face: "calm", topic: what };
}

/* Anything about when to stop, asked by someone who has. Spending is the part they can still change. */
export function already(c, lead = "You already have, going by your numbers.") {
  const wait = need(c, "retirement", "when"); if (wait) return wait;
  const o = c.m.mc.successRatePct, now = num(c.m.p.goalAnnualSpend), v = c.m.safe.spend, gap = v > 0 && Math.abs(v - now) > 500;
  return { say: `${lead} At ${money(now)} a year, your money lasts in ${oddsPct(o)} of simulated markets.${!gap ? "" : v < now ? ` About ${money(v)} a year would bring that to 85%.` : ` You could go up to about ${money(v)} a year and still have 85%.`}`, acts: gap ? [[`Try ${money(v)}`, { stage: { "profile.goalAnnualSpend": v } }]] : [], levers: ["goalAnnualSpend"], chips: ["What are my odds?", "What if the market crashes?"], face: o >= 80 ? "happy" : "watch" };
}
/* Once someone has stopped, no reply offers them a date to stop or more to invest, since neither changes their plan. */
const LATER = /\bretir(e|ing) at \d|^When (can|could) I retire|^Can I stop saving|^What if I (stop saving|(invest|save) \$)|\bwhen I retire\?$/;
export function fitting(m, r) {
  if (!begun(m)) return r;
  const chips = r.chips.map((x) => (x === "How much do I need to retire?" ? "Do I have enough?" : x)).filter((x) => !LATER.test(x));
  return { ...r, chips: chips.length || !r.chips.length ? chips : ["How much can I spend?"], levers: r.levers && r.levers.filter((k) => k !== "retireAge" && k !== "planMonthlyContrib") };
}

/* ---------- What if ---------- */
export const LEVER = {
  retireAge: (p) => ({ label: "Retire at", min: Math.min(75, num(p.age) + 1), max: 75, step: 1, show: (v) => v }),
  planMonthlyContrib: (p) => ({ label: "Extra investing a month", min: 0, max: Math.max(3000, num(p.planMonthlyContrib) * 1.5), step: 25, show: money }),
  goalAnnualSpend: (p) => ({ label: "Spend a year in retirement", min: 12000, max: Math.max(150000, num(p.goalAnnualSpend) * 1.5), step: 1000, show: money }),
  k401DeferralPct: (p) => { const x = payShare(num(p.income), C.computeTaxProfile(p).k401Limit, p.k401DeferralPct, 30); return { label: `Into your ${C.planName(p)}`, ...x, show: (v) => pct(v, 1) + " of pay" + (x.full(v) ? ", the limit" : "") }; },
  ssClaimAge: () => ({ label: "Claim Social Security at", min: 62, max: 70, step: 1, show: (v) => v }),
  debtExtraMonthly: (p) => ({ label: "Extra toward debt a month", min: 0, max: Math.max(1500, num(p.debtExtraMonthly) * 1.5), step: 10, show: money }),
  income: (p) => ({ label: "Salary", min: 0, max: Math.max(250000, num(p.income) * 2), step: 1000, show: money }),
  feePct: () => ({ label: "Average fund fee", min: 0, max: 1.5, step: 0.01, show: (v) => pct(v, 2) }),
  iraAnnualContrib: (p) => ({ label: "Into an IRA a year", min: 0, max: Math.round(C.computeTaxProfile(p).iraLimit), step: 100, show: money }),
  hsaAnnualContrib: (p) => ({ label: "Into your HSA a year", min: 0, max: Math.round(C.computeTaxProfile(p).hsaLimit) || 4400, step: 50, show: money }),
};
const PAIR = { retireAge: ["retireAge", "planMonthlyContrib"], goalAnnualSpend: ["goalAnnualSpend", "retireAge"], planMonthlyContrib: ["planMonthlyContrib", "retireAge"] };
export const leversFor = (key) => PAIR[key] || (LEVER[key] ? [key] : []);

/* Stopping before 65 means paying for health cover until Medicare. */
export const ownCover = (p, age) => `You'd buy your own health cover for ${plural(65 - age, "year")} before Medicare. That's counted at ${money(p.preMedicareYearly)} a year each.`;

/* What a change frees up each month, split down the usual order, or null when it's nothing much or there isn't that much to spare. */
export function extraSpare(was, now) {
  if (["taxes", "cash", "retirement"].some((k) => missing(now, k).length) || was === now) return null;
  const more = cashFlow(model(now)).free - cashFlow(model(was)).free, x = splitSpare(now, { total: Math.max(0, more) });
  return x.years && x.total >= x.least && x.projected.more >= 100 ? x : null;
}

/* before: the numbers so far. patch: what to try on top. asked: "can" | "should" | "". */
export function whatIf(c, patch, key, asked) {
  const s = c.s, next = patched(s, patch), a = model(s), b = model(next), p = next.profile, year = b.tax.year;
  const odds = b.mc.successRatePct, was = a.mc.successRatePct, up = odds - was, ready = !missing(next, "retirement").length, paid = !missing(next, "taxes").length;
  const rows = effect(s, patch), out = { rows, levers: leversFor(key), face: ready && up >= 2 ? "happy" : ready && up <= -5 ? "watch" : "numbers", key };
  const home = b.tax.estTakeHomeMonthly - a.tax.estTakeHomeMonthly, oddsLine = ready ? (Math.abs(up) < 0.5 || oddsPct(odds) === oddsPct(was) ? ` Your odds stay at ${oddsPct(odds)}.` : ` Your odds go from ${oddsPct(was)} to ${oddsPct(odds)}.`) : "";
  if (["retireAge", "goalAnnualSpend", "planMonthlyContrib", "ssClaimAge", "risk"].includes(key) && !ready) return Object.assign(need({ s: next, raw: c.raw }, "retirement", "odds"), { patch });
  switch (key) {
    case "retireAge": {
      if (begun(b)) return already(c, "You've already stopped, going by your numbers.");
      if (begun(a)) {
        out.say = `You've already stopped, so that means going back to work. If pay covered your spending until ${p.retireAge}, your money would last in ${oddsPct(odds)} of simulated markets${oddsPct(odds) === oddsPct(was) ? ", the same as now" : `, against ${oddsPct(was)} now`}.`;
        out.more = ["If you do go back, add your pay so the tax is right."]; out.chips = ["How much can I spend?", "What are my odds?"]; break;
      }
      const can = asked === "can" || asked === "should", lead = odds >= 80 ? "Yes" : odds >= 65 ? "It's close" : "Not yet";
      out.say = `${can ? lead + ". " : ""}Retiring at ${p.retireAge}, your money lasts in ${oddsPct(odds)} of simulated markets${Math.abs(up) >= 0.5 ? `, against ${oddsPct(was)} at ${a.goal.retireAge}` : ""}. ${can ? "" : word(odds)}`.trim();
      out.more = [`You'd have about ${short(b.goal.projected)} by then in today's dollars, and enough is about ${short(b.goal.targetNestEgg)}.`];
      if (p.retireAge < 65) out.more.push(ownCover(p, p.retireAge));
      if (p.retireAge < 59.5) out.more.push(`Before 59½, most retirement accounts charge a 10% penalty. Common ways around it: money in a 401(k) at the job you leave at 55 or later, Roth contributions, a 457(b), and taxable savings. ${b.goal.early ? `On your numbers about ${pct(b.goal.early.short * 100)} of what you'd need before then can't come from those, so the odds count the 10% on it.` : "On your numbers those cover it, so the odds don't count any."}`);
      out.chips = odds < 80 ? [`What would it take to retire at ${p.retireAge}?`, "How much can I spend?"] : [`What if I retire at ${p.retireAge - 2}?`, "What if the market crashes?"];
      out.face = odds >= 80 ? "happy" : "watch"; break;
    }
    case "k401DeferralPct": {
      const add = b.tax.k401EmployeeAnnual - a.tax.k401EmployeeAnnual, match = b.tax.k401EmployerMatch - a.tax.k401EmployerMatch, tax = a.tax.totalIncomeTax - b.tax.totalIncomeTax;
      if (!paid) return Object.assign(need({ s: next, raw: c.raw }, "taxes", "match"), { patch });
      out.say = `At ${pct(p.k401DeferralPct, 1)}, you'd put ${money(b.tax.k401EmployeeAnnual)} a year into your ${C.planName(p)}${Math.abs(home) >= 1 ? ` and take home ${money(Math.abs(home))} a month ${diff(home)}` : ""}.${match > 1 ? ` Your employer would add ${money(match)} more.` : match < -1 ? ` You'd give up ${money(-match)} of match.` : ""}`;
      out.more = [`${add >= 0 ? "Putting in" : "Cutting"} ${money(Math.abs(add))} a year ${tax >= 0 ? "saves" : "adds"} ${money(Math.abs(tax))} of income tax.${oddsLine}`];
      { const c = paycheck(s, patch); if (c && c.every && Math.abs(c.home) >= 1) out.more.push(`That's about ${money(Math.abs(c.home))} ${diff(c.home)} in each paycheck.`); }
      if (num(p.k401DeferralPct) / 100 * num(p.income) > b.tax.k401Limit + 1) out.more.push(`The ${year} limit is ${money(b.tax.k401Limit)}, so I stopped there.`);
      if (asked === "should" && !missing(next, "cash").length) out.say += b.totals.monthlySurplus >= 0 ? ` You'd still have ${money(b.totals.monthlySurplus)} left over each month, so it fits.` : ` That leaves you ${money(-b.totals.monthlySurplus)} short each month, so build up to it.`;
      out.face = match > 1 ? "happy" : "numbers"; break;
    }
    case "stateCode": case "retireStateCode": {
      if (!paid && key === "stateCode") return Object.assign(need({ s: next, raw: c.raw }, "taxes", "tax"), { patch });
      if (key === "retireStateCode") { const x = a.goal.taxInRetirement, y = b.goal.taxInRetirement; out.say = `Retiring in ${stateName(p.retireStateCode)}, state income tax would be about ${money(y ? y.state : 0)} in your first year, against ${money(x ? x.state : 0)}.${oddsLine}`; out.more = ["That's income tax only. Housing, sales tax and property tax can matter more."]; break; }
      const d = b.tax.estStateTax + b.tax.statePayroll - a.tax.estStateTax - a.tax.statePayroll;
      out.say = `${stateName(p.stateCode)} would take about ${money(b.tax.estStateTax)} a year in state income tax, ${Math.abs(d) < 1 ? "the same as now" : `${money(Math.abs(d))} ${diff(d)} than ${stateName(s.profile.stateCode)}`}. You'd take home ${money(Math.abs(home))} a month ${diff(home)}.`;
      out.more = ["That's income tax only, at the same pay. Rent, home prices, property tax and sales tax can easily be bigger."]; out.chips = ["Compare it with Texas", "What are my taxes?"]; break;
    }
    case "income": case "partnerIncome":
      if (!paid) return Object.assign(need({ s: next, raw: c.raw }, "taxes", "tax"), { patch });
      out.say = `${key === "income" ? `At ${money(p[key])}, you'd` : num(p[key]) > 0 ? `With your partner at ${money(p[key])}, you'd` : "Without your partner's pay, you'd"} take home about ${money(b.tax.estTakeHomeMonthly)} a month${key === "income" ? "" : " together"}. That's ${money(Math.abs(home))} ${diff(home)}.`;
      out.more = [`Of the ${money(Math.abs(num(p[key]) - num(s.profile[key])))} change, about ${money(Math.abs(taxBill(b.tax) - taxBill(a.tax)))} goes to tax. Your federal bracket ${a.tax.marginalPct === b.tax.marginalPct ? `stays at ${pct(b.tax.marginalPct)}` : `goes from ${pct(a.tax.marginalPct)} to ${pct(b.tax.marginalPct)}, on the dollars above the line only`}.${oddsLine}`];
      if (home > 0 && ready && !begun(b)) { const put = extraSpare(s, next); if (put) out.say += ` ${b.goal.projected - a.goal.projected >= 100 ? `Your projection at ${b.goal.retireAge} goes up ${short(b.goal.projected - a.goal.projected)}, because it counts only what goes into your accounts.` : "Your projection counts only what goes into your accounts, so it barely moves."} Putting the extra to work too would add about ${short(put.projected.more)} more.`; }
      out.chips = home > 0 ? ["What should I do with the extra?", "How does my match change?"] : ["Can I still afford my spending?"]; break;
    case "goalAnnualSpend":
      out.say = `Spending ${money(p.goalAnnualSpend)} a year, your money lasts in ${oddsPct(odds)} of simulated markets${Math.abs(up) >= 0.5 ? `, against ${oddsPct(was)} now` : ""}. ${word(odds)}`;
      out.more = [begun(b) ? `Enough for that is about ${short(b.goal.targetNestEgg)}, and you have ${short(b.goal.projected)}.` : `That needs about ${short(b.goal.targetNestEgg)} saved by ${b.goal.retireAge}, and you're heading for ${short(b.goal.projected)}.`]; out.chips = ["How much can I spend?", "When can I retire?"]; out.face = odds >= 80 ? "happy" : "watch"; break;
    case "planMonthlyContrib":
      if (begun(b)) {
        const add = num(p.planMonthlyContrib) - num(s.profile.planMonthlyContrib), less = { "profile.goalAnnualSpend": Math.max(12000, num(p.goalAnnualSpend) - add * 12) };
        return { say: `You're living on your savings now, so your plan doesn't count new investing.${add > 0 ? ` Spending ${money(add)} a month less does the same job: ${moves(was, oddsWith(s, less))}.` : ""}`, acts: add > 0 ? [[`Try ${money(less["profile.goalAnnualSpend"])} a year`, { stage: less }]] : [], levers: ["goalAnnualSpend"], chips: ["How much can I spend?", "What are my odds?"], face: "numbers" };
      }
      out.say = `Investing ${money(p.planMonthlyContrib)} a month on top of your accounts, you'd have about ${short(b.goal.projected)} at ${b.goal.retireAge}, ${short(Math.abs(b.goal.projected - a.goal.projected))} ${diff(b.goal.projected - a.goal.projected)} than now.${oddsLine}`;
      out.more = [b.totals.monthlySurplus < num(p.planMonthlyContrib) + num(p.iraAnnualContrib) / 12 && !missing(next, "cash").length ? `You have about ${money(b.totals.monthlySurplus)} left over each month, so check that this fits.` : "", "In today's dollars, at your plan's growth rate."].filter(Boolean); break;
    case "ssClaimAge":
      out.say = `Claiming at ${p.ssClaimAge} pays about ${money(b.ss.atYours / 12)} a month, ${money(Math.abs(b.ss.atYours - a.ss.atYours) / 12)} ${diff(b.ss.atYours - a.ss.atYours)} than at ${s.profile.ssClaimAge}.${oddsLine}`;
      out.more = [`Waiting from 62 to 67 pays off if you live past ${b.ss.be67vs62}, and from 67 to 70 past ${b.ss.be70vs67}.`]; break;
    case "debts": case "debtExtraMonthly": {
      const home0 = b.mortgage && !a.mortgage ? b.mortgage : null;
      if (home0) { out.say = `A ${money(home0.balance)} mortgage at ${pct(home0.apr, 2)} costs ${money(home0.payment)} a month${home0.ok ? ` and lasts ${months(home0.base.months)}` : ""}.`; out.more = ["Make sure your monthly spending includes the payment, and add your home's value on Accounts."]; break; }
      if (patch["profile.mortgageExtraMonthly"] != null && !b.mortgage) { out.say = "There's no mortgage in your numbers yet. Tell me about it, like \"mortgage of 320k at 6.1%, payment 1,940\"."; out.levers = []; return out; }
      const x = a.debt.avalanche, y = b.debt.avalanche, saved = x.totalInterest - y.totalInterest, gone = !next.debts.length;
      if (b.mortgage && key === "debtExtraMonthly" && patch["profile.mortgageExtraMonthly"] != null) { const g = b.mortgage; out.say = g.ok && g.fast ? `An extra ${money(g.extra)} a month clears your mortgage ${months(g.monthsSooner)} sooner and saves ${money(g.interestSaved)} in interest.` : "That payment doesn't cover the interest yet."; out.more = [g.winner && g.winner !== "even" ? `By the original end date, ${g.winner === "invest" ? "investing it instead" : "paying it down"} comes out ${money(g.difference)} ahead at ${pct(g.investPct, 1)} growth. Paying it down is certain; growth isn't.` : ""].filter(Boolean); break; }
      out.say = gone ? `That leaves you debt-free. You'd save ${money(x.totalInterest)} in interest.` : y.months >= 600 ? "The payments wouldn't cover the interest, so that debt would never go away." : `You'd be debt-free in ${months(y.months)}${x.months !== y.months && x.months > 0 ? ` instead of ${months(x.months)}` : ""}${Math.abs(saved) >= 1 ? `, with ${money(Math.abs(saved))} ${saved > 0 ? "less" : "more"} interest` : ""}.`;
      if (num(next.profile.cash) < num(s.profile.cash)) out.more = [`That leaves ${money(next.profile.cash)} in cash, or ${months(b.liq.runwayMonths)} of essentials.`];
      out.chips = ["Pay off debt or invest?", "Can I be debt-free in 2 years?"]; out.face = saved > 0 || gone ? "happy" : "watch"; break;
    }
    case "filingStatus": out.say = `Filing as ${lower(optionLabel("filingStatus", p.filingStatus))}, your income tax goes from ${money(a.tax.totalIncomeTax)} to ${money(b.tax.totalIncomeTax)} a year.${oddsLine}`; break;
    case "kids": out.say = `With ${plural(num(p.kids), "child")}`.replace("childs", "children") + `, the child tax credit cuts your tax by about ${money(b.tax.ctc.credit)} a year. Add what they'd cost to your monthly spending to see the whole picture.`; out.chips = ["What if I spend $1,500 more a month?", "How does a 529 work?"]; break;
    case "risk": { const t = b.port.target; out.say = `${optionLabel("risk", p.risk)} means about ${t.stocks}% stocks and ${t.bonds}% bonds at your age.${oddsLine}`; out.more = ["More stocks usually means more growth and deeper drops. Choose the one you could hold through a bad year."]; break; }
    case "feePct": { const d = within(s, () => C.computeFeeDrag(a.totals.totalInvestments, Math.max(num(s.profile.feePct), num(p.feePct)), Math.min(num(s.profile.feePct), num(p.feePct)), Math.max(1, a.goal.years), C.planReturn(s.profile) * 100)); out.say = `Going from ${pct(s.profile.feePct, 2)} to ${pct(p.feePct, 2)} in fees is worth about ${money(d.lifetimeCost)} ${byThen(a)}, on what you have today.${oddsLine}`; out.chips = ["Does a brokerage window help?", "Where do I find my fees?"]; break; }
    case "planWindow": { const w = windowCase(next); out.say = p.planWindow === "yes" ? "Good to know. " + (w.verdict || "It gives you more choice than the plan's menu.") : "Got it. I'll take the brokerage window off your list."; out.chips = p.planWindow === "yes" ? ["How do I open a brokerage window?", "What would I hold in a window?"] : ["How do I lower my fees?"]; break; }
    case "planId": if (!num(p.k401MatchRatePct) && !num(p.profitSharingPct) && !(b.state.planId && (reportedPlan(b.state.planId) || {}).checked)) { out.say = `${whose(c.planName)} public filing doesn't say how the match works, so I'm not counting one yet. Your plan summary has it. Tell me, like "50% of the first 6%", and I'll add it.`; out.chips = ["50% of the first 6% of pay"]; break; }
    // falls through
    case "k401MatchRatePct": out.say = `${c.trying && num(p.k401MatchRatePct) ? `With a match of ${C.matchText(p)}, your employer would add` : `${p.planType !== "none" && c.planName ? c.planName + ": " : ""}${C.matchText(p)}. At your pay that's`} up to ${money(b.tax.k401MaxMatch)} a year${b.tax.matchGap > 1 ? `, and you'd need to put in ${pct(b.tax.k401FullMatchPct, 1)} to get all of it` : b.tax.k401MaxMatch > 0 ? ", and you'd be getting all of it" : ""}.`; out.key = "k401DeferralPct"; out.levers = ["k401DeferralPct"]; break;
    case "totalMonthly": case "essentialMonthly": if (retired(next)) { out.say = `Spending ${money(p.totalMonthly)} a month is ${money(num(p.totalMonthly) * 12)} a year. Your odds go by the ${money(p.goalAnnualSpend)} a year in your plan, so change that one to see them move.`; out.rows = []; out.levers = ["goalAnnualSpend"]; break; }
      out.say = `Spending ${money(p[key])} a month leaves you ${money(Math.abs(b.totals.monthlySurplus))} a month ${b.totals.monthlySurplus >= 0 ? "to save" : "short"}.`; out.rows = [{ label: "Left over each month", from: money(a.totals.monthlySurplus), to: money(b.totals.monthlySurplus), better: b.totals.monthlySurplus > a.totals.monthlySurplus }, { label: "Emergency fund goal", from: money(a.liq.targetCash), to: money(b.liq.targetCash), better: null }]; break;
    case "cash": out.say = `With ${money(p.cash)} in cash you could cover ${months(b.liq.runwayMonths)} of essentials. Your goal is ${b.liq.targetMonths} months.${aside(b)}`; break;
    case "iraAnnualContrib": case "hsaAnnualContrib": { const hsa = key[0] === "h", limit = hsa ? b.tax.hsaLimit : b.tax.iraLimit; out.say = `${money(p[key])} a year into your ${hsa ? "HSA" : "IRA"}${limit && num(p[key]) > limit ? ` is over the ${money(limit)} limit for ${year}, so aim for the limit.` : ` is ${limit && num(p[key]) >= limit - 1 ? "the most you can put in for " + year : `${money(Math.max(0, limit - num(p[key])))} under the ${year} limit`}.`}${oddsLine}`; break; }
    default: {
      const f = FIELDS[key], r = rows[0], what = !r ? "Your main results barely move" : /^Odds/.test(r.label) ? `Your odds go from ${r.from} to ${r.to}` : /^Projected at/.test(r.label) ? `You'd have ${r.to} ${r.label.slice(10)} instead of ${r.from}` : `${r.label} goes from ${r.from} to ${r.to}`;
      out.say = `${f ? `${fullLabel(key, p)}: ${f.kind === "money" ? money(p[key]) : f.kind === "pct" ? pct(p[key], 2) : p[key]}. ` : ""}${what}.`;
      if (key === "pensionMonthly" && b.goal.pensionFlat) { out.more = ["That counts the same dollars every year while prices rise. If yours goes up with prices, say so here."]; out.fields = ["pensionRises"]; }
    }
  }
  const several = Object.keys(patch).filter((k) => k.startsWith("profile.") && k !== "profile.localTaxPct" && k !== "profile.partnerAge").length > 1 && !["planId", "k401MatchRatePct", "debts", "filingStatus"].includes(key);
  if (several) {
    const bits = [ready && Math.abs(up) >= 0.5 && `your odds go from ${oddsPct(was)} to ${oddsPct(odds)}`, b.tax.k401EmployerMatch - a.tax.k401EmployerMatch > 1 && `your employer adds ${money(b.tax.k401EmployerMatch - a.tax.k401EmployerMatch)} more`, paid && Math.abs(home) >= 1 && `you take home ${money(Math.abs(home))} a month ${diff(home)}`].filter(Boolean);
    out.say = `${asked && ready ? (odds >= 80 ? "Yes. " : odds >= 65 ? "It's close. " : "Not yet. ") : ""}Together, ${bits.length ? list(bits) : ready ? `your odds stay at ${oddsPct(odds)}` : "your main results barely move"}.`;
    out.chips = ready && odds < 80 ? ["How do I get to 80%?", "How much can I spend?"] : out.chips; out.levers = Object.keys(patch).map((k) => k.replace("profile.", "")).filter((k) => LEVER[k]).slice(0, 3);
  }
  if (c.notes && c.notes.length) out.more = [...c.notes, ...(out.more || [])];
  if (ready) out.face = up >= 25 ? "wow" : odds >= 80 && was < 80 ? "cool" : out.face;
  // With something tried already, "against" and "less" are about this change alone, and that has to be said: what's being tried in all is counted from the saved plan.
  const alone = /\bagainst\b|\bfrom \S+ to\b|\b(more|less|sooner|later)\b[^.]*|\binstead of\b|\bsame as now\b|\bstay at\b/, said = "Compared with what you were already trying.";
  if (c.staged && Object.keys(c.staged).length) { if (alone.test(out.say || "")) out.since = true; else if ((out.more || []).some((x) => /\bodds (go from|stay at)\b/.test(x))) out.more = [...out.more, said]; }
  return Object.assign(out, { patch });
}

/* ---------- Working backwards ---------- */
export function reachOdds(c, want, fixed) {
  const wait = need(c, "retirement", "odds"); if (wait) return wait;
  if (begun(c.m)) {
    const was = c.m.mc.successRatePct, v = was >= want ? 0 : solveSpend(c.s, want).spend;
    return { say: was >= want ? `You're already there: ${oddsPct(was)}.` : v > 0 ? `You're at ${oddsPct(was)}. Spending ${money(v)} a year gets you to ${pct(want)}.` : `Spending less doesn't get you from ${oddsPct(was)} to ${pct(want)} on its own. Some pay would help most, even part time.`, acts: v > 0 ? [[`Try ${money(v)}`, { stage: { "profile.goalAnnualSpend": v } }]] : [], levers: ["goalAnnualSpend"], chips: ["How much can I spend?", "What if the market crashes?"], face: was >= want ? "happy" : v > 0 ? "numbers" : "watch" };
  }
  const s = fixed ? patched(c.s, fixed) : c.s, p = s.profile, now = model(s).mc.successRatePct;
  if (now >= want) return { say: `You're already there: ${oddsPct(now)}${fixed ? ` retiring at ${p.retireAge}` : ""}.`, patch: fixed, chips: ["When could I retire?", "How much can I spend?"], face: "happy" };
  const save = solveSaving(s, want), age = fixed && fixed["profile.retireAge"] ? null : solveRetireAge(s, want), spend = solveSpend(s, want), acts = [], ways = [];
  if (save != null) { ways.push(`invest ${money(save - num(p.planMonthlyContrib))} more a month`); acts.push([`Invest ${money(save)} a month`, { stage: { ...fixed, "profile.planMonthlyContrib": save } }]); }
  if (age) { ways.push(`work until ${age}`); acts.push([`Retire at ${age}`, { stage: { ...fixed, "profile.retireAge": age } }]); }
  if (spend && spend.spend > 0 && spend.spend < num(p.goalAnnualSpend)) { ways.push(`plan on spending ${money(spend.spend)} a year`); acts.push([`Spend ${money(spend.spend)}`, { stage: { ...fixed, "profile.goalAnnualSpend": spend.spend } }]); }
  // A bit of each: a year longer, 5% less, and whatever saving still closes the gap.
  const some = { ...fixed, "profile.goalAnnualSpend": Math.round(num(p.goalAnnualSpend) * 0.95 / 500) * 500 }; if (!(fixed && fixed["profile.retireAge"])) some["profile.retireAge"] = num(p.retireAge) + 1;
  const rest = solveSaving(patched(s, some), want);
  if (rest != null && (save == null || rest < save) && ways.length > 1) { if (rest > num(p.planMonthlyContrib)) some["profile.planMonthlyContrib"] = rest; acts.push(["A bit of each", { stage: some }]); }
  return ways.length ? { say: `You're at ${oddsPct(now)}. Any one of these gets you to ${pct(want)}: ${ways.length > 1 ? ways.slice(0, -1).join(", ") + ", or " + ways[ways.length - 1] : ways[0]}.`, more: ["Pick one to try it, then move the sliders. Nothing changes in your plan until you apply it."], acts, patch: fixed, levers: ["retireAge", "planMonthlyContrib", "goalAnnualSpend"], face: "numbers" }
    : { say: `Nothing I can change on its own gets you from ${oddsPct(now)} to ${pct(want)}. A mix of working longer, spending less and saving more might. Try the sliders.`, patch: fixed, levers: ["retireAge", "planMonthlyContrib", "goalAnnualSpend"], face: "watch" };
}

/* ---------- Side by side ---------- */
export function sideBySide(c, options, title) {
  const rows = [["Odds your money lasts", (m) => oddsPct(m.mc.successRatePct), "retirement"], [begun(c.m) ? "Invested now" : "Saved by then", (m) => short(m.goal.projected), "retirement"], ["Enough", (m) => short(m.goal.targetNestEgg), "retirement"], ["Income tax a year", (m) => money(m.tax.totalIncomeTax), "taxes"], ["Take-home a month", (m) => money(m.tax.estTakeHomeMonthly), "taxes"]];
  const ms = options.map(([, patch]) => model(patched(c.s, patch))), show = rows.filter(([, , page]) => !missing(c.s, page).length).map(([label, get]) => [label, ...ms.map(get)]).filter((r) => new Set(r.slice(1)).size > 1);
  if (!show.length) return missing(c.s, "retirement").length ? need(c, "retirement", "compare") : { say: `There's no real difference between ${list(options.map(([n]) => n))} in your numbers.` };
  const best = options.map(([name], i) => [name, ms[i]]);
  return { say: title(best), more: ["Every column runs through the same simulated markets, so any difference comes from the change alone."], table: { head: options.map(([n]) => n), rows: show }, acts: options.map(([name, patch]) => ["Try " + name, { stage: patch }]), face: "numbers" };
}

/* ---------- Plan steps ---------- */
const STEP_WORDS = [[/\b(spare|left ?over|extra) money\b/, "act_spare"], [/partner.{0,12}match|spouse.{0,12}match/, "act_partner_match"], [/\bmatch\b/, "act_match"], [/brokerage|pcra|window|self-directed/, "act_window"], [/high.?(rate|interest|apr)|credit card|\bapr\b|\bdebts?\b|\bcard\b/, "act_high_apr"], [/idle|high.?yield|hysa/, "act_idle_cash"], [/emergency|cushion/, "act_emergency_cash"], [/first month|starter/, "act_starter_cash"], [/\bhsa\b/, "act_hsa"], [/\bira\b|roth/, "act_ira"], [/\bmax|401k|rest of/, "act_401k_max"], [/\bfees?\b|expense ratio/, "act_fees"], [/power of attorney|\bpoa\b/, "act_estate_poa"], [/health care directive|living will|directive/, "act_estate_health"], [/guardian/, "act_estate_guardian"], [/beneficiar/, "act_estate_benef"], [/\bwill\b/, "act_estate_will"], [/life insurance/, "act_life"], [/disability/, "act_disability"], [/one (stock|company)|concentrat/, "act_concentration"], [/goals?\b/, "act_goals"], [/\bgap\b|invest .*more/, "act_retire_gap"]];
export function findStep(s, t) {
  const { items, info } = checklist(s), named = [...info, ...items].find((i) => i.title.toLowerCase() === t.trim().toLowerCase()); if (named) return named;
  const words = t.replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 3);
  const byTitle = items.map((i) => { const n = i.title.toLowerCase(); return [words.filter((w) => n.includes(w)).length / Math.max(3, words.length), i]; }).sort((a, b) => b[0] - a[0])[0];
  if (byTitle && byTitle[0] >= 0.6) return byTitle[1];
  for (const [re, id] of STEP_WORDS) if (re.test(t)) { const i = items.find((x) => x.id === id); if (i) return i; }
  const n = t.match(/\b(?:step|number|#)\s?(\d)\b/); if (n) return checklist(s).open[num(n[1]) - 1] || null;
  return byTitle && byTitle[0] >= 0.34 ? byTitle[1] : null;
}
/* A step's buttons, the same ones it has on Plan. A number is tried here before it's kept. */
function stepEnds(s, i) {
  const end = ending(s, i), to = i.closes && [i.closes[0], { go: i.closes.slice(1) }];
  return end === "set" ? [["Try it in my numbers", { stage: i.patch }]] : end === "rate" ? [["Enter the rate", { go: ["setup:debts"] }]] : end === "nomatch" ? [["Enter the match", { go: ["setup:k401MatchRatePct"] }], ["They don't match", { step: [i.id, "done"] }]] : end === "match" ? [["It's right", { step: [i.id, "done"] }], ["Change the match", { go: ["setup:k401MatchRatePct"] }]]
    : i.under ? [to || ["Mark done", { step: [i.id, "close"] }]] : end === "start" ? [["I've started this", { step: [i.id, "start"] }], to] : [["Mark done", { step: [i.id, "done"] }]];
}
export function aboutStep(c, i) {
  // Someone asking why, or with the step open in front of them, has read what the page says. They get another way to see it, and nothing the page has.
  const id = ofStep(i), open = c.at === "step-" + i.id, why = /^why\b/i.test(c.raw);
  if (!open && !why && i.id === "act_window") return { ...TOPIC.window.run(c), about: id };
  if (!open && !why && i.split) return { ...TOPIC.spare.run({ ...c, t: "", a: [] }), about: id };
  const acts = open ? [] : i.kind === "info" ? [["Fill it in", { go: ["setup:" + i.fields[0]] }]] : [...(i.done ? [] : stepEnds(c.s, i)), ["Open it on Plan", { go: ["plan", "step-" + i.id] }]].filter(Boolean), steps = open || why || !i.steps.length ? null : { id: i.id, items: i.steps };
  if (!id) return { say: `${i.title}. That one's from you, so all I can do is keep it on the list.`, acts, face: "calm" };
  return { ...way(c, id, { ...heard(c.last, id), step: i.id }), steps, acts };
}

/* ---------- Topics ---------- */
const doStep = (i) => [i.title, { ask: "Tell me about: " + i.title }];
const T = {};
const topic = (id, re, ask, run) => { T[id] = { id, re, ask, run }; };

/* What's going well, in words, for when someone needs to hear it. */
export function good({ m, s }) {
  const out = [];
  if (!missing(s, "cash").length && m.liq.runwayMonths >= 1) out.push(`you could cover ${months(m.liq.runwayMonths)} of essentials from cash`);
  if (!missing(s, "retirement").length && m.mc.successRatePct >= 55) out.push(`your plan lasts in ${oddsPct(m.mc.successRatePct)} of simulated markets`);
  if (m.tax.k401EmployerMatch > 0) out.push(`your employer adds ${money(m.tax.k401EmployerMatch)} a year`);
  if (m.totals.netWorth > 0 && !out.length) out.push(`you own ${money(m.totals.netWorth)} more than you owe`);
  return out;
}
topic("worry", /worr|scared|stress|anxious|overwhelm|behind\b|panic|freak|nervous|afraid|too late|hopeless|depress|struggl|can't afford|never (be able|retire)/, "I'm worried about money", (c) => {
  const { s } = c, l = checklist(s), fine = good(c);
  const first = l.now.find((i) => i.kind !== "info") || l.now[0];
  return { say: `That's a normal way to feel, and looking at it is the hard part. ${fine.length ? "Some things are working: " + list(fine) + "." : "Plenty of people start from here."}${first ? ` The one thing I'd do next is "${lower(first.title)}". Everything else can wait.` : ""}`, acts: first ? [["Show me how", { ask: "Tell me about: " + first.title }]] : [], chips: ["What if the market crashes?", "How long would my cash last?", "How am I doing?"], face: "kind" };
});
topic("panic", /^when should i sell[ ?]*$|sell (everything|it all|my (stocks|investments)|when|now)|pull (my money |everything )?out|get out of (the market|stocks)|time the market|market (timing|is (too )?high)|wait (to|for).*(invest|crash|dip)/, "Should I sell when markets drop?", (c) => {
  const x = badYear(c.m), ready = !missing(c.s, "retirement").length;
  return { say: `I wouldn't move because of the news. Selling after a drop locks it in, and you'd have to be right twice: when to leave and when to come back.${ready && c.m.p.retireAge - c.m.p.age > 5 ? ` You have ${c.m.p.retireAge - c.m.p.age} years for it to recover.` : ""}`, more: [x && x.dollars < 0 ? `A repeat of 2008 would take your ${short(c.m.totals.totalInvestments)} down about ${money(-x.dollars)}. If that's more than you could sit through, a calmer mix now is better than selling later.` : "", "Money you need within about five years shouldn't be in stocks in the first place."].filter(Boolean), chips: ["What if the market crashes?", "Is my mix right?", "What if I go conservative?"], face: "kind" };
});
topic("status", /\bhow (am i|are we|is my plan|are things|do i look|'?s my plan)\b|\bam i (ok|okay|fine|doing (ok|okay|well|good))|\b(overview|summary|check-?in|check-?up|snapshot|big picture)\b|on track|review my/, "How am I doing?", (c) => {
  const { m, s } = c, l = checklist(s), ret = missing(s, "retirement"), rows = [], t = m.totals;
  if (t.grossAssets > 0) rows.push(row("Net worth", money(t.netWorth)));
  if (!ret.length) rows.push(row(`Odds your money lasts to ${C.planToAge()}`, oddsPct(m.mc.successRatePct), m.mc.successRatePct >= 80 ? "good" : m.mc.successRatePct < 55 ? "bad" : ""));
  if (retired(s)) { if (!ret.length) rows.push(row("From savings a year", money(m.goal.netSpendFromPortfolio))); }
  else if (!missing(s, "cash").length) rows.push(row("Left over each month", money(t.monthlySurplus), t.monthlySurplus < 0 ? "bad" : ""), row("Cash cushion", `${m.liq.runwayMonths.toFixed(1)} of ${m.liq.targetMonths} months`));
  if (t.totalDebt > 0) rows.push(row("Debt", money(t.totalDebt)));
  if (ret.length) return Object.assign(need(c, "retirement", "status"), { rows });
  const o = m.mc.successRatePct;
  return { say: `${o >= 90 ? "You're in strong shape" : o >= 80 ? "You're on track" : o >= 65 ? "You're close" : "There's a gap to close"}. ${begun(m) ? "Your" : `Retiring at ${m.goal.retireAge}, your`} money lasts in ${oddsPct(o)} of simulated markets.${l.now[0] ? ` Next up: ${lower(l.now[0].title)}.` : ""}`, rows, acts: l.now[0] ? [doStep(l.now[0])] : [], chips: o >= 80 ? ["When could I retire?", "How much can I spend?"] : ["How do I get to 80%?", "What should I do next?"], face: o >= 80 ? "cool" : "watch" };
});
topic("next", /what (should|do|can) (i|we) (do|focus)|\bnext (step|move|thing)|what'?s next|where (do|should) i (start|begin)|to-?dos?\b|\bpriorit|checklist|what'?s my plan\b|\badvice\b|on my list|left to do|what (now|else)\b/, "What should I do next?", (c) => {
  const l = checklist(c.s);
  if (!l.now.length && l.under.length) return { say: `Keep going on ${list(l.under.slice(0, 3).map((i) => `"${lower(i.title)}"`))}. Nothing new comes before ${l.under.length > 1 ? "those" : "that"}.`, acts: l.under.slice(0, 3).map(doStep), chips: ["How am I doing?"], face: "watch" };
  if (!l.now.length) return { say: "You're all caught up. Update your balances every month or so and I'll tell you when something new comes up.", acts: [["Update my balances", { go: ["setup:have"] }]], face: "happy" };
  const [a, ...rest] = l.now;
  return { say: `${a.title}.${a.impact ? ` ${a.impact}.` : ""}${rest.length ? ` After that, ${list(rest.map((i) => lower(i.title)))}.` : ""}`, acts: l.now.map(doStep), more: ["The order is: match, a month of cash, expensive debt, emergency fund, then tax-advantaged accounts. Your list on Plan follows it."], chips: ["Why that order?", "I got a bonus of $5,000"], face: "watch" };
});
topic("order", /why (that|this) order|what order|which (one )?first|order of/, "Why that order?", () => ({ say: "It goes by how sure the return is. A match pays you right away, paying off a 22% card is a sure 22%, and cash keeps one bad month from becoming new debt. Investing comes after those because its return isn't certain.", chips: ["What should I do next?", "Pay off debt or invest?"] }));
/* Dollars both ways. The window's fee is a flat amount, so it's never shown as a percent of the balance. */
const windowCosts = (w) => (!w.planFee ? [] : [
  { label: "Your plan's funds", sub: `${pct(w.planFee, 2)} of the balance, so it grows with it`, value: w.moved > 0 ? `${money(w.planYearly)} this year` : pct(w.planFee, 2) },
  { label: "A window", sub: `A flat ${money(w.winFee)} a year${w.feeTyped ? "" : ", which I assume until you add your plan's own"}, plus ${pct(INDEX_FEE, 2)} for index funds`, value: w.moved > 0 ? `${money(w.yearly)} this year` : `${money(w.winFee)} a year` },
  ...(w.moved > 0 ? [row(`Difference ${w.by}`, money(w.gain), w.gain > 0 ? "good" : "bad")] : [])]);
topic("window", /brokerage ?(window|link|option|account in)|\bpcra\b|\bsdba\b|self-directed|\bschwab\b|sector|\bwindow\b/, "Should I open a brokerage window?", (c) => {
  const w = windowCase(c.s), p = c.m.p, asked = w.status === "unknown";
  if (w.fit === "none") return { say: w.status === "no" ? "Your plan doesn't offer one, so it's off your list. If that changes, set it to Yes on Investing." : "A brokerage window sits inside a 401(k), 403(b) or 457(b), so you'd need one of those first. An IRA already lets you pick any fund you like.", chips: ["Is my mix right?", "How do I lower my fees?"] };
  if (/\bcosts?\b|\bfees?\b|\bcharge|how much (is|does)/.test(c.t) && !/lower|cut|save/.test(c.t)) return { say: "The window itself often costs $0 to $100 a year, set by your plan. Schwab lists $0 commissions on online stock and ETF trades in PCRA, and some mutual funds carry a trading fee. Your plan's yearly fee notice, the 404a-5, has the exact numbers.", rows: windowCosts(w), chips: ["Should I open a brokerage window?", "What are the downsides of a window?"], face: "numbers" };
  if (/sector|\btilt|\benergy|\btech/.test(c.t)) return { say: "You can, through a brokerage window. Keep a broad mix as the core and hold a tilt to about 5% or 10%, because one sector can trail for a decade. I can't tell you which one will do well, and nobody else can either.", acts: [["Set a tilt on Investing", { go: ["investing", "window"] }]], more: ["Your plan's own menu usually stops at broad funds, so a window is the way to reach a sector and keep the tax shelter."], chips: ["What would I hold in a window?", "What are the downsides of a window?"], face: "numbers" };
  if (/how (do|can|would) (i|you) (open|get|start|set|find)|\bopen (a|one|the) brokerage/.test(c.t) && !/should/.test(c.t)) return { say: "You start it from your plan's own website, not at a bank or broker. It takes a form or two, and the money stays inside your plan.", steps: { id: "act_window", items: checklist(c.s).items.filter((i) => i.id === "act_window").flatMap((i) => i.steps) }, acts: [["See it on Investing", { go: ["investing", "window"] }]], chips: ["What would I hold in a window?", "What does a window cost?"] };
  const has = /does (my|our)|do (i|we) have|is there/.test(c.t) ? (w.status === "yes" ? "You've marked that it does. " : "I can't see that from here. Search your plan's website for \"brokerage\", or ask HR. ") : "";
  const mix = /what (would|should|do) i (hold|own|put|buy)|mix/.test(c.t) && w.moved > 0 ? windowMix(c.s, w.moved) : null;
  if (mix) return { say: `To match your ${lower(optionLabel("risk", p.risk))} risk level, about like this. Pick low-cost funds for each part, and tilt toward a sector only with money you could see lag for years.`, rows: mix.rows.map((r) => row(`${r.name}, ${pct(r.share)}`, money(r.dollars))), acts: [["Set a tilt on Investing", { go: ["investing", "window"] }]], more: ["These are types of funds, not picks. I don't recommend specific ones."] };
  return { say: `${has}${w.verdict} It lets you pay less in fees, set the mix to your own risk level, and reach sectors your plan's menu skips.${asked ? " First check if your plan has one. Schwab calls it PCRA and Fidelity calls it BrokerageLink." : ""}`, rows: windowCosts(w, p), steps: { id: "act_window", items: checklist(c.s).items.filter((i) => i.id === "act_window").flatMap((i) => i.steps) }, more: ["Worth weighing: " + WINDOW_CONS.map(([k, v]) => lower(k) + " (" + lower(v).replace(/\.$/, "") + ")").slice(0, 2).join("; ") + "."], acts: [["See it on Investing", { go: ["investing", "window"] }], ...(asked ? [["My plan has one", { apply: { "profile.planWindow": "yes" }, label: "Plan has a brokerage window" }], ["It doesn't", { apply: { "profile.planWindow": "no" }, label: "No brokerage window" }]] : [])], chips: ["What would I hold in a window?", "What are the downsides of a window?"], face: "numbers" };
});
topic("windowCons", /(downside|risk|catch|drawback|con)s? (of|to|with) (a |the )?(brokerage|window|pcra)/, "What are the downsides of a window?", () => ({ say: "There are four things to weigh before you open one.", rows: WINDOW_CONS.map(([k, v]) => ({ label: k, sub: v, value: "" })), chips: ["Should I open a brokerage window?"] }));
topic("myplan", /\bmy (401k|403b|457b?|tsp|plan|work(place)? plan|employer'?s? plan|retirement plan) (is )?(any )?(good|bad|decent|ok|worth it|stack up|compare)\b|\b(good|bad|decent) (401k|403b|work plan|employer plan)\b|(grade|rate|review) my (401k|403b|plan)\b/, "Is my 401(k) any good?", (c) => {
  const wait = need(c, "taxes", "myplan"); if (wait) return wait;
  const { tax: t } = c.m, p = c.m.p, w = windowCase(c.s), adds = t.k401MaxMatch + t.profitSharing, share = p.income > 0 ? adds / p.income * 100 : 0, cheap = w.planFee > 0 && w.planFee <= 0.2;
  if (p.planType === "none") return { say: "You haven't added a plan at work yet. Search for your employer, or add it by hand.", acts: [["Find my employer", { go: ["finder"] }]] };
  const good = [share >= 4 && "the employer money", cheap && "the low fees", w.status === "yes" && "the brokerage window"].filter(Boolean), weak = [!(adds > 0) && "there's no employer money entered", w.planFee > 0.2 && `its funds cost ${pct(w.planFee, 2)}, against about 0.05% for broad index funds`].filter(Boolean);
  return { say: `${good.length ? `What's good is ${list(good)}.` : ""}${weak.length ? ` What isn't: ${list(weak)}.` : ""}${w.planFee > 0 ? "" : " Add what its funds cost to see the rest."}`.trim(), rows: [row("Most your employer adds", `${money(adds)} a year, ${pct(share, 1)} of pay`), row("Average fund fee", w.planFee > 0 ? pct(w.planFee, 2) : "Not entered"), row("Brokerage window", { yes: "Yes", no: "No" }[w.status] || "Not sure")], acts: [w.planFee > 0.2 && ["See the window", { go: ["investing", "window"] }]], chips: ["Am I getting my full match?", "Should I open a brokerage window?"], face: weak.length ? "watch" : "happy" };
});
topic("match", /\bmatch\b|free money/, "Am I getting my full match?", (c) => {
  const wait = need(c, "taxes", "match"); if (wait) return wait;
  if (!(c.m.tax.k401MaxMatch > 0)) return { say: "You haven't entered a match. Search for your employer, or paste the match line from HR here and I'll read it.", acts: [["Find my employer", { go: ["finder"] }]], chips: ["50% of the first 6% of pay", "What is an employer match?"] };
  return fullMatch(c);
});
topic("rothpre", /(roth|pre-?tax|traditional)\b.{0,20}\b(or|vs\.?|versus)\b.{0,20}(roth|pre-?tax|traditional)|should i (do|use|go|pick|choose|be).{0,14}\b(roth|pre-?tax|traditional)|is (a )?roth( ira)? (better|worth)/, "Roth or pre-tax?", (c) => {
  const wait = need(c, "retirement", "rothpre") || need(c, "taxes", "rothpre"); if (wait) return wait;
  const r = rothOrPreTax(c.s); if (!r) return { say: "Usually: Roth when your tax rate is low now, pre-tax when it's high now. Turn on taxes in retirement to compare your own." };
  return { say: r.pick === "even" ? `It's close to a tie for you, so some of each is sensible. You'd save ${pct(r.now)} now and pay about ${pct(r.later)} later.` : `${r.pick === "Roth" ? "Roth" : "Pre-tax"} looks better for you. You'd save ${pct(r.now)} in tax now on pre-tax money, and pay about ${pct(r.later)} on it in retirement.`, rows: [row(`$1,000 of pay, pre-tax, after ${plural(r.years, "year")}`, money(r.pre)), row("The same $1,000 as Roth", money(r.roth))], more: ["Future tax rates are a guess. Having some of each lets you choose which to draw from later.", "Your match goes in either way, so this never affects it."], chips: ["Should I convert to Roth?", "What tax bracket am I in?"], face: "numbers" };
});
topic("convert", /\bconver(t|sion|ting)\b/, "Should I convert to Roth?", (c) => {
  const wait = need(c, "taxes", "convert"); if (wait) return wait;
  const r = rothRoom(c.s), x = rothOrPreTax(c.s);
  if (retired(c.s) && r.convertible > 0) return { say: `You have ${money(r.convertible)} in pre-tax IRAs. How much fits in a low bracket depends on what you withdraw this year and how much of your Social Security is taxed, and I don't work that out yet. A tax preparer can size it.`, more: ["A conversion can also raise your Medicare premium two years later."], face: "kind" };
  if (!(r.convertible > 0)) return { say: "You don't have a pre-tax IRA to convert. Money in a 401(k) can sometimes move too, but that depends on your plan.", chips: ["Roth or pre-tax?", "What is a backdoor Roth?"] };
  return { say: `You have ${money(r.convertible)} in pre-tax IRAs. ${x && x.now > x.later + 2 ? `Converting now means paying ${pct(x.now)} to avoid about ${pct(x.later)} later, so waiting for a lower-income year looks better.` : "Converting at your rate now looks reasonable if you can pay the tax from cash."}`, rows: r.rows.map((b) => row(`Room in the ${pct(b.rate)} bracket: ${money(b.amount)}`, `${money(b.cost)} tax`)), more: ["Good years to convert: a job gap, a sabbatical, or early retirement before Social Security starts."], face: "numbers" };
});
topic("limits", /\blimits?\b|how much (can|could|am i allowed)( i| to)? ?(put|contribute|save) (in|to)|contribution max|most i can (put|contribute)/, "What are this year's contribution limits?", (c) => {
  const t = c.m.tax;
  return { say: `For ${t.year}, at your age:`, rows: [t.k401Limit > 0 && row(`Your ${t.planName}`, money(t.k401Limit)), t.k401TotalLimit > 0 && row("With employer and after-tax money", money(t.k401TotalLimit)), row(t.rothStatus === "Backdoor Roth" ? "IRA (Roth needs the backdoor)" : "IRA, Roth or traditional", money(t.iraLimit)), t.hsaEligible ? row("HSA", money(t.hsaLimit)) : row("HSA", "Needs a high-deductible plan")].filter(Boolean), more: ["You get extra room from age 50, and a bit more from 60 to 63."], chips: ["What if I max my 401(k)?", "Can I use a Roth IRA?"], face: "numbers" };
});
topic("rothira", /(can|could|am) i .{0,22}\broth( ira)?\b|roth (ira )?(eligib|income)|too much for (a )?roth/, "Can I use a Roth IRA?", (c) => {
  const wait = need(c, "taxes", "rothira"); if (wait) return wait;
  const t = c.m.tax, way = iraWay(t, c.s); return { say: t.rothStatus === "Backdoor Roth" ? `Not directly. Your income is over the ${t.year} line of ${money(t.rothPhaseOut[1])}. ${way.pre >= way.cap ? `The backdoor route would be ${taxedWhy(way)}.` : `The backdoor route still works: a traditional IRA, then a conversion.${taxedWhy(way) && ` It would be ${taxedWhy(way)}.`}`}` : t.rothStatus === "Full Direct" && !(t.iraLimit > 0) ? `Not for ${t.year}. An IRA takes money you earned by working that year, or that your spouse did if you file together, and there's no pay in your numbers.` : t.rothStatus === "Full Direct" ? `Yes, up to ${money(t.iraLimit)} for ${t.year}. The limit starts to shrink at ${money(t.rothPhaseOut[0])} of income, and yours is about ${money(t.magiEst)}.` : `Partly. Your income is between ${money(t.rothPhaseOut[0])} and ${money(t.rothPhaseOut[1])}, so you can put in less than the full ${money(t.iraLimit)}.`, chips: ["What is a backdoor Roth?", "Roth or pre-tax?"] };
});
/* The change being asked about, or else the first open step that's made through payroll. */
topic("paycheck", /payroll|\b(each|every|per|my next) (pay ?)?(check|stub)|pay ?checks?\b.{0,24}(change|shrink|smaller|lower|less|drop|go down)|(change|affect|shrink|do to|cut).{0,20}pay ?check|percent.{0,20}(enter|put in|type in)/, "What do I enter on my payroll site?", (c) => {
  const wait = need(c, "taxes", "paycheck"); if (wait) return wait;
  const step = checklist(c.live).open.find((i) => paidThrough(i.patch)), asked = Object.fromEntries(["k401DeferralPct", "hsaAnnualContrib", "partnerDeferralPct"].filter((k) => num(c.s.profile[k]) !== num(c.live.profile[k])).slice(0, 1).map((k) => ["profile." + k, num(c.s.profile[k])]));
  const own = Object.keys(asked).length > 0, patch = own ? asked : step && step.patch;
  if (!patch) return { say: "Nothing on your list needs a payroll change right now. Give me a percent to try and I'll show what it does to each check.", chips: ["What if I put in 10%?", "What are this year's contribution limits?"] };
  const x = paycheck(c.live, patch), name = x.theirs ? `your partner's ${x.name}` : `your ${x.name}`;
  if (!x.every) return { say: `How often ${x.theirs ? "is your partner" : "are you"} paid? Then I can work it out for each check.`, fields: [x.field], again: c.raw };
  return { say: `Enter ${x.pct ? pct(x.enter, 1) + " of pay" : C.fmtMoney(x.enter, 2) + " a paycheck"} for ${name}${own ? "" : ` to ${lower(step.title)}`}. Each check would be about ${money(Math.abs(x.home))} ${x.home < 0 ? "smaller" : "bigger"}.`,
    rows: [{ label: `Into ${name}, each check`, from: C.fmtMoney(x.from, 2), to: C.fmtMoney(x.to, 2), better: null }, x.match[1] > 0 && { label: "Employer adds, each check", from: C.fmtMoney(x.match[0], 2), to: C.fmtMoney(x.match[1], 2), better: x.match[1] > x.match[0] + 0.005 ? true : null }],
    more: ["It spreads any bonus and the year's tax evenly, so a real pay stub will differ a little."], acts: step && !own ? [["Open it on Plan", { go: ["plan", "step-" + step.id] }]] : [], chips: ["Am I getting my full match?"], face: "numbers" };
});
topic("tax", /\btax(es|ed)?\b|\bbracket|take.?home|paycheck|after tax|withh/, "What are my taxes?", (c) => {
  const wait = need(c, "taxes", "tax"); if (wait) return wait;
  const t = c.m.tax, cut = /\b(lower|cut|reduce|save|less|pay less|avoid)\b/.test(c.t);
  if (cut) { const { to: most, why } = planMost(c.s), plays = [[`Fill your ${t.planName}`, Math.max(0, Math.min(t.k401Limit, t.yourIncome * most / 100) - t.k401EmployeeAnnual), t.k401Limit > 0, { "profile.k401DeferralPct": most }], ["Fill your HSA", t.hsaGap, t.hsaEligible, { "profile.hsaAnnualContrib": Math.round(t.hsaLimit) }]].filter(([, room, ok]) => ok && room > 1).map(([label, room, , patch]) => ({ label, room, patch, saves: t.totalIncomeTax - model(patched(c.s, patch)).tax.totalIncomeTax }));
    return plays.length ? { say: `The biggest lever is pre-tax saving. ${plays[0].label} and you'd pay about ${money(plays[0].saves)} less this year.`, rows: plays.map((x) => row(`${x.label}: ${money(x.room)} of room`, `${money(x.saves)} less tax`, "good")), acts: plays.map((x) => ["Try: " + lower(x.label), { stage: x.patch }]), more: [why === "employer" && plays[0].patch["profile.k401DeferralPct"] && `That stops at ${pct(most, 1)} of pay. Any more would push out money from your employer.`, "That tax comes back when you take the money out, usually at a lower rate."].filter(Boolean), chips: ["Roth or pre-tax?"] } : { say: "You've already used the pre-tax room I can see. Timing gifts, deductions and capital losses can help too, and a tax preparer can look at those.", chips: ["Roth or pre-tax?"] }; }
  return { say: /\b(effective|average|overall) (tax )?rate\b|\bwhat (percent|percentage)\b/.test(c.t) ? `All your taxes together come to ${pct(taxBill(t) / Math.max(1, t.householdGross) * 100, 1)} of your pay. Federal income tax on its own is ${pct(t.effectivePct, 1)}.` : /bracket/.test(c.t) ? `Your federal bracket is ${pct(t.marginalPct)}. That's only the rate on your last dollars. Your income tax averages ${pct(t.effectivePct, 1)} of pay.` : `You'll pay about ${money(taxBill(t))} in ${t.year} and take home ${money(t.estTakeHomeMonthly)} a month.`, rows: [row("Federal income tax", money(t.fedTax)), row(`${t.stateName || "State"} income tax`, money(t.estStateTax + t.localTax)), row("Social Security and Medicare", money(t.estFica + t.seTax)), t.statePayroll > 0 && row(`${t.stateName} payroll tax`, money(t.statePayroll)), row("Take-home a year", money(t.estTakeHomeAnnual))], chips: ["How do I pay less tax?", "What if I move to Texas?"], face: "numbers" };
});
topic("reach", /what (would|will) it take|(get|bring|raise|improve|boost|increase|bump).{0,20}(odds|chance|success|(?<!\b(401k|403b|457b|tsp|match|plan|salary|pay|contribution|savings|roth|hsa|ira)\b.{0,14})to \d\d ?%)|how (can|do|could) i retire (earl|soon)|better odds|close (the|my) gap/, "How do I get to 90% odds?", (c) => {
  const age = c.a.find((x) => !x.pct && !x.money && x.v >= 40 && x.v <= 75 && /retir/.test(c.t)), hope = c.a.find((x) => x.pct && x.v > 50 && x.v < 100), now = missing(c.s, "retirement").length ? 0 : c.m.mc.successRatePct;
  return reachOdds(c, hope ? hope.v : now >= 80 && !age ? 95 : age ? 80 : now >= 70 ? 90 : 80, age ? { "profile.retireAge": age.v } : null);
});
topic("when", /when (can|could|will|should) i (retire|stop|quit)|earliest|how (soon|early) (can|could)|retire (early|earlier|sooner)|\bfire\b(?! )|financial(ly)? independen/, "When could I retire?", (c) => {
  if (begun(c.m)) return already(c);
  const wait = need(c, "retirement", "when"); if (wait) return wait;
  const at = solveRetireAge(c.s, 85), low = solveRetireAge(c.s, 70), p = c.m.p;
  if (!at) return { say: `Not by 75 at today's saving and spending of ${money(p.goalAnnualSpend)} a year. More saving or a smaller budget changes that quickly.`, levers: ["planMonthlyContrib", "goalAnnualSpend", "retireAge"], chips: ["How do I get to 80%?"], face: "watch" };
  return { say: `Around ${at}, if you want 85% odds.${low && low < at ? ` You could stretch to ${low} at about 70%.` : ""}${at < num(p.retireAge) ? ` That's ${plural(num(p.retireAge) - at, "year")} before your plan.` : at > num(p.retireAge) ? ` That's ${plural(at - num(p.retireAge), "year")} after your plan.` : " That's what you planned."}`, acts: [[`Try ${at}`, { stage: { "profile.retireAge": at } }]], levers: ["retireAge", "goalAnnualSpend"], more: [`It counts health cover before 65, taxes, and Social Security from ${p.ssClaimAge}.`], chips: ["What would it take to retire at " + Math.max(num(p.age) + 2, at - 5) + "?", "How much can I spend?"], face: "happy" };
});
topic("spend", /how much (can|could|should) i (spend|withdraw|take out|live on)|safe(ly)? (spend|withdraw)|safe withdrawal|spend in retirement/, "How much can I spend in retirement?", (c) => {
  const wait = need(c, "retirement", "spend"); if (wait) return wait;
  const v = c.m.safe.spend, p = c.m.p, out = begun(c.m); if (!(v > 0)) return { say: out ? "Your savings don't support a yearly budget at 85% odds." : `At ${c.m.goal.retireAge}, your savings don't support a yearly budget at 85% odds yet.`, chips: ["How do I get to 80%?"], face: "watch" };
  return { say: `About ${money(v)} a year${out ? "" : ` from ${c.m.goal.retireAge}`}, in today's dollars, at 85% odds. You're planning on ${money(p.goalAnnualSpend)}${v > num(p.goalAnnualSpend) * 1.02 ? ", so there's room" : v < num(p.goalAnnualSpend) * 0.98 ? ", which is more than that" : ""}.`, rows: [row("A year", money(v)), row("A month", money(v / 12))], acts: Math.abs(v - num(p.goalAnnualSpend)) > 500 ? [[`Try ${money(v)}`, { stage: { "profile.goalAnnualSpend": v } }]] : [], levers: ["goalAnnualSpend", "retireAge"], chips: ["When could I retire?", "How is this worked out?"], face: "numbers" };
});
topic("ahead", /coming up|\b(what'?s|what is|years?|dates?) ahead\b|\bmilestones?\b|time ?line|(important|key|big|next|upcoming) dates?\b|what happens (when|at) (i|age|\d)/, "What's coming up?", (c) => {
  const all = datesAhead(c.s), age = (c.a.find((x) => !x.pct && !x.money && x.v > num(c.m.p.age) && x.v <= 95) || {}).v, near = age ? all.filter((x) => x.age === Math.floor(age)) : all.slice(0, 4);
  if (!all.length) return { say: "Nothing yet. Dates show up once you add your age, a debt or a goal.", acts: [["Open Goals and debts", { go: ["goals"] }]] };
  return { say: !age ? "Here's what comes first." : near.length ? `Here's what happens the year you're ${age}.` : `Nothing changes the year you're ${age}, going by your numbers.`, rows: near.map((x) => ({ label: x.title, sub: x.detail, value: x.when })), acts: [[all.length > 1 ? `See all ${all.length} dates` : "See it", { modal: "ahead" }]], face: "calm" };
});
topic("coast", /stop (saving|investing|contributing)|\bcoast/, "Can I stop saving now?", (c) => {
  if (begun(c.m)) return already(c);
  const wait = need(c, "retirement", "coast"); if (wait) return wait;
  const stop = { "profile.planMonthlyContrib": 0, "profile.iraAnnualContrib": 0, "profile.k401DeferralPct": 0 }, o = oddsWith(c.s, stop), keep = { ...stop, "profile.k401DeferralPct": Math.min(num(c.m.p.k401DeferralPct), c.m.tax.k401FullMatchPct || 0) }, k = oddsWith(c.s, keep);
  return { say: `If you stopped today, your money would last in ${oddsPct(o)} of simulated markets, against ${oddsPct(c.m.mc.successRatePct)} now.${c.m.tax.k401MaxMatch > 0 ? ` Keep enough going in for the match and it's ${oddsPct(k)}.` : ""}`, acts: [["Try it", { stage: c.m.tax.k401MaxMatch > 0 ? keep : stop }]], chips: ["When could I retire?", "How much do I need to retire?"], face: o >= 80 ? "happy" : "watch" };
});
topic("future", /millionaire|\bhow (many years|long)\b.{0,12}\b(until|till|to|before)\b.{0,16}\b(million|\d{3}k)\b|how much (will|would) i have|when will i (have|reach|hit)|\bprojected\b|projection/, "How much will I have when I retire?", (c) => {
  const wait = need(c, "retirement", "future"); if (wait) return wait;
  const g = c.m.goal, sum = /millionaire/.test(c.t) ? 1e6 : (c.a.find((x) => x.v >= 1e5) || {}).v, age = (c.a.find((x) => !x.pct && !x.money && x.v > num(c.m.p.age) && x.v <= 95) || {}).v, at = (a) => (g.trajectory.find((x) => x.age === a) || {}).balance;
  if (sum) { const hit = reaches(c.m, sum); return { say: begun(c.m) ? `${hit === num(c.m.p.age) ? "You're there already." : hit ? `Around age ${hit}, in the middle result.` : "Not in the middle result, after what you take out."} You have about ${short(g.projected)} now.` : hit ? `Around age ${hit}, in today's dollars, if markets average what your plan expects.` : `Not before you retire at ${g.retireAge}. You're heading for about ${short(g.projected)}.`, chips: ["How much do I need to retire?", "What if I invest $250 more a month?"], face: hit ? "happy" : "watch" }; }
  if (age && age < num(c.m.p.retireAge)) return { say: `About ${short(at(age))} at ${age}, in today's dollars, on an average path.`, chips: ["How much do I need to retire?"] };
  const mc = c.m.mc, mark = markAge(c.m), i = mc.ages.indexOf(mark);
  return { say: begun(c.m) ? `You have about ${short(g.projected)} now. In the middle result that's about ${short(mc.p50[i])} at ${mark}, in today's dollars, after what you take out.` : `About ${short(g.projected)} at ${g.retireAge}, in today's dollars, on an average path. Enough is about ${short(g.targetNestEgg)}.`, rows: i >= 0 ? [row("If markets do well", short(mc.p90[i])), row("Middle result", short(mc.p50[i])), row("If markets are poor", short(mc.p10[i]))] : [], levers: ["planMonthlyContrib", "retireAge"], chips: ["What are my odds?", "Can I stop saving now?"], face: "numbers" };
});
/* Money left over every month, or part of it: the same split as the step on Plan. On top of a change being tried, it's what that change frees up. */
topic("spare", /\b(what|where|how) (should|do|can|could|would) (i|we) (do with|put|use|split|divide|invest|send) (all )?(the |my |our |an? |that |this )?(extra|spare|left ?over|surplus|raise|pay rise|difference)\b(?! (cash|principal|payments?|room|bedroom))|\bwhere should (the|my|our|that|this) (extra|spare|left ?over|raise)\b|\bsplit (up )?(the |my |our )?(extra|spare|left ?over|raise)\b|\b(spare|left ?over|extra) money\b.{0,24}\b(each|every|a|per) month\b/, "What should I do with my spare money each month?", (c) => {
  // One sum, like an inheritance, isn't money that comes every month. "The extra $1,100" after trying a raise is.
  if (/\b(inherit\w*|bonus|refund|windfall|lump sum|one.?time)\b/.test(c.t) || (c.a.some((x) => !x.pct && x.v >= 20) && !/\b(month|monthly|year|yearly|annual|annually|week|weekly|paycheck|raise|pay rise)\b/.test(c.t) && !(c.staged && /\bthe (extra|difference)\b/.test(c.t)))) return T.windfall.run(c);
  const wait = ["taxes", "cash", "retirement"].map((k) => need(c, k, "spare")).find(Boolean); if (wait) return wait;
  if (begun(c.m) || noPay(c.s)) return { say: "That split is for people still saving from their pay. You're living on your savings, so the question is what you take out each year.", chips: ["How much can I spend?", "Which account should I withdraw from first?"], face: "calm" };
  const sum = (c.a.find((x) => !x.pct && x.v >= 20) || {}).v || 0, per = /\b(month|monthly)\b/.test(c.t) ? 1 : /\b(year|yearly|annual|annually)\b/.test(c.t) ? 12 : 0, said = per ? sum / per : 0, raise = !said && c.staged && /extra|raise|difference|rise/.test(c.t) ? extraSpare(c.live, c.s) : null, kept = splitSpare(c.s), x = said ? splitSpare(c.s, { total: said }) : raise || (kept.room >= kept.least ? kept : splitSpare(c.s, { total: kept.free }));
  if (x.free < x.least) return { say: x.free < -1 ? `There isn't any yet. Your spending and saving come to ${money(-x.free)} a month more than you take home.` : `There's next to nothing left each month, about ${money(x.free)}, so everything is spoken for already.`, chips: ["How can I save more each month?", "I got a bonus of $5,000"], face: "watch" };
  const rows = x.rows.filter(used).map((r) => ({ ...r, shown: Math.max(0, r.shown) })), { now, then } = x.projected, age = c.m.goal.retireAge, waits = x.rows.some((r) => r.need) || x.next.length > 0, on = !c.staged && spareMoney(c.live);
  return { say: `${said && said > x.free + 1 ? `You have about ${money(x.free)} a month spare, so I'll split that. ` : said ? "" : raise ? `That change leaves you about ${money(x.total)} a month extra. ` : `You have about ${money(x.total)} a month spare. `}The usual order sends ${list(rows.slice(0, 3).map((r) => `${money(r.shown)} a month to ${called(r, x)}`))}${rows.length > 3 ? ", then the rest below" : ""}.${then - now >= 100 ? ` Kept up until ${age}, you'd have about ${short(then)} instead of ${short(now)}.` : ""}`,
    rows: [...rows.map((r) => ({ label: r.label, sub: lineNote(r, x, true), value: money(r.shown) })), ...(x.left >= 1 ? [row("Still spare", money(x.left))] : []), ...x.next.map((n) => ({ label: n.label, sub: waitNote(n), value: "Later" }))],
    acts: [x.sets >= 1 && ["Try it", { stage: x.patch, split: x }], on && ["Change the amounts on Plan", { go: ["plan", "step-act_spare"] }]].filter(Boolean),
    more: ["Your projection counts only money you've said you're saving, so none of this is in it yet.", ...spareNotes(x), waits && "Cash, debt and dated goals come first, and what they took moves to the accounts once they're done.", "These are kinds of accounts, not investments to buy."].filter(Boolean), chips: ["Why that order?", "What are my odds?"], face: "coin" };
});
topic("invest", /\b(good|best|right) (first|beginner|starter) investment\b|how (do|should|can) i (start |begin )?invest|(start|begin) investing|where (do|should) i (start )?invest|(good|bad|right) time to invest/, "How do I start investing?", (c) => ({ say: /time to/.test(c.t) ? "Nobody can tell you, and waiting for a better moment usually costs more than a bad start. If you won't need the money for five years or more, putting in a bit every month takes the guessing out." : `Start where you get help: your plan at work up to the match, then an IRA${c.m.tax.hsaEligible ? " or HSA" : ""}. Pick a low-cost mix that fits your risk level, about ${c.m.port.target.stocks}% stocks for you, and set it to run every payday.`, more: ["A target-date fund does the whole mix for you. A few broad index funds do it for less, if you'll rebalance yearly."], chips: ["Am I getting my full match?", "What is an index fund?", "What should I do next?"] }));
topic("inflation", /inflation|prices (rise|go up)/, "What about inflation?", (c) => ({ say: `It's already in here: results are in today's dollars, and growth is counted after inflation. A long stretch of high inflation hurts cash, bonds and fixed pensions most. Social Security rises with prices, and stocks have usually kept up over time.${c.m.goal.pensionFlat ? " Your pension is counted as one that doesn't rise." : ""}`, acts: [["Try 1% less growth", { ask: "What if returns are 4%?" }]], chips: ["What if the market crashes?"] }));
topic("rent", /\brent(ing)? (or|vs\.?|versus) (buy|own)|(buy|own)(ing)? (or|vs\.?|versus) rent/, "Should I rent or buy?", () => ({ say: "Mostly it depends on how long you'd stay. Buying and selling both cost several percent of the price, so it often takes around five years to beat renting. Local rents and prices can move that a lot.", chips: ["How much house can I afford?", "How are my goals going?"] }));
topic("done", /what (have|did) i (done|finish|complete|do so far)|\bmy progress\b|how far along/, "What have I finished?", (c) => { const l = checklist(c.s); return { say: l.done.length ? `${plural(l.done.length, "step")} done, ${l.open.length} to go.` : `Nothing finished yet, and ${plural(l.open.length, "step")} on your list.`, rows: [...l.done.map((i) => row(i.title, "Done", "good")), ...l.under.map((i) => row(i.title, "Under way"))], acts: [["Open Plan", { go: ["plan"] }]], chips: ["What should I do next?"], face: l.done.length ? "happy" : "watch" }; });
topic("hsa", /\bhsa\b/, "Should I use an HSA?", (c) => { const t = c.m.tax; return t.hsaEligible ? { say: `Yes. It's the only account that skips tax going in, growing and coming out for health costs. ${t.hsaGap > 1 ? `You have ${money(t.hsaGap)} of room left for ${t.year}${t.preTaxSavePct > 0 ? `, worth about ${money(t.hsaGap * t.preTaxSavePct / 100)} in income tax` : ""}.` : `You're already using the full ${money(t.hsaLimit)}.`}`, acts: t.hsaGap > 1 ? [[`Try ${money(t.hsaLimit)}`, { stage: { "profile.hsaAnnualContrib": Math.round(t.hsaLimit) } }]] : [], levers: ["hsaAnnualContrib"], more: ["Through payroll it also skips Social Security and Medicare tax."], face: "numbers" } : { say: "Only if you have a high-deductible health plan. If you do, add it and I'll show what it's worth.", fields: ["hsaType"], again: c.raw }; });
topic("odds", /\bodds\b|\bchances?\b|success rate|run out|\blast\b.{0,20}(money|savings|retire)|(money|savings).{0,20}\blast\b|enough to retire|am i (saving|going to) enough|will i (be ok|have enough|make it)|can i retire\b(?!.*\d)|is \d+ ?% (good|enough|ok|okay|bad|high|low)/, "What are my odds?", (c) => {
  const wait = need(c, "retirement", "odds"); if (wait) return wait;
  const { mc, goal: g, p } = c.m, o = mc.successRatePct, out = begun(c.m), mark = markAge(c.m), i = mc.ages.indexOf(mark);
  return { say: `Your money lasts to ${mc.endAge} in ${oddsPct(o)} of 600 simulated markets${out ? "" : `, retiring at ${mark}`}. ${word(o)}`, rows: [row(`Middle result at ${mark}`, short(mc.p50[i] || g.projected)), row("If markets are poor", short(mc.p10[i] || 0)), row(out ? "Enough for what you spend" : "Enough to retire on", short(g.targetNestEgg))], more: ["Each run draws good and bad years at random, with the same average your plan uses. It's an estimate, not a promise."], levers: ["retireAge", "goalAnnualSpend", "planMonthlyContrib"], chips: o < 80 ? ["How do I get to 80%?", "What if the market crashes?"] : ["When could I retire?", "What if the market crashes?"], face: o >= 80 ? "cool" : "watch" };
});
topic("enough", /how much (do|will|should|would) i need|nest egg|my number|(?<!.*(emergency|cash|insur).*)\benough\b(?!.*(emergency|cash|insur|to buy|for an? ))|target (number|amount)/, "How much do I need to retire?", (c) => {
  const wait = need(c, "retirement", "enough"); if (wait) return wait;
  const g = c.m.goal, p = c.m.p;
  if (begun(c.m)) {
    const v = c.m.safe.spend, due = num(p.age) < num(p.ssClaimAge) ? ` from ${p.ssClaimAge}` : "";
    return { say: g.targetNestEgg > 0 ? `Enough for what you spend is about ${short(g.targetNestEgg)}, and you have ${short(g.projected)}${g.shortfall > 0 ? `, so you're ${short(g.shortfall)} short` : ""}.` : `Yes. Social Security and your other income cover what you spend, and you have ${short(g.projected)} besides.`, rows: [row("Spending a year", money(g.goalAnnualSpend)), row("From savings this year", money(g.netSpendFromPortfolio)), row("Short by", g.shortfall > 0 ? short(g.shortfall) : "Nothing", g.shortfall > 0 ? "bad" : "good")], more: [`${g.ssAnnual > 0 ? `Social Security covers ${money(g.ssAnnual)} a year${due}, and savings` : "Savings"} cover the rest at a ${pct(g.withdrawalRatePct, 1)} withdrawal rate.`, g.shortfall > 0 && v > 0 && v < g.goalAnnualSpend ? `Going by your odds, about ${money(v)} a year would last in 85% of simulated markets.` : ""].filter(Boolean), chips: ["What are my odds?", "How much can I spend?"], face: "numbers" };
  }
  return { say: `${g.targetNestEgg > 0 ? `About ${short(g.targetNestEgg)} by ${g.retireAge}, in today's dollars.` : "Nothing more. Social Security and your other income cover what you plan to spend."} You're heading for ${short(g.projected)}${g.shortfall > 0 ? `, so you're ${short(g.shortfall)} short` : ""}.`, rows: [row("Spending a year", money(g.goalAnnualSpend)), row("From savings, first year", money(g.netSpendFromPortfolio)), g.monthlyGap > 0 ? row("Extra a month to close it", money(g.monthlyGap)) : row("Short by", "Nothing", "good")], more: [`Social Security covers ${money(g.ssAnnual)} a year from ${p.ssClaimAge}, and savings cover the rest at a ${pct(g.withdrawalRatePct, 1)} withdrawal rate.`, g.coastReached ? "You could stop adding to savings today and still get there by the average path." : `If you had ${short(g.coastNumber)} invested today, you could stop adding to it.`], chips: ["What are my odds?", "How much can I spend?"], face: "numbers" };
});
topic("ss", /social security|\bssa?\b|when should i claim|claim(ing)? (age|early|late)/, "When should I claim Social Security?", (c) => {
  if (missing(c.s, "retirement").length) return need(c, "retirement", "ss");
  const x = c.m.ss, p = c.m.p, best = [62, 67, 70].map((a) => [a, oddsWith(c.s, { "profile.ssClaimAge": a })]);
  return { say: `Waiting pays more for life. Claiming at 67 comes out ahead of 62 if you live past ${x.be67vs62}, and 70 beats 67 past ${x.be70vs67}.`, table: { head: ["At 62", "At 67", "At 70"], rows: [["A month", money(x.a62 / 12), money(x.a67 / 12), money(x.a70 / 12)], ["Odds", ...best.map(([, o]) => oddsPct(o))]] }, more: [num(p.ssBenefitAt67) > 0 ? "From the statement amount you entered." : "Estimated from today's pay. Your statement at ssa.gov is more exact.", "If you're married, the higher earner waiting also protects whoever lives longer."], acts: [62, 67, 70].filter((a) => a !== num(p.ssClaimAge)).map((a) => [`Try ${a}`, { stage: { "profile.ssClaimAge": a } }]), face: "numbers" };
});
topic("debtinvest", /\b(401k|ira|save|saving|savings|retirement)\b.{0,20}\b(or|vs\.?|versus|before)\b.{0,20}\b(debt|loan|mortgage|card)s?\b|\b(debt|loan|mortgage|card)s?\b.{0,20}\b(or|vs\.?|versus|before)\b.{0,20}\b(401k|ira|save|saving|savings|retirement)\b|(pay|debt|loan|card|mortgage).{0,30}\b(or|vs\.?|versus|instead of|before)\b.{0,16}invest|invest.{0,20}\b(or|vs\.?|versus|instead of|before)\b.{0,24}(pay|debt|loan|mortgage|card)/, "Pay off debt or invest?", (c) => {
  const debts = c.s.debts.filter((d) => num(d.balance) > 0), hi = debts.filter((d) => num(d.apr) > 7), grow = within(c.s, () => C.netReturn(c.m.p)) * 100 + (C.INFLATION_PCT || 2);
  if (!debts.length) return { say: "You have no debts listed, so invest. If you do owe something, add it and I'll compare.", acts: [["Add a debt", { go: ["setup:debts"] }]] };
  return { say: hi.length ? `Take the full match first, then pay off ${list(hi.map((d) => `${d.name.toLowerCase()} at ${pct(d.apr, 1)}`))}. No investment reliably beats that. After it, invest.` : `Your highest rate is ${pct(Math.max(...debts.map((d) => num(d.apr))), 1)}. Your plan assumes about ${pct(grow, 1)} growth before inflation, so paying the minimum and investing usually wins, though paying off debt is certain and growth isn't.`, rows: debts.map((d) => row(`${d.name}, ${pct(d.apr, 1)}`, num(d.apr) > 7 ? "Pay off first" : num(d.apr) >= 5 ? "Either is fine" : "Minimum, then invest")), chips: ["When will I be debt-free?", "I got a bonus of $5,000"], face: "numbers" };
});
topic("strategy", /avalanche|snowball/, "Avalanche or snowball?", (c) => {
  const d = c.m.debt; if (!c.s.debts.length) return { say: "Avalanche pays the highest rate first and costs the least. Snowball pays the smallest balance first for quick wins." };
  return { say: d.interestSaved > 1 ? `Avalanche saves you ${money(d.interestSaved)} in interest. Snowball clears a small one sooner, which helps some people stick with it.` : "They come out the same for you, so pick either.", rows: [row("Highest rate first", `${months(d.avalanche.months)}, ${money(d.avalanche.totalInterest)} interest`), row("Smallest first", `${months(d.snowball.months)}, ${money(d.snowball.totalInterest)} interest`)], more: d.avalanche.order.length ? [`Order: ${list(d.avalanche.order)}.`] : [] };
});
topic("mortgage", /mortgage|refinanc|home loan/, "Should I pay down my mortgage?", (c) => {
  const g = c.m.mortgage; if (!g) return { say: "There's no mortgage in your numbers. Tell me about it, like \"mortgage of 320k at 6.1%, payment 1,940\".", acts: [["Add the loan", { go: ["setup:debts"] }]] };
  const refi = /refinanc/.test(c.t);
  return { say: refi ? `Refinancing helps when the new rate is low enough to earn back closing costs before you move. You're at ${pct(g.apr, 2)} on ${money(g.balance)}. Each point lower saves about ${money(g.balance * 0.01)} in the first year.` : g.extra > 0 && g.ok ? `Your extra ${money(g.extra)} a month clears it ${g.monthsSooner < 1 ? "a little" : months(g.monthsSooner)} sooner and saves ${money(g.interestSaved)}.` : !g.ok ? `You owe ${money(g.balance)} at ${pct(g.apr, 2)}, and the payment entered doesn't cover the interest. Check the rate and the payment under Goals and debts.` : `You owe ${money(g.balance)} at ${pct(g.apr, 2)}, with ${months(g.base.months)} left. ${g.apr < g.investPct ? "Investing extra money is likely to do better on average, but paying it down is certain." : "At that rate, paying extra is a good certain return."}`, acts: [["Try $200 a month extra", { stage: { "profile.mortgageExtraMonthly": num(c.m.p.mortgageExtraMonthly) + 200 } }]], chips: ["Pay off debt or invest?"] };
});
topic("debt", /\bdebts?\b|\bloans?\b|credit card|\bowe\b|debt.?free|\binterest\b/, "When will I be debt-free?", (c) => {
  const x = c.m.debt.avalanche, debts = c.s.debts; if (!debts.length || !c.m.totals.totalDebt) return { say: "You have no debts listed. To add one, tell me something like \"car loan of 12k at 6%, payment 280\".", chips: ["What should I do next?"] };
  const by = c.t.match(/in (\d+) (month|year)/) || c.t.match(/by (?:\w+ )?(20\d\d)/), now = new Date();
  if (by) { const want = by[2] ? num(by[1]) * (by[2] === "year" ? 12 : 1) : Math.max(1, (num(by[1]) - now.getFullYear()) * 12 + 11 - now.getMonth()), v = solveDebtBy(c.s, want);
    return v == null ? { say: `Not in ${months(want)} with any payment I'd suggest.`, chips: ["When will I be debt-free?"] } : v <= num(c.m.p.debtExtraMonthly) ? { say: `Yes. You're on pace to finish in ${months(x.months)}.`, face: "happy" } : { say: `Send ${money(v)} a month on top of the minimums and you'll be debt-free in ${months(want)}. You send ${money(c.m.p.debtExtraMonthly)} now.`, acts: [[`Try ${money(v)}`, { stage: { "profile.debtExtraMonthly": v } }]], levers: ["debtExtraMonthly"], face: "numbers" }; }
  return { say: x.months >= 600 ? "At today's payments, the interest outruns you. Even a small extra payment changes that." : `In ${months(x.months)}, paying ${num(c.m.p.debtExtraMonthly) > 0 ? `${money(num(c.m.p.debtExtraMonthly))} extra a month, with the highest rate first` : "what you pay now"}. It'll cost ${money(x.totalInterest)} in interest.`, rows: debts.map((d) => row(`${d.name}, ${pct(d.apr, 1)}`, money(d.balance))), levers: ["debtExtraMonthly"], chips: ["Can I be debt-free in 1 year?", "Avalanche or snowball?", "Pay off debt or invest?"], face: "watch" };
});
topic("cash", /emergency|cushion|rainy|laid off|lose my job|job loss|lost my job|unemploy|runway|how long (would|could|can|will) (my )?(cash|savings|money|i)|high.?yield|savings account|too much cash|idle/, "How long would my cash last?", (c) => {
  const wait = need(c, "cash", "cash"); if (wait) return wait;
  const l = c.m.liq, now = /(got|was|been|were) (laid off|let go|fired)|lost my job/.test(c.t); return { say: `${now ? "I'm sorry, that's hard. " : ""}Your cash covers ${covers(l.runwayMonths)} of essentials at ${money(l.essUsed)} a month. ${l.cashGap > 0 ? `The goal is ${l.targetMonths} months, so ${money(l.cashGap)} to go.` : `That meets your goal of ${l.targetMonths} months.`}`, rows: [row("Cash", money(c.m.totals.cash)), l.forGoals >= 1 && row("Set aside for goals", money(l.forGoals)), row("Goal", money(l.targetCash))].filter(Boolean), more: [/lay|laid|lose|lost|unemploy/.test(c.t) ? "Unemployment benefits would stretch it. If it happens: pause extra investing, keep the health cover question first, and leave retirement accounts alone." : l.idleCash > 1000 ? `About ${money(l.idleCash)} is more than you need in checking. A high-yield account could pay about ${money(l.extraTbillYield)} a year more.` : "Keep it somewhere easy to reach that pays interest."], chips: ["How can I save more each month?", "What should I do next?"], face: l.cashGap > 0 ? "watch" : "happy" };
});
topic("offer", /\b(job|work) offer|\boffer(ed)? (letter|me (a job|\$?\d)|from)|\b(i|we) (was|were|got) offered (a job|\$?\d)|\b(new|another|different|other) job\b|switch(ing)? (jobs|employers)|change jobs|counter ?offer|compare .{0,20}(jobs?|offers?)\b/, "I got a job offer", (c) => {
  const open = ["Open the comparison", { go: ["plan", "offer"] }];
  if (!offerReady(c.s.offer) || offerNeeds(c.s).length) return { say: "I can put it next to your job now: take-home pay, tax, employer money, health premiums and your odds, plus the salary where the two are even.", acts: [["Compare an offer", open[1]]], face: "numbers" };
  const r = compareOffer(c.s);
  return { say: `${c.s.offer.employer ? whose(c.s.offer.employer) + " offer" : "The offer"} is worth ${money(Math.abs(r.by))} a year ${r.by >= 0 ? "more" : "less"} than your job now, after tax.${r.even ? ` They're even at a salary of ${money(r.even)}.` : ""}`, rows: [row("Take-home pay a month", `${money(r.now.home / 12)} to ${money(r.offer.home / 12)}`), row("Money from the employer", `${money(r.now.employer)} to ${money(r.offer.employer)}`), ...(r.odds ? [row("Odds your money lasts", `${oddsPct(r.odds[0])} to ${oddsPct(r.odds[1])}`)] : [])], acts: [open], more: ["It doesn't count time off, hours, job security or how much you'd like it."], face: "numbers" };
});
topic("windfall", /\b(smartest|best|right) (thing|way|move|use)\b.{0,20}\b(with|for|of) \$?\d|bonus|windfall|\bleft me\b|inherit(ed|ance|ing)?\b(?! plan)|\brefund|came into|lump sum|extra cash|what (should|do|can|could) i do with (a |an |my |the |this )?(\$|\d)|(where|how) (should|do|can|could) i (put|use|split|invest) (a |an |my )?\$?\d[\d.]*k?(?!\S*%)(?!.*\b(month|year)\b)|\b(got|have|received) (an? )?(extra )?\$?\d[\d.]*k? (to invest|extra|to spare|lying)/, "What should I do with a $5,000 bonus?", (c) => {
  const wait = need(c, "cash", "windfall"); if (wait) return wait;
  const n = c.a.find((x) => !x.pct), v = n ? n.v : 5000, rows = splitWindfall(c.s, v);
  return { say: `${/died|passed away|\bdeath\b|funeral|left me/.test(c.t) ? "I'm sorry for your loss. There's no rush on any of this. " : n ? "" : "Say it's $5,000. "}I'd put ${money(v)} in this order: ${list(rows.slice(0, 3).map((r) => `${money(r.amount)} to ${lower(r.label)}`))}${rows.length > 3 ? ", then the rest below" : ""}.`, rows: rows.map((r) => ({ label: r.label, sub: r.sub, value: money(r.amount) })), acts: [["Split another amount on Plan", { go: ["plan"] }]], more: ["Bonuses are usually withheld at 22% for federal tax, which may not be what you owe."], face: "coin" };
});
topic("crash", /crash|recession|bear market|market (drop|fall|tank|goes down)|2008|2022|downturn|stocks (fall|drop|crash|do (badly|poorly|terribly))|(bad|terrible) (market|year for stocks)|lose (it all|everything)/, "What if the market crashes?", (c) => {
  if (!(c.m.totals.totalInvestments > 0)) return { say: "You don't have investments entered yet, so there's nothing to test.", acts: [["Add accounts", { go: ["setup:have"] }]] };
  const a = badYear(c.m), b = badYear(c.m, "y2022"), ready = !missing(c.s, "retirement").length;
  const o = ready && a ? oddsAfter(c.s, a.dollars) : null;
  const rose = a.dollars >= 0;   // bonds and cash gained that year, and lost to prices in 2022
  return { say: `${rose ? `Bonds and cash gained a little in 2008, so a repeat would lift your mix about ${pct(a.pct)}, or ${money(a.dollars)}.${b && b.dollars < 0 ? ` A year like 2022, when bonds fell too, would take about ${money(-b.dollars)}.` : ""}` : `A repeat of 2008 would take your investments down about ${pct(-a.pct)}, or ${money(-a.dollars)}.`}${o != null ? ` ${rose ? "After a repeat of 2008, your plan would" : "Your plan would still"} last in ${oddsPct(o)} of simulated markets${Math.abs(o - c.m.mc.successRatePct) >= 1 ? `, against ${oddsPct(c.m.mc.successRatePct)} today` : ""}.` : ""}${!rose && o != null && o >= 80 ? " You could ride it out." : ""}`, rows: [row("2008 crash", money(a.dollars), rose ? "" : "bad"), b && row("2022 drop", money(b.dollars), b.dollars < 0 ? "bad" : "")].filter(Boolean), more: ["The worst thing to do in a crash is stop: money you add then buys in at lower prices."], chips: ["Is my mix right?", "Should I sell when markets drop?"], face: "kind" };
});
topic("mix", /\bmix\b|allocat|rebalanc|diversif|too (much|many) (stock|risk|bond)|\bstocks?\b|\bbonds?\b|\brisk(y)?\b|invested in|portfolio/, "Is my mix right?", (c) => {
  const x = c.m.port; if (!(x.investedTotal > 0)) return { say: "Add an investment account first and I'll compare its mix with your risk level.", acts: [["Add accounts", { go: ["setup:have"] }]] };
  const f = fitOf(c.s), bonds = x.cashPct >= 0.5 ? "bonds and cash" : "bonds", name = { us: "US stocks", intl: "international stocks", crypto: "crypto" }, moves = trades(x).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return { say: `${f.known && f.side === "close" ? "Yes. " : ""}${together(f)}`, rows: f.known ? moves.map(([k, v]) => row(v > 0 ? `Add to ${name[k] || "bonds"}` : `Trim ${name[k] || bonds}`, money(Math.abs(v)))) : [], more: [x.concentrated.length ? "You have a lot in one company, which is the bigger risk." : "", f.move].filter(Boolean), acts: [f.known ? ["See it on Investing", { go: ["investing"] }] : ["Say what they hold", { go: ["investing", f.unsaid] }]], chips: ["Is one of my accounts too risky?", "What if I go conservative?"], face: "numbers" };
});
topic("fees", /\bfees?\b|expense ratio|\bcosts? me\b(?!.*\bfor (?!fees|funds))/, "What are fees costing me?", (c) => {
  const f = c.m.fee, inv = c.m.totals.totalInvestments, y = Math.max(1, num(c.m.p.retireAge) - num(c.m.p.age)); if (!(inv > 0) || (c.s.answered && !c.s.answered["profile.feePct"] && !f.fromFundsShare)) return { say: "Tell me what you pay and I'll show what it costs over time. Your plan's website lists each fund's expense ratio.", fields: ["feePct"], again: c.raw };
  const d = within(c.s, () => C.computeFeeDrag(inv, f.pct, 0.05, y, C.planReturn(c.m.p) * 100));
  return { say: `At ${pct(f.pct, 2)}, you pay about ${money(inv * f.pct / 100)} this year. ${f.pct > 0.1 ? `Against 0.05% index funds, that's ${money(d.lifetimeCost)} less ${byThen(c.m)}.` : "That's already low, so there's little to gain."}`, acts: f.pct > 0.1 ? [["Try 0.05%", { stage: { "profile.feePct": 0.05 } }]] : [], levers: ["feePct"], more: ["To cut fees: look for the index funds on your plan's menu first. If there aren't any, a brokerage window can reach them."], chips: ["Should I open a brokerage window?", "What is an expense ratio?"], face: "numbers" };
});
topic("saving", /sav(e|ing|ings) (rate|enough|more)|left ?over|surplus|budget|cash ?flow|afford to save|how much (do i|am i|should i) (save|sav|invest)|\b(cut|lower|reduce|trim|shrink)( back| down)?( on)?( my| our)? (spending|expenses|costs|bills|budget)|cut back|spend less\b(?!.*\d)/, "How can I save more each month?", (c) => {
  const wait = need(c, "cash", "saving"); if (wait) return wait;
  const { totals: t, tax, liq, p } = c.m, extra = rest(c);
  const trim = /\b(cut|lower|reduce|trim|shrink|spend less)\b/.test(c.t) && extra > 0;
  if (retired(c.s)) return { say: `You spend ${money(p.totalMonthly)} a month.${extra > 0 ? ` Start with the ${money(extra)} that isn't essential, because a tenth off that frees ${money(extra * 0.1)}.` : " All of it is essentials, so look at the biggest bills first."}`, rows: [row("Essentials", money(liq.essUsed)), row("Everything else", money(extra))], chips: ["How much can I spend?", "What should I do next?"], face: "numbers" };
  return { say: t.monthlySurplus < 0 ? `You're spending ${money(-t.monthlySurplus)} a month more than you take home.${extra > 0 ? ` Start with the ${money(extra)} that isn't essential.` : ""}` : trim ? `Start with the ${money(extra)} a month that isn't essential. A tenth off that frees ${money(extra * 0.1)} a month. Then get new quotes for car insurance, phone and internet, since those bills repeat every month.` : `You save ${pct(t.savingsRatePct)} of your pay, counting employer money, and have ${money(t.monthlySurplus)} left over each month.`, rows: [row("Take-home", money(tax.estTakeHomeMonthly)), row("Essentials", money(liq.essUsed)), row("Everything else", money(extra)), row("Left over", money(t.monthlySurplus), t.monthlySurplus < 0 ? "bad" : "good")], more: [`${extra > 0 ? `Cutting the non-essential part by a tenth frees ${money(extra * 0.1)} a month. ` : ""}Setting transfers for the day after payday makes it stick.`], acts: [["Try 10% less", { stage: { "profile.totalMonthly": Math.round(num(p.totalMonthly) - extra * 0.1) } }]], chips: ["What should I do next?", "What are my taxes?"], face: "watch" };
});
topic("worth", /net worth|\bworth\b|how much (do i have|money)|what do i (own|have)|\bassets\b|\bbalances\b/, "What's my net worth?", (c) => {
  const t = c.m.totals; return { say: `${money(t.netWorth)}: ${money(t.grossAssets)} you own${t.totalDebt ? `, minus ${money(t.totalDebt)} you owe` : " and no debt"}.`, rows: [["Workplace plans", t.k401], ["IRAs", t.ira], ["HSA", t.hsa], ["Brokerage", t.brokerageVal], ["Cash", t.cash], ["Home", t.homeValue], ["Vehicles", t.vehicleValue], ["College savings", t.college529]].filter(([, v]) => v > 0).map(([k, v]) => row(k, money(v))), acts: [["Edit accounts", { go: ["setup:have"] }]], chips: ["How am I doing?", "Is my mix right?"] };
});
topic("college", /\b529\b|college|tuition/, "How do I save for college?", (c) => { const k = c.m.goals.college; return k.monthlyTotal > 0 ? { say: `About ${money(k.monthlyTotal)} a month would cover what you've set.`, acts: [["Open Goals", { go: ["goals"] }]] } : { say: "A 529 is the usual account: growth is tax-free for education, and some states give a deduction. Fund your own retirement first, since students can borrow and retirees can't.", acts: [["Open Goals", { go: ["goals"] }]] }; });
topic("goals", /\bgoals?\b|down payment|save (up )?for|vacation|\btrip\b|wedding/, "How are my goals going?", (c) => {
  const g = c.m.goals.list.filter((x) => x.remaining > 0); if (!g.length) return { say: "No goals yet. Tell me one, like \"save 20k for a car by June 2029\".", acts: [["Open Goals", { go: ["goals"] }]] };
  const all = c.m.goals.goalsMonthly, left = c.m.totals.monthlySurplus; return { say: `Your goals need ${money(all)} a month${missing(c.s, "cash").length ? "" : left < 0 ? `, and your month is already ${money(-left)} short. Close that gap first` : all > left ? `, and you have ${money(left)} left over. Move a date or trim an amount` : `, and you have ${money(left)} left over, so they fit`}.`, rows: g.map((x) => ({ label: x.label, sub: x.months > 0 ? `${months(x.months)} to go` : "No date yet", value: x.monthly > 0 ? money(x.monthly) + " a month" : money(x.remaining) })), acts: [["Open Goals", { go: ["goals"] }]] };
});
topic("house", /\b(afford|buy|buying)\b.{0,18}\b(house|home|condo|place)\b|how much house/, "How much house can I afford?", (c) => {
  const wait = need(c, "taxes", "house"); if (wait) return wait;
  const rate = (c.a.find((x) => x.pct && x.v < 15) || { v: 6.5 }).v, typed = c.a.some((x) => x.pct && x.v < 15), price = (c.a.find((x) => !x.pct && x.v >= 40000) || {}).v, gross = c.m.tax.householdGross / 12, debt = c.m.totals.monthlyMinDebt;
  const cap = Math.max(0, Math.min(gross * 0.28, gross * 0.36 - debt)), i = rate / 1200, per = i / (1 - Math.pow(1 + i, -360)), extra = 0.015 / 12, down = 0.2, most = cap / ((1 - down) * per + extra), pay = (v) => v * ((1 - down) * per + extra);
  const v = price || most; return { say: price ? `${pay(price) <= cap ? "It fits the usual lending guideline" : "It's more than the usual guideline"}: about ${money(pay(price))} a month against ${money(cap)}.` : `Up to about ${short(most)}, by the usual lending guideline of 28% of pay for housing and 36% with other debts. What's comfortable is often less.`, rows: [row("Price", money(v)), row("20% down", money(v * down)), row(`Payment at ${pct(rate, 2)}, with tax and insurance`, money(pay(v))), row("Left over each month now", missing(c.s, "cash").length ? "–" : money(c.m.totals.monthlySurplus))], more: [`I used ${typed ? "your" : "a"} ${pct(rate, 2)} rate${typed ? "" : " as a placeholder, so tell me the one you're quoted"}, 30 years, and 1.5% of the price a year for tax and insurance.`], chips: typed ? [] : ["How much house at 6%?"], face: "numbers" };
});
topic("estate", /\b(a|my|write a) will\b(?! (last|be|run|go|grow|need))|paperwork|estate|beneficiar|guardian|power of attorney|directive/, "What paperwork do I need?", (c) => {
  const e = c.m.estate; return { say: e.open.length ? `${plural(e.open.length, "thing")} left: ${list(e.open.map((x) => lower(x.title)))}. Start with beneficiaries, because those forms beat your will.` : "Your paperwork is done. Check beneficiaries again after any big life change.", acts: [["See it on Plan", { go: ["plan"] }]] };
});
topic("rmd", /\brmds?\b|required (minimum|withdraw)/, "When do required withdrawals start?", (c) => { const r = c.m.rmd.schedule[0]; return !r || !(r.balance > 0) ? { say: `They start at ${c.m.rmd.rmdStartAge}, and only on pre-tax money. You don't have any entered.`, chips: ["Should I convert to Roth?"] } : r ? { say: `At ${c.m.rmd.rmdStartAge}, with about ${money(r.rmd)} the first year from ${short(r.balance)} of pre-tax money. Roth money has none.`, chips: ["Should I convert to Roth?"] } : { say: "You wouldn't have any, since you have no pre-tax balance by then." }; });
/* What the marketplace takes off health cover in the first year without a paycheck, or what keeps it from doing so. */
const marketHelp = (m) => { const x = (m.goal.taxInRetirement || {}).market; return !x ? "" : x.full - x.paid >= 1 ? ` Marketplace help takes about ${money(x.full - x.paid)} off the first year.` : x.income > x.limit && x.full - x.atLimit >= 100 ? ` There's no marketplace help the first year, because about ${money(x.income)} of income is over the ${money(x.limit)} limit. Just under it, cover would cost about ${money(x.atLimit)}.` : ""; };
topic("health", /medicare|health (cost|insurance|cover)|before 65|\baca\b|cobra|obamacare|marketplace|premium tax credit|health subsid\w*/, "What about health cover before 65?", (c) => ({ say: begun(c.m) && num(c.m.p.age) >= 65 ? "You're old enough for Medicare. I count the standard Part B premium." : num(c.m.p.retireAge) < 65 ? `${begun(c.m) ? `You'd cover yourself for ${plural(65 - num(c.m.p.age), "year")}` : `Retiring at ${c.m.p.retireAge}, you'd cover yourself for ${plural(65 - num(c.m.p.retireAge), "year")}`} until Medicare. ${num(c.m.p.preMedicareYearly) > 0 ? `I count ${money(c.m.p.preMedicareYearly)} a year${c.m.tax.status === "mfj" ? " each" : ""} at full price, and you can change it` : "Your plan doesn't count a cost for it yet. You can add one"} on Retirement.${marketHelp(c.m)}` : "You'd go straight onto Medicare. I count the standard Part B premium.", more: begun(c.m) && num(c.m.p.age) >= 65 ? [] : ["Marketplace help goes by the year's income and stops at four times the poverty line. Money from a Roth doesn't count.", "COBRA extends your work plan for up to 18 months."], acts: [["Open Retirement", { go: ["retirement"] }]] }));
topic("insurance", /(?<!health )insurance|disab|\bprotect|if i die|life cover/, "Do I need life insurance?", (c) => {
  const x = c.m.protect, wait = need(c, "taxes", "insurance"); if (wait) return wait;
  return { say: `${x.relies ? (x.lifeGap > 0 ? `You could use about ${short(x.lifeGap)} more life insurance. Term cover for ${plural(x.years, "year")} is the cheap way.` : "Your life insurance covers what your household would need.") : "Nobody seems to rely on your pay, so you probably don't need life insurance."} ${retired(c.s) ? "" : x.disGap > 50 ? `Disability cover matters more: if you couldn't work, you'd be about ${money(x.disGap)} a month short.` : "Your disability cover looks enough."}`.trim(), acts: [["See the numbers", { go: ["goals"] }]], more: retired(c.s) ? [] : ["Losing your pay to illness or injury is more common than dying while you work."], ...(/disab/.test(c.t) && !retired(c.s) ? { about: "disability" } : {}), face: "watch" };
});
topic("employer", /\b(my )?(employer|company|401k plan|plan)\b.{0,20}\b(offer|have|details|info)|find my (plan|employer|401k)|look ?up/, "Look up an employer's 401(k)", () => ({ say: "Tell me the company, like \"what does Boeing match?\", or open the finder to browse them. I know the plans that file with the Labor Department, about 55,000 of them. If yours isn't there, paste the match line from HR and I'll read it.", acts: [["Open the 401(k) finder", { go: ["finder"] }], ["Add my plan by hand", { go: ["finder", "add-plan"] }]], chips: ["50% of the first 6% of pay"] }));
topic("how", /how (do|did|does|is|are) (you|cairn|this|that|these|it|(the|my) (odds|numbers|math|chances)).{0,20}(work|calculat|know|get|figure)|where (do|did) (you|these|this|the).{0,20}(come|get)|source|accurate|trust (you|this)|assumption/, "How is this worked out?", (c) => ({ say: `Taxes use the ${c.m.tax.year} federal and state rules. Growth is ${pct(c.m.goal.realReturnPct, 1)} a year after inflation${feesIn(c.m).cost ? " and fund fees" : ""}, and your odds come from 600 simulated markets. I read those results; I don't make up numbers.`, acts: [["Sources and limits", { modal: "sources" }], ["Check my numbers", { modal: "audit" }]], more: ["Everything is in today's dollars unless it says otherwise."] }));
topic("privacy", /privat|privacy|secure|\bsafe\b.{0,12}(data|info|number)|who (can )?see|upload|my data|internet|offline|track me/, "Is my data private?", (c) => ({ say: `${/\b(is|are|stay|keep)\b.{0,24}\b(private|safe|secure)\b/.test(c.t) ? "Yes. " : ""}${/internet|offline/.test(c.t) ? "I work without the internet, and everything stays" : "Everything stays"} ${place()}. ${pricesOn(c.s) ? "The one thing that goes out is the ticker symbols you hold, to look up prices. You can turn that off." : "Nothing is sent anywhere."} You can also lock it with a password. Save a backup now and then in case this computer is lost.`, acts: [["Set a password", { modal: "lock" }], ["Save a backup", { modal: "backup" }]] }));
topic("prices", /\b(live|stock|share|current|latest|today'?s|update|refresh|fetch|look up|check)\b.{0,14}\b(prices?|quotes?)\b|price feed/, "Can you update my prices?", (c) => ({ say: !isDesktop() ? "Not here. A web page on its own can't ask the price sites, so you type prices on Accounts. Cairn for Windows can fill them in." : !pricesOn(c.s) ? "Yes, once you turn on live prices. I then ask Yahoo Finance for the tickers you hold, and send nothing else." : wanted(c.s).length ? `Live prices are on for ${list(wanted(c.s))}. They update when you open Cairn and every 15 minutes.` : "Live prices are on, but you have no holdings added by ticker.", acts: [["Open Accounts", { go: ["accounts", "brokerage"] }], ["Live prices", { modal: "prices" }]] }));
topic("who", /are you (an? )?(ai|bot|robot|chatgpt|gpt|claude|gemini|real|human|person)|who (are|made) you|what are you|your name/, "What are you?", () => ({ say: "I'm Pebble. I'm not an AI model: I match what you type to the calculations in this page. That keeps your numbers private, and it means I'll sometimes miss what you mean.", chips: ["What can you do?"] }));
topic("help", /^help\b|\bi need (some )?help[ .!]*$|\b(can|could|will|who can) (you )?help( me)?( out)?[ ?.!]*$|what (does|do) (pebble|you) know[ ?.!]*$|what (can|do) (you|i) (do|ask|say)|how (do|can) i use|commands|examples/, "What can you do?", (c) => ({ say: "Ask about your money, try a change, or tell me what's new. A few things that work:", chips: ["What should I do next?", "Can I retire at 58?", "What if I put 10% in my 401(k) and move to Texas?", "How do I get to 90% odds?", "Compare retiring at 60 and 65", "I got a bonus of $8,000", "What does Boeing match?", "Save $20,000 for a car by June 2029", "My salary is $95,000", "Remind me to call HR"], more: ["\"What if\" tries a change without saving it. \"My salary is\" or \"set\" saves it, and you can always undo."] }));

export const TOPIC = T;
export const TOPICS = Object.values(T);

/* ---------- Employers ---------- */
const FILLER = /\b(what'?s?|does|do|did|is|are|the|a|an|at|for|of|in|me|my|have|has|had|offer|offers|match(?:es|ing)?|matched|401k|403b|plan|plans|retirement|employer|company|contribution|contributions|brokerage|window|pcra|how|much|good|tell|about|show|look|lookup|up|find|search|compare|and|vs|versus|or|with|their|would|get|if|i|worked|work|working|benefits?|policy|vest(?:ing)?|against|which|better|between)\b(?!&)/g;   // but not the "at" in AT&T
export function employerIn(text, s) {
  const left = text.replace(/'s\b|[?.,!]/g, " ").replace(FILLER, " ").trim(), rest = left && bare(left);
  if (rest.length < 2) return null;
  const hit = findPlan(rest, s.plans || []), first = rest.split(" ")[0];
  if (!hit || hit.source === "dol") return hit;
  return hit.key.startsWith(rest) || hit.words.includes(rest) || hit.words.includes(first) || (first.length > 3 && hit.key.startsWith(first)) ? hit : null;
}
const filedMoney = (h) => (h.filed && h.filed.each ? ` In ${h.filed.year} it put in about ${money(h.filed.each)} a person${h.filed.cents ? `, or ${h.filed.cents < 100 ? h.filed.cents + " cents" : "$" + (h.filed.cents / 100).toFixed(2)} for each dollar employees did` : ""}.` : "");
export function aboutEmployer(c, h) {
  const open = ["Open it in the finder", { go: ["finder"], find: h.name }], use = ["Use this plan", { apply: planPatch(h, c.live), label: "Use " + h.name }];
  if (/window|pcra|brokerage ?link|self.?directed/.test(c.t)) return { say: { yes: `Yes. ${whose(h.name)} plan has one${h.windowProvider ? ": " + h.windowProvider : ""}. That's from its ${h.checked || `${h.filed ? h.filed.year : "latest"} filing`}.`, no: `No, ${whose(h.name)} plan doesn't have one.` }[h.window] || `${whose(h.name)} filing doesn't show one, but some plans leave it off the form. Ask HR about a "self-directed brokerage account".`, acts: [open], chips: ["Should I open a brokerage window?", "How do I open a brokerage window?"] };
  if (!hasFormula(h)) return { say: `${whose(h.name)} public filing doesn't say how the match works.${filedMoney(h)} Your plan summary has the formula. Pick the plan, then tell me, like "50% of the first 6%".`, more: [h.notes, h.window === "yes" ? "It offers a brokerage window." : ""].filter(Boolean), acts: [use, open], chips: ["50% of the first 6% of pay"], face: "numbers" };
  const own = { ...c.m.p, ...tierFields(h), planType: h.type || "401k", k401MatchCatchUp: h.catchUp || "unknown" }, v = planValue(h, c.m.p, num(c.m.p.k401DeferralPct)), paid = !missing(c.s, "taxes").length, none = !h.tiers.length;
  return { say: `${h.name} ${none ? (num(h.auto) ? `adds ${matchLabel(h)}` : "doesn't match what you put in") : `matches ${matchLabel(h)}`}.${paid && v.full > 0 ? ` At your pay that's up to ${money(v.full)} a year if you put in ${pct(v.fullPct, 1)}.` : ""}${none && h.notes ? " " + h.notes : ""}`, more: [none ? "" : h.notes, paid && v.full > 0 ? limitText(own, C.computeTaxProfile(own), "The plan") : "", h.vesting ? `Vesting: ${h.vesting}.` : "", h.window === "yes" ? `It has a brokerage window${h.windowProvider ? ": " + h.windowProvider : ""}.` : "", h.checked ? `That's from the ${h.checked}. Rules can still differ by role or hire date.` : ""].filter(Boolean), acts: [use, ["Open the finder", open[1]]], chips: ["Compare Google and Microsoft", "Am I getting my full match?"], topic: h.name === c.s.planName ? "match" : "employer", face: "numbers" };
}
export function compareEmployers(c, hits) {
  const vs = hits.map((h) => planValue(h, c.m.p, num(c.m.p.k401DeferralPct))), known = hits.every(hasFormula), paid = known && !missing(c.s, "taxes").length, top = vs.map((v) => v.full + v.auto), i = top[0] >= top[1] ? 0 : 1, each = hits.map((h) => (h.filed && h.filed.each ? "About " + money(h.filed.each) : "Not listed"));
  return { say: paid ? (Math.abs(top[0] - top[1]) < 1 ? `They come out the same at your salary: up to ${money(top[0])} a year.` : `${hits[i].name} pays more at your salary: up to ${money(top[i])} a year against ${money(top[1 - i])}.`) : known ? "Here's how each one works. Add your pay to see dollars." : `I can't compare them at your pay, because ${hits.filter((h) => !hasFormula(h)).map((h) => h.name).join(" and ")} didn't put the match formula in the filing. Here's what the filings show.`,
    table: { head: hits.map((h) => h.name), rows: [["Match", ...hits.map(matchLabel)], ...(paid ? [["Most a year", ...top.map(money)], ["You'd put in", ...vs.map((v) => pct(v.fullPct, 1))]] : []), ...(hits.some((h) => h.filed) ? [["Put in per person", ...each]] : []), ["Vesting", ...hits.map((h) => h.vesting || "Not listed")]] }, more: ["Pay, benefits and vesting matter as much as the match. Check both with HR."], face: "numbers" };
}

/* Questions worth asking from the page you're on. */
export function suggest(s, tab) {
  const m = model(s), ready = !missing(s, "retirement").length, odds = ready ? m.mc.successRatePct : 0, p = m.p;
  const by = {
    overview: ["How am I doing?", "What should I do next?"], plan: ["Why that order?", "I got a bonus of $5,000"], accounts: ["Am I getting my full match?", "What's my net worth?"],
    finder: ["What does Boeing match?", "Compare Google and Microsoft"], taxes: ["How do I pay less tax?", "Roth or pre-tax?"], investing: ["Should I open a brokerage window?", "Is my mix right?"],
    retirement: [odds >= 80 ? "When could I retire?" : "How do I get to 80%?", "How much can I spend?"], goals: [s.debts.length ? "When will I be debt-free?" : "How long would my cash last?", "How can I save more each month?"],
  }[tab] || [];
  const extra = [spareMoney(s) && "What should I do with my spare money?", m.tax.matchGap > 1 && "Am I getting my full match?", ready && num(p.retireAge) > num(p.age) + 6 && `Can I retire at ${num(p.retireAge) - 4}?`, "What if the market crashes?", "What can you do?"].filter(Boolean);
  return fitting(m, { chips: [...new Set([...by, ...extra])] }).chips.slice(0, 4);
}
