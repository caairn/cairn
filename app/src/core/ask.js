/* What's still blank, and what filling it in would change. unfinished() is for the pages, which all point to the one form in
   views/Setup.jsx. nextAsk() is Pebble's: each question has a few plausible answers, they're tried on a copy of the numbers, and
   what moves becomes the reason given. When nothing moves, it isn't asked. */
import { C, model, num, money, oddsPct, patched } from "./engine.js";
import { localGuess, missing, noPay, partnerOut, planUnsaid, stopped } from "./fields.js";
import { checklist } from "./plan.js";
import { taxBill } from "./extras.js";
import { matchDoubt, matchUnknown } from "../plans/directory.js";

const of = (keys, values) => Object.fromEntries(keys.map((k, i) => ["profile." + k, values[i]]));
const home = (m) => (num(m.p.income) > 0 ? m.tax.estTakeHomeMonthly : 5000), cents = (v) => Math.round(v / 50) * 50;

const together = (s) => (missing(s, "retirement").length > 1 ? "Your odds need it." : ""), theirAge = (s) => { const p = s.profile; return num(p.retireAge) + (num(p.partnerAge) || num(p.age)) - num(p.age); };

/* what: how a page names it, where the form in views/Setup.jsx asks for it. core: the four figures on Overview, or the first step,
   can't do without it. fields: what's asked, given the answers so far. */
