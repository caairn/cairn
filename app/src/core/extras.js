/* Smaller calculations the pages and Pebble share, on top of the engine. */
import { C, model, within, patched, num, money } from "./engine.js";
import { goesIn, iraWay, iraWorth, planMost, taxedWhy } from "./room.js";

/* Everything taken for tax in a year. Some states add their own payroll tax, such as California's SDI. */
export const taxBill = (t) => t.totalIncomeTax + t.estFica + t.seTax + t.statePayroll;

/* What a year's tax is measured against: pay, and any income from investments taxed this year. */
export const taxedOn = (t) => { const extra = Math.max(0, t.invest.total); return { amount: t.householdIncome + extra, word: extra >= 1 ? "income" : "pay" }; };
/* What selling at a gain costs in income tax, held a year or less against longer: on all the growth in the brokerage account when what
   was paid is known, else on $10,000. room: how much more in long-term gains would add nothing to federal tax. */
export function saleTax(m, amount) {
  const gain = m.totals.brokerageGain, known = gain != null, on = amount || (known && gain >= 500 ? Math.round(gain) : 10000);
  return { ...within(m.state, () => C.gainsCost(m.p, on)), known, gain, whole: !amount && known && gain >= 500, room: within(m.state, () => C.gainsRoom(m.p)) };
}

/* Where each paycheck dollar goes, monthly. "free" is what no spending, saving or debt payment has claimed.
   A deductible IRA already comes off take-home pay in the engine, so only the rest of an IRA comes out after it. */
export function cashFlow(m) {
  const { tax: t, p } = m, ira = t.iraDeduction + t.partnerIraDeduction, pre = t.k401EmployeeAnnual + t.k457Annual + t.partnerK401Employee + t.hsaIn + t.partnerHsaIn + t.seRetireDed + ira;
  const taxes = taxBill(t), health = t.healthPremium, gross = t.householdGross + t.pensionNowAnnual + t.taxFreeAnnual, home = t.estTakeHomeAnnual, spend = num(p.totalMonthly);
  const after = [["IRA", (Math.max(0, num(p.iraAnnualContrib) - t.iraDeduction) + t.partnerIraContrib - t.partnerIraDeduction) / 12], ["Extra investing", num(p.planMonthlyContrib)], ["Extra toward debt", num(p.debtExtraMonthly) * (m.state.debts.length ? 1 : 0)]].filter(([, v]) => v > 0);
  const left = home / 12 - spend;
  return { gross: gross / 12, taxes: taxes / 12, pre: pre / 12, health: health / 12, ira: ira / 12, home: home / 12, spend, left, after, free: left - after.reduce((s, [, v]) => s + v, 0) };
}

/* What a pension that doesn't rise with prices comes to, or nothing when there's no pension or it does rise. */
export function flatPension(m) {
  const g = m.goal, v = num(m.p.pensionMonthly); if (!g.pensionFlat) return "";
  const end = m.mc.endAge, then = v * Math.pow(1 + C.INFLATION_PCT / 100, -Math.max(0, end - g.age));
  return `Cairn counts your pension as the same ${money(v)} a month every year while prices rise ${C.INFLATION_PCT}% a year. At ${end} it would buy what ${money(then)} buys today.`;
}
/* Why a raise that's typed in isn't counted yet, or nothing when it is. */
export function raiseOut(m) {
  const pay = num(m.p.raisePay), year = num(m.p.raiseYear); if (!(pay > 0) || m.goal.raise || pay === num(m.p.income)) return "";
  if (!year) return "Add the year your raise starts and Cairn will count it.";
  if (year < new Date().getFullYear()) return `Your raise isn't counted, because ${year} has passed. If you got it, change your salary to ${money(pay)}.`;
  return "Your raise isn't counted, because it starts after you retire.";
}

