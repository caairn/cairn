/* Every input Cairn has, described once. Pages, the plan checklist and Pebble all draw from this list,
   so a label, its limits and the words that mean it live in one place.
   kind: money | pct | int | text | choice. words: what someone might call it when talking to Pebble.
   short: the name on the box, where the unit beside the number says the rest. unit: what stands at the right of the box.
   usual: a standard assumption the math uses until it is changed, so its box is never shown blank.
   zeroed: a typed 0 is an answer here, so it shows as one. ask: a choice that starts unpicked. */
import { C, num } from "./engine.js";

const YNU = [["unknown", "Not sure"], ["yes", "Yes"], ["no", "No"]];
const TAXES = [["roth", "Roth"], ["traditional", "Traditional"]];
const PAID = [["", "Choose"], ["52", "Every week"], ["26", "Every two weeks"], ["24", "Twice a month"], ["12", "Once a month"]];
export const RISKS = [["conservative", "Conservative"], ["moderate", "Balanced"], ["growth", "Growth"]];
export const HSA = [["none", "None"], ["individual", "Just me"], ["family", "Family"]];

export const FIELDS = {
  name: { label: "First name", kind: "text", words: "my name|name" },
  filingStatus: { label: "Tax filing status", kind: "choice", options: C.FILING_OPTIONS, words: "filing status|filing" },
  stateCode: { label: "State you live in", kind: "choice", options: [["", "Choose a state"], ...C.STATE_OPTIONS], words: "state" },
  localTaxPct: { label: "Local income tax", unit: "of pay", sub: "City or county, if you pay one", zeroed: true, kind: "pct", max: 6, words: "local tax|city tax|county tax" },
  age: { label: "Your age", kind: "int", min: 18, max: 95, words: "my age|age" },
  partnerAge: { label: "Partner's age", kind: "int", min: 18, max: 95, words: "partner's age|spouse's age|wife's age|husband's age|partner age|spouse age" },
  kids: { label: "Children under 17", sub: "For the child tax credit", zeroed: true, kind: "int", max: 12, zero: true, words: "children|kids|dependents" },
  income: { label: "Annual salary", unit: "a year", sub: "Before tax, with any bonus, overtime or stock. No salary? Enter 0", zeroed: true, kind: "money", words: "salary|income|pay|wage|wages|earnings" },
  partnerIncome: { label: "Partner's salary", unit: "a year", sub: "Enter 0 if they don't work for pay", zeroed: true, kind: "money", words: "partner's salary|spouse's salary|partner's income|spouse's income|wife's salary|husband's salary|partner income|spouse income|partner salary|spouse salary" },
  raisePay: { label: "A raise you know about", unit: "a year", sub: "New yearly pay", kind: "money" },
  raiseYear: { label: "Year it starts", kind: "int", min: 0, max: 2060, plain: true },
  taxFreeMonthly: { label: "Tax-free income per month", short: "Tax-free income", unit: "a month", sub: "VA disability compensation, for example", kind: "money", words: "va disability|tax-free income|disability pay" },
  healthPremiumMonthly: { label: "Health insurance from your pay", unit: "a month", sub: "A month. Medical, dental and vision, on your pay stub", zeroed: true, kind: "money", words: "health insurance|health premium|health premiums|insurance premium" },
  propertyTax: { label: "Property tax a year", short: "Property tax", unit: "a year", sub: "On your home, and any other land or house", zeroed: true, kind: "money", words: "property tax|property taxes" },
  charityYearly: { label: "Gifts to charity a year", short: "Gifts to charity", unit: "a year", sub: "Cash, card or check", kind: "money", words: "gifts to charity|charity|donations" },
  survivorAge: { label: "Your age when it happens", usual: true, kind: "int", min: 60, max: 104 },
  survivorSpendPct: { label: "Spending they'd still need", unit: "of today's", sub: "One person needs about 80% of what two do", usual: true, kind: "pct", min: 40, max: 100, step: 5 },
  pensionSurvivorPct: { label: "Pension that keeps going to them", sub: "Your plan calls it a survivor benefit. Often 50%, 75% or 100%", kind: "pct", min: 0, max: 100, step: 5 },
  interestIncome: { label: "Interest", unit: "a year", sub: "Savings, CDs, T-bills and bond funds", kind: "money", words: "interest income" },
  dividendIncome: { label: "Dividends", unit: "a year", sub: "All of them, reinvested ones too", kind: "money", words: "dividend income|dividends" },
  qualifiedDividends: { label: "Of those, qualified", unit: "a year", sub: "Box 1b of your 1099-DIV. Most from stock funds are", kind: "money", words: "qualified dividends" },
  shortGains: { label: "Gains held a year or less", sub: "After losses. Use a minus sign if it's a loss", kind: "money", min: -1e9, words: "short-term gains|short term gains|short-term capital gains" },
  longGains: { label: "Gains held longer than a year", sub: "After losses, with what your funds pay out as capital gains", kind: "money", min: -1e9, words: "long-term gains|long term gains|long-term capital gains|capital gains" },
  brokeragePaid: { label: "What you paid for it all", sub: "Your broker calls it cost basis. Only the growth past it is taxed when you sell", kind: "money", words: "cost basis|basis" },
  seIncome: { label: "Self-employment profit", unit: "a year", sub: "Your own business or side work, after expenses", kind: "money", words: "self-employment income|self employment income|side income|side hustle|1099 income|freelance income|business income" },
  essentialMonthly: { label: "Essential spending per month", short: "Essential spending", unit: "a month", sub: "Rent, food, insurance, minimum payments", kind: "money", words: "essential spending|essentials|essential expenses" },
  totalMonthly: { label: "Total spending per month", short: "Total spending", unit: "a month", sub: "Everything, including essentials", kind: "money", words: "monthly spending|spending|monthly expenses|expenses" },
  cash: { label: "Cash", sub: "Checking, savings and money market", zeroed: true, kind: "money", words: "cash|savings|savings account|checking|emergency fund|emergency savings" },
  planType: { label: "Plan type", ask: true, kind: "choice", options: C.PLAN_OPTIONS },
  k401Balance: { label: "Balance", zeroed: true, kind: "money", words: "401k balance|401k|403b balance|403b|457b balance|tsp balance|tsp|workplace plan|plan balance" },
  k401DeferralPct: { label: "You put in", unit: "of pay", sub: "Percent of pay", zeroed: true, kind: "pct", max: 100, words: "401k contribution|401k contributions|contribution|deferral|contribution rate|401k percent|contributions" },
  payPeriods: { label: "How often you're paid", kind: "choice", options: PAID },
  partnerPayPeriods: { label: "How often they're paid", kind: "choice", options: PAID },
  k401ContribRothPct: { label: "Share of that going in as Roth", kind: "pct", max: 100, words: "roth share|roth 401k share|roth 401k percent" },
  k401RothPct: { label: "Share of the balance that is Roth", kind: "pct", max: 100 },
  k401MatchRatePct: { label: "Employer match", unit: "of what you put in", sub: "Percent of what you put in. 0 if there's none", zeroed: true, kind: "pct", max: 500, words: "match rate" },
  k401MatchCapPct: { label: "Match limit", unit: "of pay", sub: "Up to this percent of pay", kind: "pct", max: 100, step: true, words: "match limit" },
  k401Match2RatePct: { label: "Second step", unit: "of what you put in", kind: "pct", max: 500 },
  k401Match2CapPct: { label: "On the next", unit: "of pay", kind: "pct", max: 100, step: true },
  k401Match3RatePct: { label: "Third step", unit: "of what you put in", kind: "pct", max: 500 },
  k401Match3CapPct: { label: "On the next", unit: "of pay", kind: "pct", max: 100, step: true },   // step: dollars when k401MatchInDollars is on
  k401MatchInDollars: { label: "Match steps are in", kind: "choice", options: [[0, "Percent of pay"], [1, "Dollars you put in"]] },
  k401MatchCatchUp: { label: "Catch-up money is matched", sub: "The extra you can put in from age 50. Your plan summary says", kind: "choice", options: YNU },
  k401MatchMaxDollars: { label: "Most they'll match in a year", sub: "Leave blank if there's no dollar cap", kind: "money", words: "match cap" },
  profitSharingPct: { label: "Automatic employer money", unit: "of pay", sub: "Percent of pay, whether or not you put in", kind: "pct", max: 25, words: "profit sharing|automatic contribution" },
  planWindow: { label: "Brokerage window in your plan", kind: "choice", options: YNU, words: "brokerage window|pcra|brokeragelink" },
  planAfterTax: { label: "After-tax contributions allowed", kind: "choice", options: YNU },
  k457Balance: { label: "457(b) balance", kind: "money" },
  k457DeferralPct: { label: "You put in the 457(b)", unit: "of pay", sub: "Percent of pay, with its own limit", kind: "pct", max: 100 },
  iraBalance: { label: "Traditional IRA", sub: "Pre-tax: traditional, rollover, SEP or SIMPLE", kind: "money", words: "traditional ira|rollover ira|ira balance" },
  iraRothBalance: { label: "Roth IRA", kind: "money", words: "roth ira|roth balance|roth" },
  iraAnnualContrib: { label: "You put in per year", short: "You put in", unit: "a year", kind: "money", words: "ira contribution|ira contributions|roth contribution|roth ira contribution" },
  iraContribType: { label: "New contributions go to", kind: "choice", options: TAXES },
  hsaType: { label: "HSA coverage", sub: "Needs a high-deductible health plan", kind: "choice", options: HSA },
  hsaBalance: { label: "HSA balance", kind: "money", words: "hsa|hsa balance" },
  hsaAnnualContrib: { label: "You put in per year", short: "You put in", unit: "a year", kind: "money", words: "hsa contribution|hsa contributions" },
  planMonthlyContrib: { label: "Extra investing each month", short: "Extra investing", unit: "a month", sub: "On top of your plan at work, IRA and HSA", kind: "money", words: "extra investing|monthly investing|extra saving|extra savings|brokerage contribution|monthly contribution" },
  feePct: { label: "Average fund fee", unit: "a year", sub: "Expense ratio across what you hold", kind: "pct", max: 5, step: 0.01, words: "fund fee|fund fees|expense ratio|fees" },
  risk: { label: "Risk level", ask: true, kind: "choice", options: RISKS, words: "risk|risk level" },
  retireAge: { label: "Retirement age", kind: "int", min: 30, max: 90, words: "retirement age|retire age" },
  goalAnnualSpend: { label: "Yearly spending in retirement", short: "Spending in retirement", unit: "a year", sub: "In today's dollars", kind: "money", words: "retirement spending|spending in retirement|retirement budget" },
  spendHasMortgage: { label: "That spending includes your mortgage", sub: "Principal and interest", kind: "choice", options: YNU },
  ssClaimAge: { label: "Social Security claiming age", usual: true, kind: "int", min: 62, max: 70, words: "social security age|claiming age|claim age" },
  partnerSsClaimAge: { label: "Partner's claiming age", kind: "int", min: 0, max: 70 },
  ssBenefitAt67: { label: "Your Social Security at 67", unit: "a month", sub: "From your statement at ssa.gov. If you're 67 or older and already get it, what you get now", zeroed: true, kind: "money", words: "social security benefit|social security" },
  ssCutPct: { label: "Count on less Social Security", sub: `Taken off from ${C.SS_SHORT.from}, in your odds everywhere`, kind: "pct", max: 100, step: 1, words: "social security cut" },
  partnerSsAt67: { label: "Partner's Social Security at 67", unit: "a month", kind: "money" },
  retireStateCode: { label: "State you'll retire in", kind: "choice", options: [["", "Same as now"], ...C.STATE_OPTIONS], words: "retirement state" },
  pensionMonthly: { label: "Pension per month", short: "Pension", unit: "a month", sub: "Before tax, as your statement gives it", kind: "money", words: "pension" },
  pensionAge: { label: "Pension starts at", kind: "int", max: 90, words: "pension age" },
  pensionRises: { label: "Pension rises with prices", sub: "Most private ones don't. Federal ones and most state ones do, often up to a limit", kind: "choice", options: YNU },
  preMedicareYearly: { label: "Health cost per year before 65", short: "Health cost", unit: "a year before 65", sub: "Per person at full price. Cairn takes off the marketplace help you'd get", kind: "money", words: "health cost|health insurance cost" },
  planReturnPct: { label: "Yearly growth after inflation", unit: "a year", sub: "Before fund fees. Cairn takes yours out", usual: true, kind: "pct", min: 0, max: 9, step: 0.1, words: "return|returns|growth rate|real return" },
  withdrawalRatePct: { label: "Withdrawal rate", unit: "a year", usual: true, kind: "pct", min: 2, max: 7, step: 0.1, words: "withdrawal rate" },
  planToAge: { label: "Plan until age", usual: true, kind: "int", min: 85, max: 105, words: "plan to age|plan until" },
  homeValue: { label: "Home value", kind: "money", words: "home value|house value|value of my home|value of my house|my house|my home" },
  vehicleValue: { label: "Vehicles", kind: "money", words: "car value|vehicle value" },
  debtExtraMonthly: { label: "Extra toward debt each month", short: "Extra toward debt", unit: "a month", sub: "On top of the minimums", kind: "money", words: "extra debt payment|extra payment|extra payments|extra toward debt" },
  mortgageExtraMonthly: { label: "Extra principal each month", short: "Extra principal", unit: "a month", kind: "money", words: "extra mortgage payment|extra principal" },
  partnerPlanType: { label: "Their plan at work", kind: "choice", options: C.PLAN_OPTIONS },
  partnerK401Balance: { label: "Their plan balance", kind: "money", words: "partner's 401k|spouse's 401k" },
  partnerDeferralPct: { label: "They put in", unit: "of their pay", sub: "Percent of their pay", kind: "pct", max: 100, words: "partner's contribution|spouse's contribution" },
  partnerMatchRatePct: { label: "Their employer match", unit: "of what they put in", kind: "pct", max: 500 },
  partnerMatchCapPct: { label: "Their match limit", unit: "of pay", sub: "Up to this percent of pay", kind: "pct", max: 100 },
  partnerProfitSharingPct: { label: "Their employer's automatic money", unit: "of pay", kind: "pct", max: 25 },
  partnerIraBalance: { label: "Their traditional IRA", kind: "money" },
  partnerIraRothBalance: { label: "Their Roth IRA", kind: "money" },
  partnerIraAnnualContrib: { label: "They put in an IRA per year", short: "They put in an IRA", unit: "a year", kind: "money" },
  partnerRetireAge: { label: "Partner retires at", sub: "If it's not the same year as you", kind: "int", max: 90, words: "partner's retirement age|spouse's retirement age" },
  lifeCoverWork: { label: "Life insurance through work", kind: "money" },
  lifeCoverOwn: { label: "Life insurance you own", kind: "money", words: "life insurance" },
  lifeYears: { label: "Years of income to replace", usual: true, kind: "int", max: 40 },
  ltdWorkPct: { label: "Disability cover through work", unit: "of pay", sub: "Percent of pay", kind: "pct", max: 100 },
  ltdOwnMonthly: { label: "Disability policy you own, per month", short: "Disability policy you own", unit: "a month", kind: "money" },
};
for (const [k, f] of Object.entries(FIELDS)) f.key = k;
/* A label that still makes sense away from its page: "Balance" becomes "401(k) balance". */
const FULL = { planType: () => "Your plan at work", k401Balance: (n) => n + " balance", k401DeferralPct: (n) => "Your " + n + " contribution", iraAnnualContrib: () => "IRA contributions a year", hsaAnnualContrib: () => "HSA contributions a year", partnerDeferralPct: () => "Partner's contribution", partnerK401Balance: () => "Partner's plan balance" };
export const fullLabel = (key, p) => (FULL[key] ? FULL[key](p && p.planType !== "none" ? C.planName(p) : "401(k)") : (FIELDS[key] || {}).label || key);
/* The same inside a sentence: "401(k) balance", "your plan at work". */
export const inWords = (key, p) => fullLabel(key, p).replace(/^Your (?!plan)/, "").replace(/^Your/, "your").replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());