const ASKS = [
  { id: "pay", what: "what you earn and where you live", core: true, title: "What do you earn, and where do you live?", fields: () => ["income", "stateCode", "filingStatus"], when: (s) => missing(s, "taxes").length > 0,
    tries: () => [of(["income", "stateCode"], [70000, "VA"])] },
  { id: "theirpay", what: "what your partner earns", core: true, title: "What does your partner earn?", fields: (s) => ["partnerIncome", ...(s.answered["profile.partnerAge"] ? [] : ["partnerAge"])], when: partnerOut, tries: () => [of(["partnerIncome"], [60000])] },
  { id: "plan", what: "your plan at work", core: true, title: "Do you have a retirement plan at work?", fields: (s, d) => ["planType", ...(d.planType && !["none", "sep"].includes(d.planType) ? ["k401Balance", "k401DeferralPct", "k401MatchRatePct", "k401MatchCapPct"] : [])], when: planUnsaid,
    tries: () => [of(["planType", "k401Balance", "k401DeferralPct", "k401MatchRatePct", "k401MatchCapPct"], ["401k", 20000, 3, 50, 6])] },
  { id: "saving", what: "what's in your plan at work and what you put in", core: true, title: "How much is in your plan at work?", fields: () => ["k401Balance", "k401DeferralPct"], when: (s) => !["none", "sep"].includes(s.profile.planType) && missing(s, "retirement").some((k) => /^k401/.test(k)),
    tries: () => [of(["k401Balance", "k401DeferralPct"], [20000, 3])] },
  { id: "match", what: "your employer's match", core: true, title: "Does your employer match what you put in?", fields: () => ["k401MatchRatePct", "k401MatchCapPct"], when: (s) => matchUnknown(s) && !matchDoubt(s),   // an employer whose filing leaves it out has its own step
    tries: () => [of(["k401MatchRatePct", "k401MatchCapPct"], [50, 6])] },
  { id: "spend", what: (s) => (["essentialMonthly", "totalMonthly"].some((k) => !s.answered["profile." + k]) ? "what you spend" : "how much cash you have"), core: true, title: "What do you spend in a month?", fields: (s) => ["essentialMonthly", "totalMonthly", ...(missing(s, "networth").length ? ["cash"] : [])], when: (s) => missing(s, "cash").some((k) => k !== "income"),
    tries: (m) => [[0.65, 0.95], [0.3, 0.55]].map(([a, b]) => of(["essentialMonthly", "totalMonthly", ...(m.state.answered["profile.cash"] ? [] : ["cash"])], [cents(home(m) * a), cents(home(m) * b), 1000])) },
  { id: "retire", what: (s) => (!s.answered["profile.retireAge"] ? "when you'd like to retire" : !s.answered["profile.goalAnnualSpend"] ? "what you'd spend in retirement" : "your age"), core: true, title: (s) => (noPay(s) ? "When did you retire, or when will you, and on how much?" : "When would you like to retire, and on how much?"), why: (s) => (missing(s, "retirement").includes("ssBenefitAt67") ? "Fills in your odds, together with your Social Security." : ""), fields: (s) => ["age", "retireAge", "goalAnnualSpend"].filter((k) => !s.answered["profile." + k]), when: (s) => missing(s, "retirement").some((k) => ["age", "retireAge", "goalAnnualSpend"].includes(k)),
    tries: (m) => [[60, 1], [67, 0.9]].map(([age, k]) => of(["age", "retireAge", "goalAnnualSpend"], [m.state.answered["profile.age"] ? num(m.p.age) : 35, Math.max(age, num(m.p.age) + 5), Math.round((num(m.p.totalMonthly) || 4000) * 12 * k)])) },
  { id: "ss", what: "your Social Security", core: true, title: "What do you get from Social Security?", why: together, fields: (s) => ["ssBenefitAt67", ...(num(s.profile.age) < 67 ? ["ssClaimAge"] : [])], when: (s) => missing(s, "retirement").includes("ssBenefitAt67"), tries: () => [of(["ssBenefitAt67"], [2000])] },
  { id: "theirstop", what: "when your partner would stop", title: "When will your partner stop working?", why: together, fields: () => ["partnerRetireAge"], when: (s) => s.profile.filingStatus === "mfj" && num(s.profile.partnerIncome) > 0 && !s.answered["profile.partnerRetireAge"] && !!s.answered["profile.retireAge"],
    tries: (m) => [of(["partnerRetireAge"], [Math.max(theirAge(m.state), num(m.p.partnerAge) || num(m.p.age)) + 3])] },
  { id: "mortgagelater", what: "whether your retirement spending includes the mortgage", core: true, title: "Does your retirement spending include your mortgage?", fields: () => ["spendHasMortgage"], when: (s) => { const p = s.profile; if (missing(s, "retirement").length || !p.mortgageDebtId || s.answered["profile.spendHasMortgage"]) return false; return !!model(s).goal.mortgage; },
    tries: () => ["yes", "no"].map((v) => of(["spendHasMortgage"], [v])) },
  { id: "local", what: "local income tax", title: "Does your city or county tax your pay?", fields: () => ["localTaxPct"], when: (s) => localGuess(s) > 0 && num(s.profile.income) > 0, tries: (m) => [of(["localTaxPct"], [localGuess(m.state)])] },
  { id: "hsa", what: "an HSA", title: "Does your health plan come with an HSA?", fields: (s, d) => ["hsaType", ...(d.hsaType && d.hsaType !== "none" ? ["hsaBalance", "hsaAnnualContrib"] : [])], when: (s) => !s.answered["profile.hsaType"] && num(s.profile.age) < 65, tries: () => [of(["hsaType"], ["individual"])] },
  { id: "health", what: "health insurance from your pay", title: "What comes out of your pay for health insurance?", fields: () => ["healthPremiumMonthly"], when: (s) => num(s.profile.income) + num(s.profile.partnerIncome) > 0 && !s.answered["profile.healthPremiumMonthly"] && !missing(s, "taxes").length,
    tries: (m) => [of(["healthPremiumMonthly"], [m.p.filingStatus === "mfj" || num(m.p.kids) > 0 ? 620 : 120])] },   // about what workers pay for family and single cover (KFF, 2026)
  { id: "ira", what: "IRAs", title: "Do you have an IRA?", fields: () => ["iraRothBalance", "iraBalance", "iraAnnualContrib"], when: (s) => !["iraRothBalance", "iraBalance", "iraAnnualContrib"].some((k) => s.answered["profile." + k]),
    tries: (m) => [of(["iraRothBalance", "iraAnnualContrib"], [20000, Math.round(m.tax.iraLimit)])] },
  { id: "partner", what: "your partner's plan at work", title: "What does your partner have at work?", fields: () => ["partnerPlanType", "partnerK401Balance", "partnerDeferralPct", "partnerMatchRatePct", "partnerMatchCapPct"], when: (s) => s.profile.filingStatus === "mfj" && num(s.profile.partnerIncome) > 0 && !(s.answered["profile.partnerPlanType"] && s.profile.partnerPlanType === "none") && !["partnerDeferralPct", "partnerProfitSharingPct"].some((k) => s.answered["profile." + k]),
    tries: () => [of(["partnerK401Balance", "partnerDeferralPct", "partnerMatchRatePct", "partnerMatchCapPct"], [30000, 3, 50, 6])] },
  { id: "kids", what: "children", title: "Any children under 17?", fields: () => ["kids"], when: (s) => !s.answered["profile.kids"] && num(s.profile.age) < 60, tries: () => [of(["kids"], [1])] },
  { id: "deductions", what: "property tax", title: "Do you pay property tax or give to charity?", fields: () => ["propertyTax", "charityYearly"], when: (s) => !s.answered["profile.propertyTax"] && !s.answered["profile.charityYearly"] && !missing(s, "taxes").length && (num(s.profile.homeValue) > 0 || !!model(s).mortgage),
    tries: (m) => [of(["propertyTax"], [Math.max(num(m.p.homeValue), m.mortgage ? num(m.mortgage.balance) * 1.25 : 0) * 0.01])] },   // about what the average owner pays, 0.9% of the home's value
  { id: "fees", title: "What do your funds cost?", fields: () => ["feePct"], when: (s) => !s.answered["profile.feePct"] && model(s).totals.totalInvestments > 0, tries: () => [of(["feePct"], [0.6])] },
  { id: "risk", what: "your risk level", title: "How much risk fits you?", fields: () => ["risk"], when: (s) => !s.answered["profile.risk"], tries: () => [of(["risk"], ["growth"]), of(["risk"], ["conservative"])] },
  { id: "pension", what: "a pension", title: "Will you get a pension?", fields: (s, d) => ["pensionMonthly", "pensionAge", ...(num(d.pensionMonthly) > 0 ? ["pensionRises"] : [])], when: (s) => (["403b", "457b", "tsp"].includes(s.profile.planType) || (noPay(s) && num(s.profile.age) >= 50)) && !s.answered["profile.pensionMonthly"], tries: () => [of(["pensionMonthly", "pensionAge"], [1500, 65])] },
  { id: "pensionrise", what: "whether your pension rises with prices", title: "Does your pension rise with prices?", fields: () => ["pensionRises"], when: (s) => num(s.profile.pensionMonthly) > 0 && !["yes", "no"].includes(s.profile.pensionRises) && !s.answered["profile.pensionRises"], tries: () => [of(["pensionRises"], ["yes"])] },
  { id: "earned", title: "Do you earn interest or dividends?", fields: (s, d) => ["interestIncome", "dividendIncome", ...(num(d.dividendIncome) > 0 ? ["qualifiedDividends"] : [])], when: (s) => !missing(s, "taxes").length && !noPay(s) && !["interestIncome", "dividendIncome"].some((k) => s.answered["profile." + k]),
    tries: (m) => [of(["interestIncome", "dividendIncome", "qualifiedDividends"], [m.totals.cash * m.liq.tbillPct / 100, m.totals.brokerageVal * 0.013, m.totals.brokerageVal * 0.012])] },   // cash at a T-bill's rate, and a stock index fund's usual dividends
  { id: "basis", what: "what you paid for your investments", title: "What did you pay for your brokerage investments?", fields: () => ["brokeragePaid"], when: (s) => !s.answered["profile.brokeragePaid"] && model(s).totals.brokerageVal > 0, tries: (m) => [of(["brokeragePaid"], [m.totals.brokerageVal / 2])] },
  { id: "home", what: "a home or car", title: "Do you own a home or a car?", fields: () => ["homeValue", "vehicleValue"], when: (s) => !s.answered["profile.homeValue"] && !s.answered["profile.vehicleValue"], tries: () => [of(["homeValue"], [300000])] },
];