/* You've stopped, so the plan is already paying out and there's no date left to work toward. */
export const begun = (m) => !m.goal.years;
/* When something that adds up until you retire is counted to. Once you've stopped, that's a year. */
export const byThen = (m) => (begun(m) ? "within a year" : `by ${num(m.p.retireAge)}`);
/* The first age savings reach a sum: on the average path while you're working, and in the middle result once you're living on them. */
export const reaches = (m, sum) => { const i = begun(m) ? m.mc.p50.findIndex((v) => v >= sum) : m.goal.trajectory.findIndex((x) => x.invested >= sum); return i < 0 ? 0 : begun(m) ? m.mc.ages[i] : m.goal.trajectory[i].age; };
/* The age the market results are read at: when you retire, or ten years on once you have. */
export const markAge = (m) => (begun(m) ? Math.min(num(m.p.age) + 10, m.mc.endAge) : m.goal.retireAge);

/* A bonus or refund, split down the usual order. */
export function splitWindfall(state, amount) {
  const { p, totals: t, tax, liq, goals } = model(state), rows = [];
  let left = Math.max(0, num(amount));
  const take = (label, sub, room) => { const a = Math.min(left, Math.max(0, room)); if (a > 0.5) { rows.push({ label, sub, amount: a }); left -= a; } };
  const plan = C.planName(p), forMatch = Math.min(Math.max(0, tax.k401Limit - tax.k401EmployeeAnnual), tax.yourIncome * tax.k401NeedMoreDeferralPct / 100);
  if (tax.matchGap > 0) take(plan + ", up to the full match", "Raise your contribution at work, and your employer adds " + money(tax.matchGap) + " a year", forMatch);
  if (tax.partnerMatchGap > 0) take("Partner's " + tax.partnerPlanName + ", up to the full match", "Their employer adds " + money(tax.partnerMatchGap) + " a year", tax.partnerIncome * tax.partnerNeedMoreDeferralPct / 100);
  const starter = Math.max(0, liq.essUsed - liq.cash);
  take("Cash, first month of essentials", "A buffer before anything else", starter);
  take("Debt above 7% APR", "Highest rate first", t.highAprDebt);
  take("Emergency fund", "Up to " + liq.targetMonths + " months of essentials", liq.cashGap - starter);
  take("Goals in the next 5 years", "What's still needed, kept in cash or bonds", goals.nearRemaining);
  if (tax.hsaEligible) take("HSA", "Room left this year", tax.hsaGap);
  const way = iraWay(tax, state), has = num(p.iraAnnualContrib), all = iraWorth(way, has + Math.min(left, way.to - has)), label = goesIn(way, all), taxed = /Backdoor/.test(label) && taxedWhy(way, false, all);
  take(label, taxed ? `It would be ${taxed}` : way.pre && all <= way.direct ? "What your income allows this year" : "Room left this year", all - has);
  if (tax.k401Limit > 0) { const most = planMost(state); take("Rest of your " + plan, most.why === "employer" ? "As much as leaves room for your employer's money" : "Up to the " + money(tax.k401Limit) + " limit", (most.why ? Math.min(tax.k401Limit, tax.yourIncome * most.to / 100) : tax.k401Limit) - tax.k401EmployeeAnnual - (tax.matchGap > 0 ? forMatch : 0)); }
  if (left > 0.5) rows.push({ label: "Taxable brokerage", sub: "After the tax-advantaged room is used", amount: left });
  return rows;
}

/* Is a dollar better saved pre-tax or Roth: the rate you'd skip now against the rate you'd pay later. */
export function rothOrPreTax(state) {
  const { tax, goal } = model(state), r = goal.taxInRetirement;
  if (!goal.retireTaxesOn || !r || !r.fedDetail) return null;
  const late = goal.lateDetail && goal.lateDetail.fedDetail ? goal.lateDetail : r;
  const later = (late.fedDetail.marginal + (late.stateDetail ? late.stateDetail.marginal : 0)) * 100, now = tax.preTaxSavePct;
  const years = Math.max(1, goal.years), grow = Math.pow(1 + goal.realReturnPct / 100, years), pre = 1000 * grow * (1 - later / 100), roth = 1000 * (1 - now / 100) * grow;
  const pick = now > later + 2 ? "pre-tax" : later > now + 2 ? "Roth" : "even";
  return { now, later, pre, roth, pick, gap: Math.abs(pre - roth), years, place: goal.retireStateName || "your state", more: late.fedDetail.marginal - late.fedDetail.bracket > 0.1 };   // more: a dollar out also gets Social Security or gains taxed
}

