/* Check my numbers: two lists. First, arithmetic that has to agree however it's worked out.
   Second, entries that look like a slip, each with the page to fix it on. */
import { C, model, within, num, money, pct } from "./engine.js";
import { missing, owedUnknown, rateUnknown } from "./fields.js";
import { cashFlow, taxBill } from "./extras.js";

const near = (a, b, by = 1) => Math.abs(a - b) <= by;

export function sums(state) {
  const m = model(state), { p, tax: t, totals: x, mc, goal: g } = m, out = [], add = (title, detail, ok) => out.push({ title, detail, ok });
  const owned = x.cash + x.k401 + x.ira + x.hsa + x.brokerageVal + x.homeValue + x.vehicleValue + x.college529;
  add("Net worth", `${money(owned)} owned minus ${money(x.totalDebt)} owed is ${money(x.netWorth)}`, near(owned - x.totalDebt, x.netWorth));
  if (!missing(state, "taxes").length) {
    let left = t.taxableIncome, from = 0, fed = 0;
    for (const [cap, rate] of t.brackets) { const slice = Math.max(0, Math.min(left, cap - from)); fed += slice * rate; left -= slice; from = cap; }
    const gains = Math.round(t.gainsTaxed) > 0 ? `, and ${money(t.gainsTaxed)} of long-term gains and qualified dividends at their own rates adds ${money(t.gainsTax)}` : "";
    add("Federal tax, added up bracket by bracket", `${money(t.taxableIncome)} of taxable income comes to ${money(fed)} before credits${gains}`, near(fed + t.gainsTax, t.fedTaxBeforeCredits, 2));
    const f = cashFlow(m), pays = f.gross * 12, pre = f.pre * 12;
    add("Take-home pay", `Pay of ${money(pays)}, less ${money(taxBill(t))} of tax${f.health > 0 ? `, ${money(f.health * 12)} of health insurance` : ""} and ${money(pre)} of ${f.ira > 0 ? "plan, HSA and IRA" : "plan and HSA"} money, leaves ${money(t.estTakeHomeAnnual)}`, near(pays - taxBill(t) - pre - f.health * 12, t.estTakeHomeAnnual, 2));
    if (t.k401MaxMatch > 0) { const step = (r, u, put, done) => Math.max(0, Math.min(put - done, u)) * r / 100; const tiers = [[num(p.k401MatchRatePct), num(p.k401MatchCapPct)], [num(p.k401Match2RatePct), num(p.k401Match2CapPct)], [num(p.k401Match3RatePct), num(p.k401Match3CapPct)]]; let done = 0, share = 0; const flat = num(p.k401MatchInDollars) > 0, pay = flat ? 100 : Math.min(num(p.income), t.planType === "simple" ? Infinity : t.compLimit), counted = Math.min(t.k401EmployeeAnnual, t.k401MatchedLimit), put = flat ? counted : counted / Math.max(1, pay) * 100; for (const [r, u] of tiers) { share += step(r, u, put, done); done += u; } let due = share / 100 * pay; if (num(p.k401MatchMaxDollars) > 0) due = Math.min(due, num(p.k401MatchMaxDollars)); add("Employer match, step by step", `${C.matchText(p)} on ${flat ? money(put) : pct(put, 1) + " of pay"} is ${money(due)}`, near(due, t.k401EmployerMatch, 2)); }
  }
  if (!missing(state, "retirement").length) {
    add("Odds", `${Math.round(mc.successRatePct / 100 * mc.runs)} of ${mc.runs} simulated markets last to ${mc.endAge}`, mc.successRatePct >= 0 && mc.successRatePct <= 100);
    const grown = g.trajectory.find((r) => r.age === g.retireAge); add("Growth to retirement", `Year by year, the path reaches ${money(grown ? grown.balance : g.projected)} at ${g.retireAge}`, !grown || near(grown.balance, g.projected, Math.max(5, g.projected * 0.005)));
  }
  return out;
}

export function slips(state) {
  const m = model(state), { p, tax: t, totals: x } = m, out = [], flag = (text, tab, card) => out.push({ text, tab, card }), year = t.year;
  const saved = (k) => !state.answered || state.answered["profile." + k];
  if (saved("essentialMonthly") && saved("totalMonthly") && num(p.essentialMonthly) > num(p.totalMonthly)) flag("Your essentials are more than your total spending.", "setup:essentialMonthly");
  if (!missing(state, "cash").length && x.monthlySurplus < 0) flag(`You spend ${money(-x.monthlySurplus)} a month more than you take home. If that isn't right, check your spending and pay.`, "setup:totalMonthly");
  if (num(p.income) > 0 && num(p.income) < 5000) flag(`Your salary is ${money(p.income)} a year. Is that a monthly number?`, "setup:income");
  if (num(p.totalMonthly) > 0 && num(p.income) > 0 && num(p.totalMonthly) > num(p.income) / 3) flag(`Your monthly spending is ${money(p.totalMonthly)}. Is that a yearly number?`, "setup:totalMonthly");
  if (saved("goalAnnualSpend") && num(p.goalAnnualSpend) > 0 && num(p.goalAnnualSpend) < 12000) flag(`Retirement spending is ${money(p.goalAnnualSpend)} a year. Is that a monthly number?`, "setup:goalAnnualSpend");
  if (num(p.iraAnnualContrib) > t.iraLimit + 1) flag(`IRA contributions are over the ${money(t.iraLimit)} limit for ${year}.`, "setup:iraAnnualContrib");
  if (num(p.hsaAnnualContrib) > t.hsaLimit + 1) flag(t.hsaEligible ? `HSA contributions are over the ${money(t.hsaLimit)} limit for ${year}.` : "You have HSA contributions but no HSA coverage picked.", "setup:hsaAnnualContrib");
  if (num(p.income) * num(p.k401DeferralPct) / 100 > t.k401Limit + 1 && t.k401Limit > 0) flag(`${pct(p.k401DeferralPct, 1)} of your pay is over the ${money(t.k401Limit)} plan limit for ${year}, so Cairn stops there.`, "setup:k401DeferralPct");
  if (num(p.feePct) > 2) flag(`An average fund fee of ${pct(p.feePct, 2)} is very high. Most funds charge under 1%.`, "investing", "fees");
  for (const d of state.debts) {
    if (num(d.apr) > 36) flag(`${d.name} at ${pct(d.apr, 1)} is unusually high. Check the rate.`, "setup:debts");
    if (num(d.balance) > 0 && num(d.minPayment) > 0 && num(d.minPayment) <= num(d.balance) * num(d.apr) / 1200) flag(`The payment on ${d.name} doesn't cover its interest, so it never gets paid off.`, "setup:debts");
    if (state.answered && owedUnknown(d)) flag(`${d.name || "A debt"} has no balance, so it isn't counted.`, "setup:debts");
    if (rateUnknown(d)) flag(`${d.name || "A debt"} has no interest rate.`, "setup:debts");
  }
  for (const h of state.holdings || []) if (num(h.shares) > 0 && !num(h.price) && !num(h.avgCost)) flag(`${h.symbol || "A holding"} has no price, so it counts as $0.`, "accounts", "brokerage");
  const mix = within(state, () => m.port.concentrated); if (mix.length) flag("One company is a large share of what you hold.", "investing");
  if (saved("age") && num(p.retireAge) <= num(p.age)) flag("Your retirement age isn't after your age now.", "setup:retireAge");
  return out;
}