const quote = (item) => `“${item.title}”`, moves = (list) => list.open.filter((i) => i.kind !== "info" && i.kind !== "mine");
const RESULTS = [["retirement", "your odds"], ["taxes", "your taxes and take-home pay"], ["cash", "what's left each month"]];
/* What's different between two sets of numbers: the first step, steps that come or go, results filled in or moved. */
export function shift(before, after) {
  const a = moves(checklist(before)), b = moves(checklist(after)), ids = (list) => list.map((i) => i.id), x = model(before), y = model(after);
  const ready = (s, page) => !missing(s, page).length, both = (page) => ready(before, page) && ready(after, page);
  const top = checklist(after).first, was = checklist(before).first;   // the same first step Overview and Plan show
  return {
    first: top && (!was || was.id !== top.id) ? top : null,
    added: b.filter((i) => !ids(a).includes(i.id)), gone: a.filter((i) => !ids(b).includes(i.id)), order: ids(a).join() !== ids(b).join(),
    fills: RESULTS.filter(([page]) => !ready(before, page) && ready(after, page)).map(([, name]) => name),
    odds: both("retirement") ? y.mc.successRatePct - x.mc.successRatePct : 0, tax: both("taxes") ? taxBill(y.tax) - taxBill(x.tax) : 0, worth: y.totals.netWorth - x.totals.netWorth, now: y,
  };
}
export const join = (list) => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* The reason for a question, from what its plausible answers moved. Empty when none of them moved anything. */
function reason(state, ask) {
  const seen = ask.tries(model(state)).map((patch) => shift(state, patched(state, patch))), out = [], fills = seen[0].fills, first = seen.find((x) => x.first), added = seen.find((x) => x.added.length), gone = seen.find((x) => x.gone.length), most = (k) => Math.max(...seen.map((x) => Math.abs(x[k])));
  if (fills.length) out.push("fills in " + join(fills));
  if (first) out.push(`could put ${quote(first.first)} first`);
  else if (added) out.push(`could add ${quote(added.added[0])} to your plan`);
  else if (gone) out.push(`could take ${quote(gone.gone[0])} off your plan`);
  else if (!fills.length) {
    if (most("odds") >= 0.5) out.push("could move your odds");
    if (most("tax") >= 50) out.push(`could change your tax by about ${money(most("tax"))} a year`);
    if (!out.length && most("worth") >= 1) out.push("counts toward your net worth");
    if (!out.length && seen.some((x) => x.order)) out.push("could change the order of your steps");
  }
  return out.length ? cap(join(out)) + "." : "";
}