/* Pre-tax IRA money that would fit in each bracket this year if converted to Roth, and the tax on it. */
export function rothRoom(state) {
  return within(state, () => {
    const p = state.profile, tax = model(state).tax, rows = [], convertible = C.tradIraHousehold(p);
    const taxable = (amt) => C.computeTaxProfile(p, { other: amt }).taxableIncome;
    let prev = 0;
    for (const [cap, rate] of tax.brackets) {
      if (cap <= tax.taxableIncome) continue;
      if (rate > 0.24 || !Number.isFinite(cap)) break;
      let lo = prev, hi = prev + (cap - tax.taxableIncome) * 1.3 + 1000;
      for (let i = 0; i < 6 && taxable(hi) <= cap; i++) hi *= 2;
      while (hi - lo > 0.5) { const mid = (lo + hi) / 2; if (taxable(mid) <= cap) lo = mid; else hi = mid; }
      const amount = Math.round(lo);
      if (amount > prev) rows.push({ rate: rate * 100, amount, cost: Math.max(0, C.computeTaxProfile(p, { other: amount }).incomeTax - tax.totalIncomeTax) });
      prev = Math.max(prev, amount);
    }
    return { convertible, rows, tax };
  });
}

/* The odds after a change, on the same simulation the pages show. "extra" is after-tax money invested in a brokerage account today. */
export const oddsWith = (state, patch, extra = 0) => { const next = patched(state, patch), m = model(next), t = m.totals; return within(next, () => C.computeMonteCarlo(m.p, { ...t, totalInvestments: t.totalInvestments + extra, brokerageVal: t.brokerageVal + extra, brokeragePaid: t.brokeragePaid && t.brokeragePaid + extra }, 600, { quiet: true }).successRatePct); };
/* Searches on that simulation. Each returns null when there's no answer in range. */
function smallest(lo, hi, step, ok) {
  if (!ok(hi)) return null;
  if (ok(lo)) return lo;
  while (hi - lo > step) { const mid = Math.round((lo + hi) / 2 / step) * step; if (mid <= lo || mid >= hi) break; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}
export const solveSaving = (state, want) => { const now = num(state.profile.planMonthlyContrib); return smallest(now, now + 20000, 25, (v) => oddsWith(state, { "profile.planMonthlyContrib": v }) >= want); };
export function solveRetireAge(state, want) {
  for (let age = Math.max(num(state.profile.age) + 1, 40); age <= 75; age++) if (oddsWith(state, { "profile.retireAge": age }) >= want) return age;
  return null;
}
export const solveSpend = (state, want) => within(state, () => C.computeSafeSpend(state.profile, model(state).totals, want));
export function solveDebtBy(state, monthsWanted) {
  const debts = within(state, () => C.payoffDebts());
  return smallest(0, 50000, 5, (v) => { const r = within(state, () => C.computeDebtPayoff(debts, v)).avalanche; return r.months > 0 && r.months <= monthsWanted; });
}

export const QUIZ = [
  ["react", "If your investments fell 30% in a few months, what would you most likely do?", ["Sell everything", "Sell some to limit the loss", "Wait it out", "Invest more"]],
  ["goal", "Which describes you best?", ["Avoiding losses matters most", "Mostly steady, some growth", "Growth over short-term swings", "As much growth as possible"]],
  ["experience", "How much have you invested before?", ["Never", "A little, mostly a 401(k)", "Several years, through a drop", "Many years, on my own"]],
  ["income", "How steady is your income?", ["Uncertain", "Varies month to month", "Steady", "Very secure"]],
];

/* What fund fees take from the plan's growth: how much a year, and whether any are left out because nobody has said. */
export function feesIn(m) {
  const gross = within(m.state, () => C.planReturn(m.p)) * 100, net = m.goal.realReturnPct, cost = (1 - (1 + net / 100) / (1 + gross / 100)) * 100, a = m.state.answered;
  return { gross, net, cost: cost < 0.005 ? 0 : cost, unsaid: m.totals.totalInvestments > 0 && !!a && !a["profile.feePct"] && m.fee.fromFundsShare < 0.95 };
}