/* What each page can't do without. Cairn asks for these instead of guessing. */
export const NEEDS = {
  networth: () => ["cash"],
  cash: () => ["income", "essentialMonthly", "totalMonthly", "cash"],
  taxes: () => ["income", "stateCode"],
  retirement: (p) => ["age", "retireAge", "income", "goalAnnualSpend"].concat(p.planType !== "none" ? ["k401Balance"].concat(p.planType === "sep" ? [] : ["k401DeferralPct"]) : []),
  debts: () => [],
};
const said = (state, k) => !state.answered || !!state.answered["profile." + k];
/* Whether someone has put in anything of their own. The sample never counts. Neither does walking past the first screen of setup,
   which takes the filing status it shows as said. */
export const started = (s) => !s.isDemo && (!s.answered ? s.onboarded : Object.keys(s.answered).some((k) => k !== "profile.filingStatus") || s.profile.filingStatus !== C.defaultState().profile.filingStatus || [s.debts, s.holdings, s.goals, s.extraAccounts].some((list) => list.length > 0));
/* No pay of their own, and that's an answer, not a blank. There's no job to have a plan at, whatever a partner earns. */
export const jobless = (state) => { const p = state.profile; return said(state, "income") && !num(p.income) && !(num(p.seIncome) > 0); };
/* No pay in the household. Social Security can't be estimated then, so it has to be asked for. */
export const noPay = (state) => jobless(state) && !partnerPay(state.profile);
/* Whether there's a plan at work was skipped. The math needs something, so it goes on as if there were none, but that isn't what they said. */
export const planUnsaid = (state) => !said(state, "planType") && state.profile.planType === "none" && !jobless(state);
const partnerPay = (p) => p.filingStatus === "mfj" && num(p.partnerIncome) > 0;
/* You've stopped working. Your partner may not have: then the household isn't retired yet, and when they stop can't be assumed. */
export const stopped = (state) => { const p = state.profile; return jobless(state) && said(state, "age") && said(state, "retireAge") && num(p.age) > 0 && num(p.retireAge) > 0 && num(p.retireAge) <= num(p.age); };
export const retired = (state) => stopped(state) && !partnerPay(state.profile);
export const missing = (state, page) => (state.answered ? [...NEEDS[page](state.profile), ...(page === "retirement" && planUnsaid(state) ? ["planType"] : []), ...(page !== "retirement" ? [] : noPay(state) ? ["ssBenefitAt67"] : stopped(state) ? ["ssBenefitAt67", "partnerRetireAge"] : [])].filter((k) => !said(state, k)) : []);
/* A debt whose rate nobody has given. A typed 0 is marked as interest-free, so it doesn't count. */
export const rateUnknown = (d) => num(d.balance) > 0 && !num(d.apr) && !d.noInterest;
/* A debt someone has started on without saying what's owed. One that's paid off, a typed 0, is marked as that. */
export const owedUnknown = (d) => !num(d.balance) && !d.paid;
/* The average local income tax where many people pay one and nobody has said if they do. */
export const localGuess = (state) => { const rule = C.STATE_TAX[state.profile.stateCode]; return rule && rule.local >= 0.3 && !num(state.profile.localTaxPct) && !(state.answered && state.answered["profile.localTaxPct"]) ? rule.local : 0; };
/* What every tax and pay figure leaves out or takes for granted until someone says: money into a plan at work, a partner's pay on
   a joint return, and an age of 65 or more, which has its own deduction. */
