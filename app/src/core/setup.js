/* The one form for a person's numbers, in five groups: setup the first time, and the place to change them later. Drawn in
   views/Setup.jsx. Another page shows a number with an Edit link, which opens the form there: see editAnswer in core/ui.js.
   It asks for what the headline figures wait on (NEEDS in core/fields.js) and the few other answers that move them. A
   question that matters to few people shows only when it applies, behind a + button, or under More details. */
import { C, num, model } from "./engine.js";
import { jobless, missing, noPay, owedUnknown, stopped } from "./fields.js";
import { lumped, lumpIn, totalSaid } from "./fit.js";

export const STEPS = [["you", "You and your household", "You"], ["work", "Your pay and plan at work", "Work"], ["spend", "What you spend and owe", "Spending and debts"], ["have", "What you already have", "What you have"], ["retire", "Retirement", "Retirement"]];

const said = (s, k) => !s.answered || !!s.answered["profile." + k], joint = (s) => s.profile.filingStatus === "mfj", any = (s, ...keys) => keys.some((k) => num(s.profile[k]) !== 0);

/* What someone may have, each behind a + button until it's added. has: it's already in the numbers. none: its answers when there isn't one.
   What goes into IRAs in a year is one number for both kinds. It's asked under Roth IRA, or under Traditional IRA for someone with only that. */
const zero = (...keys) => Object.fromEntries(keys.map((k) => [k, 0]));
export const KINDS = [
  { id: "roth", name: "Roth IRA", fields: ["iraRothBalance", "iraAnnualContrib"], has: (s) => any(s, "iraRothBalance") || (any(s, "iraAnnualContrib") && s.profile.iraContribType !== "traditional"), none: zero("iraRothBalance", "iraAnnualContrib") },
  { id: "trad", name: "Traditional IRA", fields: ["iraBalance", "iraAnnualContrib"], has: (s) => any(s, "iraBalance") || (any(s, "iraAnnualContrib") && s.profile.iraContribType === "traditional"), none: zero("iraBalance") },
  { id: "extra", name: "Old 401(k)", fields: ["extraAccounts"], has: (s) => s.extraAccounts.length > 0 },
  { id: "hsa", name: "HSA", fields: ["hsaType", "hsaBalance", "hsaAnnualContrib"], has: (s) => (said(s, "hsaType") && s.profile.hsaType !== "none") || any(s, "hsaBalance"), none: { hsaType: "none", hsaBalance: 0 } },
  { id: "brokerage", name: "Brokerage", fields: ["holdings", "brokeragePaid", "planMonthlyContrib"], has: (s) => s.holdings.length > 0 || any(s, "planMonthlyContrib") },
  { id: "home", name: "Home", fields: ["homeValue", "propertyTax"], has: (s) => any(s, "homeValue", "propertyTax") || s.debts.some((d) => d.id === s.profile.mortgageDebtId), none: zero("homeValue") },
  { id: "car", name: "Vehicles", fields: ["vehicleValue"], has: (s) => any(s, "vehicleValue"), none: zero("vehicleValue") },
  { id: "theirs", name: "Partner's plan at work", joint: true, fields: ["partnerPlanType", "partnerK401Balance", "partnerProfitSharingPct", "partnerDeferralPct", "partnerMatchRatePct", "partnerMatchCapPct"], has: (s) => (said(s, "partnerPlanType") && s.profile.partnerPlanType !== "none") || any(s, "partnerK401Balance"), none: { partnerPlanType: "none" } },
  { id: "theirRoth", name: "Partner's Roth IRA", joint: true, fields: ["partnerIraRothBalance", "partnerIraAnnualContrib"], has: (s) => any(s, "partnerIraRothBalance", "partnerIraAnnualContrib"), none: zero("partnerIraRothBalance", "partnerIraAnnualContrib") },
  { id: "theirTrad", name: "Partner's traditional IRA", joint: true, fields: ["partnerIraBalance"], has: (s) => any(s, "partnerIraBalance"), none: zero("partnerIraBalance") },
];
export const kindsFor = (s) => KINDS.filter((k) => !k.joint || joint(s));
/* "None of these", said out loud: the answers for every kind that isn't on the list. An answer already there is never replaced. */
export const nonePatch = (s, listed = []) => { const [on, off] = [true, false].map((x) => kindsFor(s).filter((k) => (k.has(s) || listed.includes(k.id)) === x)), asked = on.flatMap((k) => k.fields); return Object.fromEntries(off.flatMap((k) => Object.entries(k.none || {})).filter(([k]) => !said(s, k) && !asked.includes(k)).map(([k, v]) => ["profile." + k, v])); };
export const noneLeft = (s, listed = []) => !!s.answered && !Object.keys(nonePatch(s, listed)).length;