/* What the form asks for that nobody has filled in: core holds results back, rest only sharpens them. at: the field to open the form at.
   A save from before v19 counts every number as entered. */
export function unfinished(state) {
  const out = { core: [], rest: [], waits: [] };
  if (!state.answered) return out;
  const must = (a) => a.core || (a.id === "theirstop" && missing(state, "retirement").includes("partnerRetireAge"));
  for (const a of ASKS) if (a.what && a.when(state)) out[must(a) ? "core" : "rest"].push({ id: a.id, what: typeof a.what === "function" ? a.what(state) : a.what, at: a.fields(state, {}).find((k) => !state.answered["profile." + k]) || a.fields(state, {})[0] });
  out.waits = RESULTS.filter(([page]) => missing(state, page).length).map(([, name]) => name);
  return out;
}

const cache = new WeakMap();
/* The next question worth asking, with its reason, or null. A reason is what its answers moved, unless the question gives its own. */
export function nextAsk(state) {
  if (!state.answered) return null;
  if (!cache.has(state)) {
    let hit = null;
    for (const ask of ASKS) { if ((state.asked || {})[ask.id] || !ask.when(state)) continue; const why = (ask.why && ask.why(state)) || reason(state, ask); if (why) { hit = { ...ask, title: typeof ask.title === "function" ? ask.title(state) : ask.title, why }; break; } }
    cache.set(state, hit);
  }
  return cache.get(state);
}
/* What new answers did, in a sentence. */
export function said(before, after) {
  const x = shift(before, after), out = [];
  if (x.first) out.push(`Your next move is now ${quote(x.first)}`);
  else if (x.added.length) out.push(`Added ${quote(x.added[0])} to your plan`);
  else if (x.gone.length) out.push(`Took ${quote(x.gone[0])} off your plan`);
  if (x.fills.includes("your odds")) out.push(`your money lasts in ${oddsPct(x.now.mc.successRatePct)} of simulated markets`);
  else if (Math.abs(x.odds) >= 0.5) out.push(`your odds are now ${oddsPct(x.now.mc.successRatePct)}`);
  if (!out.length && x.fills.includes("what's left each month")) out.push(`you have about ${money(x.now.totals.monthlySurplus)} left over each month`);
  if (!out.length && Math.abs(x.tax) >= 1) out.push(`your tax is now about ${money(taxBill(x.now.tax))} a year`);
  return out.length ? cap(join(out)) + "." : "Saved.";
}