export const planOut = (state) => planUnsaid(state) || missing(state, "retirement").includes("k401DeferralPct");
export const partnerOut = (state) => state.profile.filingStatus === "mfj" && !said(state, "partnerIncome");
export const leftOut = (state) => [planOut(state) && `Nothing is counted going into ${planUnsaid(state) ? "a plan at work, since you haven't said if you have one." : "your plan at work yet, since you haven't said how much you put in."}`, partnerOut(state) && "Nothing is counted for your partner's pay, since it isn't entered.", !said(state, "age") && "It's for someone under 65, since your age isn't entered."].filter(Boolean).join(" ");

/* The same for net worth: a plan at work that's been picked but has no balance yet, or a debt without one. */
export const worthGap = (state) => { const owed = state.answered ? state.debts.filter(owedUnknown) : []; return state.profile.planType !== "none" && !said(state, "k401Balance") ? `Your ${C.planName(state.profile)} balance isn't in it yet.` : owed.length ? `${owed.length > 1 ? "Some of your debts aren't" : `Your ${debtName(owed[0])} isn't`} in it yet.` : ""; };
/* "Credit card" inside a sentence, but a name someone gave it stays as it is. */
export const debtName = (d) => (d.name || "debt").replace(/^(Credit card|Student loan|Car loan|Mortgage|Debt)$/, (x) => x.toLowerCase());
/* The same for the other plain kinds of loan. A bank's name stays as typed. */
export const loan = (d) => debtName(d).replace(/^(Rewards|Auto|Personal|Medical|Home|Store|Business|Private|Federal|Tax|Boat|Parent|Family|Credit|Student|Car)(?= [a-z])/, (x) => x.toLowerCase());

export const optionLabel = (key, value) => { const o = (FIELDS[key].options || []).find(([v]) => v === value); return o ? o[1] : String(value || ""); };