/* The questions on each screen, given the answers so far. The ones behind a + button are left out until they're answered. */
export function shown(s) {
  const p = s.profile, free = noPay(s), two = joint(s), job = !jobless(s), works = job && p.planType !== "none", place = C.STATE_TAX[p.stateCode], theirPay = two && num(p.partnerIncome) > 0, pension = any(s, "pensionMonthly");
  const list = (...x) => x.filter(Boolean);
  return {
    you: list("age", "filingStatus", two && "partnerAge", "kids", "stateCode", place && (place.local >= 0.3 || any(s, "localTaxPct")) && "localTaxPct"),
    work: list("income", ((said(s, "income") && !num(p.income)) || any(s, "seIncome")) && "seIncome", two && "partnerIncome", any(s, "taxFreeMonthly") && "taxFreeMonthly", job && "planType", (works || any(s, "k401Balance")) && "k401Balance", works && (p.planType === "sep" ? "profitSharingPct" : "k401DeferralPct")),
    spend: list("essentialMonthly", "totalMonthly", !free && "healthPremiumMonthly", "cash", "debts"),
    have: [...new Set(kindsFor(s).filter((k) => k.has(s)).flatMap((k) => k.fields))],
    retire: list("retireAge", theirPay && "partnerRetireAge", "goalAnnualSpend", ...(free || stopped(s) ? ["ssBenefitAt67", two && "partnerSsAt67", num(p.age) < 67 && "ssClaimAge"] : []), pension && "pensionMonthly", pension && "pensionAge", pension && "pensionRises", asksMortgage(s) && "spendHasMortgage", "risk"),
  };
}
/* Only when a mortgage outlasts work, which takes the retirement answers to know. */
function asksMortgage(s) { return !!s.profile.mortgageDebtId && !missing(s, "retirement").length && !!model(s).goal.mortgage; }

/* Under a closed More details: worth having, but nobody needs them to start. */
export const MORE = { you: ["localTaxPct"], work: ["raisePay", "raiseYear", "k401ContribRothPct", "k401RothPct", "planAfterTax", "k457DeferralPct", "k457Balance"], spend: [], have: ["iraContribType"], retire: ["ssBenefitAt67", "ssClaimAge", "partnerSsAt67", "partnerSsClaimAge", "partnerRetireAge", "retireStateCode"] };
/* Every field the form is the home of, by group. The lists of debts, old accounts and holdings go by their name in the save. */
export const HOME = {
  you: ["age", "filingStatus", "partnerAge", "kids", "stateCode", ...MORE.you],
  work: ["income", "partnerIncome", "seIncome", "taxFreeMonthly", "planType", "k401Balance", "k401DeferralPct", "profitSharingPct", "k401MatchRatePct", "k401MatchCapPct", "k401Match2RatePct", "k401Match2CapPct", "k401Match3RatePct", "k401Match3CapPct", "k401MatchInDollars", "k401MatchCatchUp", "k401MatchMaxDollars", ...MORE.work],
  spend: ["essentialMonthly", "totalMonthly", "healthPremiumMonthly", "cash", "debts"],
  have: [...new Set(KINDS.flatMap((k) => k.fields)), ...MORE.have],
  retire: ["retireAge", "goalAnnualSpend", "pensionMonthly", "pensionAge", "pensionRises", "spendHasMortgage", "risk", ...MORE.retire],
};
/* The group a field is in, or "" when its home is a page. */
export const stepFor = (field) => (Object.entries(HOME).find(([, keys]) => keys.includes(field)) || [""])[0];
/* Brokerage money is one balance here until its holdings are listed (core/fit.js). */
export const lumpOnly = (s) => !s.holdings.length || lumped(s);
export function setLump(d, balance) { lumpIn(d).price = balance; totalSaid(d); }

/* Essentials are part of the total, so the total can't be the smaller one. The screen says so before it's changed. */
export const totalLow = (s) => !!s.answered && said(s, "essentialMonthly") && said(s, "totalMonthly") && num(s.profile.totalMonthly) < num(s.profile.essentialMonthly);

/* The kinds of debt there's a button for, and the name each starts with. */
export const DEBTS = [["Credit card", "Credit card"], ["Student loan", "Student loan"], ["Car loan", "Car loan"], ["Mortgage", "Mortgage"], ["Other debt", "Debt"]];
/* The end of setup: rows nobody filled in go, and the accounts in use are marked. A debt with anything typed stays, balance or not. */
export function tidy(d) {
  const q = d.profile, a = q.activeAccounts;
  const begun = (x) => num(x.apr) > 0 || num(x.minPayment) > 0 || x.noInterest || !["", ...DEBTS.map(([, name]) => name)].includes((x.name || "").trim());
  d.debts = d.debts.filter((x) => num(x.balance) > 0 || (owedUnknown(x) && begun(x)));
  d.holdings = d.holdings.filter((h) => !h.cls || num(h.price) > 0 || num(h.avgCost) > 0);
  d.extraAccounts = d.extraAccounts.filter((x) => num(x.balance) > 0 || x.label);
  a.k401 = q.planType !== "none"; a.ira = num(q.iraBalance) + num(q.iraRothBalance) + num(q.iraAnnualContrib) > 0; a.hsa = q.hsaType !== "none";
  a.debts = d.debts.length > 0; a.brokerage = d.holdings.length > 0; a.goals = d.goals.length > 0;
}
