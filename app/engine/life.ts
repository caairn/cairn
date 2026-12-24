/* Cairn: life planning calculations: protection (life and disability
   insurance), estate basics, goals, the home, health coverage before Medicare, college savings and the
   yearly review. Pure calculations; the pages are in views-life.js. Educational estimates, not advice. */
import type { Profile, Review, TaxProfile, Totals, PlanAction, Cairn, PlanContext, EstateItem, Mortgage } from "./types";
(function () {
  "use strict";

  const C = window.Cairn;
  const num = (v: unknown) => Math.max(0, Number(v) || 0);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const M = (v: number) => C.fmtMoney(v);

  /* ---------- Protection: life and disability insurance ----------
     Odds for a worker who is 20 today: 24% chance of becoming disabled and 13% of dying before 67
     (SSA Office of the Chief Actuary, Actuarial Note 2025.6, September 2025).
     Disability benefits from a plan your employer pays for are taxable; from a policy you pay for with
     after-tax money they are not (IRS Publication 525). */
  const ODDS = { disabled: 24, die: 13, source: "SSA Actuarial Note 2025.6 (September 2025)" };

  function computeProtection(p?: Profile, t?: Totals, tax?: TaxProfile) {
    p = p || C.state.profile;
    t = t || C.computeTotals();
    tax = tax || C.computeTaxProfile(p);
    const married = tax.status === "mfj" || tax.status === "mfs";
    const kids = num(p.kids);
    const relies = kids > 0 || married || !!p.othersRely;
    const yourShare = tax.householdIncome > 0 ? (tax.yourIncome + tax.seNet) / tax.householdIncome : 1;

    // Life: income your household would lose, for the years you choose, plus debts and set-asides,
    // less savings outside retirement accounts and the cover you already have.
    const takeHomeYou = tax.estTakeHomeAnnual * yourShare;
    const incomeYearly = num(p.lifeIncomeToReplace) > 0 ? num(p.lifeIncomeToReplace) : takeHomeYou;
    const years = clamp(Math.round(Number(p.lifeYears) || 0), 0, 40);
    const college = C.computeCollege ? C.computeCollege(p).stillNeeded : 0;
    const need = incomeYearly * years + t.totalDebt + college + num(p.lifeOtherCosts);
    const savings = t.cash + t.brokerageVal;
    const have = num(p.lifeCoverWork) + num(p.lifeCoverOwn);
    const lifeGap = relies ? Math.max(0, need - savings - have) : 0;

    // Disability: monthly take-home you'd lose against what your cover pays after tax.
    const grossMonthly = tax.yourIncome / 12;
    const cap = num(p.ltdWorkCapMonthly);
    const groupMonthly = Math.min(grossMonthly * clamp(Number(p.ltdWorkPct) || 0, 0, 100) / 100, cap > 0 ? cap : Infinity);
    const avgRate = tax.householdIncome > 0 ? clamp(tax.totalIncomeTax / tax.householdIncome, 0, 0.6) : 0;
    const groupTaxed = p.ltdPaidBy !== "you";
    const groupAfterTax = groupMonthly * (groupTaxed ? 1 - avgRate : 1);
    const ownMonthly = num(p.ltdOwnMonthly);
    const coverAfterTax = groupAfterTax + ownMonthly;
    // VA disability pay or a pension you already get keeps coming if you can't work, so it's left out.
    const needMonthly = Math.max(0, tax.estTakeHomeAnnual - (tax.pensionNowAnnual || 0) - (tax.taxFreeAnnual || 0)) / 12 * yourShare;
    const ssdi = tax.yourIncome + tax.seNet > 0 ? C.socialSecurity(p, 67).youPia : 0;

    return {
      relies, kids, married, yourShare,
      incomeYearly, takeHomeYou, years, college, debts: t.totalDebt, otherCosts: num(p.lifeOtherCosts),
      need, savings, have, lifeGap,
      grossMonthly, groupMonthly, groupTaxed, avgRate, groupAfterTax, ownMonthly, coverAfterTax, needMonthly,
      disGap: Math.max(0, needMonthly - coverAfterTax),
      coverShare: needMonthly > 0 ? coverAfterTax / needMonthly : 1,
      ssdi, odds: ODDS
    };
  }

  /* ---------- Estate basics ----------
     Each document is its own Plan item, checked off there. A will is listed when someone relies on you or you own a home; without one, state law
     usually passes everything to a spouse, children or parents. */
  function computeEstate(p?: Profile, t?: Totals) {
    p = p || C.state.profile;
    t = t || C.computeTotals();
    const kids = num(p.kids);
    const relies = kids > 0 || p.filingStatus === "mfj" || p.filingStatus === "mfs" || !!p.othersRely;
    const hasAccounts = t.k401 + t.ira + t.hsa > 0 || num(p.lifeCoverWork) + num(p.lifeCoverOwn) > 0;
    const done = C.state.completedActions || {};
    const items = [
      relies || num(p.homeValue) > 0 ? { id: "act_estate_will", title: "Write a will", impact: "Says who gets what and who handles it" + (kids > 0 ? ", and who raises your children" : "") } : null,
      kids > 0 ? { id: "act_estate_guardian", title: "Choose a guardian for your children", impact: "Name them in your will, and ask them first" } : null,
      hasAccounts ? { id: "act_estate_benef", title: "Check your account beneficiaries", impact: "Retirement accounts and life insurance go to whoever these forms name, not by your will" } : null,
      { id: "act_estate_poa", title: "Name a financial power of attorney", impact: "Someone who can pay bills and manage accounts if you can't" },
      { id: "act_estate_health", title: "Write a health care directive", impact: "Your wishes for care, and who decides if you can't" }
    ].filter(Boolean) as EstateItem[];
    const open = items.filter((it) => !done[it.id]);
    return { items, done: items.length - open.length, total: items.length, open };
  }

  /* ---------- Goals besides retirement ----------
     Each goal has an amount, what's saved and a month it's due. The monthly amount assumes savings earn the
     T-bill yield from Settings, a cautious figure for goals years away. The holding suggestion by time left is
     a common rule of thumb, by asset class only. */
  // [months up to, where to keep it (account types and asset classes), why]
  const HOLD: Cairn["GOAL_HOLD"] = [
    [36, "High-yield savings, CDs or Treasury bills", "Needed within about three years, so it stays out of stocks."],
    [60, "Mostly bonds and cash", "Three to five years away: CDs, Treasury bills and short-term bond funds, little or no stock."],
    [120, "A balanced mix of stock and bond funds", "Five to ten years away, in a brokerage account, moving toward cash as the date gets close."],
    [Infinity, "Mostly stock funds", "Ten years or more can ride out a bad market. Shift toward bonds and cash as the date nears."]
  ];
  function holdFor(months: number) {
    return HOLD.find((h) => months < h[0])!;
  }

  function computeGoals(p?: Profile) {
    p = p || C.state.profile;
    const tbill = clamp(Number(p.tbillYieldPct) || C.DEFAULT_TBILL_YIELD_PCT || 0, 0, 15);
    const r = tbill / 100 / 12;
    const list = (C.state.goals || []).map((g, i) => {
      const amount = num(g.amount), saved = num(g.saved);
      const n = C.monthsUntil(g.due);
      const months = n == null ? null : Math.max(0, n);
      const grownSaved = months ? saved * Math.pow(1 + r, months) : saved;
      const remaining = Math.max(0, amount - saved);
      const need = Math.max(0, amount - grownSaved);
      let monthly = null;
      if (months != null && need > 0) monthly = months === 0 ? need : (r > 0 ? need * r / (Math.pow(1 + r, months) - 1) : need / months);
      const hold = months == null ? null : holdFor(months);
      return { i, id: g.id, label: g.label || "Goal " + (i + 1), amount, saved, due: g.due, months, pastDue: n != null && n < 0, remaining, need, monthly, funded: amount > 0 && remaining <= 0, hold };
    });
    const dated = list.filter((g) => g.monthly != null);
    const near = list.filter((g) => g.months != null && g.months <= 60);
    const college = computeCollege(p);
    return {
      list, tbill, college,
      goalsMonthly: dated.reduce((s, g) => s + g.monthly!, 0),
      monthlyTotal: dated.reduce((s, g) => s + g.monthly!, 0) + college.monthlyTotal,
      remainingTotal: list.reduce((s, g) => s + g.remaining, 0),
      nearRemaining: near.reduce((s, g) => s + g.remaining, 0),
      nearMonthly: near.reduce((s, g) => s + (g.monthly || 0), 0),
      nearCount: near.filter((g) => g.remaining > 0).length,
      undated: list.filter((g) => g.months == null && g.amount > 0).length
    };
  }

  /* ---------- College savings (529) ----------
     Four years at the College Board's 2026-27 average published tuition and fees for the school type, plus
     room, board and other costs the person enters, times the share they plan to cover. In today's dollars,
     saved by the first year of college at an assumed return after inflation. Tuition has at times risen
     faster than inflation, so this can run low. */
  function computeCollege(p?: Profile) {
    p = p || C.state.profile;
    const r = clamp(Number(p.collegeReturnPct != null ? p.collegeReturnPct : 4), 0, 10) / 100 / 12;
    const other = num(p.collegeOtherYearly);
    const kids = (p.collegeKids || []).map((k, i) => {
      const perYear = (C.COLLEGE.costs[k.school] || C.COLLEGE.costs.public_in) + other;
      const total = 4 * perYear * clamp(Number(k.sharePct != null ? k.sharePct : 100), 0, 100) / 100;
      // College starts in the fall (September) of the year entered.
      const now = new Date();
      const startYear = Number(k.startYear) || now.getFullYear() + Math.max(0, 18 - num(k.age));
      const months = Math.max(0, (startYear - now.getFullYear()) * 12 + 8 - now.getMonth());
      const saved = num(k.saved);
      const need = Math.max(0, total - saved * Math.pow(1 + r, months));
      const monthly = need <= 0 ? 0 : months === 0 ? null : r > 0 ? need * r / (Math.pow(1 + r, months) - 1) : need / months;
      return { i, name: k.name || "College", startYear, school: k.school, perYear, total, saved, months, need, monthly, stillNeeded: Math.max(0, total - saved) };
    });
    return {
      kids, other, returnPct: r * 1200,
      monthlyTotal: kids.reduce((s, k) => s + (k.monthly || 0), 0),
      stillNeeded: kids.reduce((s, k) => s + k.stillNeeded, 0),
      dueNow: kids.filter((k) => k.monthly === null).reduce((s, k) => s + k.need, 0)
    };
  }

  /* ---------- Home and mortgage ----------
     Paying extra principal earns the mortgage rate with no risk. Investing the same money instead is compared
     at your real return, less fund fees, plus 2% inflation (the Federal Reserve's longer-run goal), less the long-term tax on the gain when it's sold. Both
     paths are measured on the month the loan would have ended: the extra-principal path invests the whole
     payment once the loan is gone. For someone who itemizes, interest also saves tax, so keeping the loan saves more of it than
     prepaying does. That difference is invested each year until they stop working; Cairn uses the standard deduction after that. */
  function amortize(balance: number, apr: number, payment: number, extra: number) {
    const r = apr / 100 / 12, byYear: { interest: number; owed: number }[] = [];
    let b = balance, months = 0, interest = 0;
    if (payment + extra <= b * r + 0.005) return { months: Infinity, interest: Infinity, byYear };
    while (b > 0.005 && months < 1200) {
      const int = b * r;
      if (months % 12 === 0) byYear.push({ interest: 0, owed: b });
      byYear[byYear.length - 1].interest += int;
      interest += int;
      b = b + int - (payment + extra);
      months++;
    }
    return { months, interest, byYear };
  }

  function computeMortgage(p?: Profile, t?: Totals): Mortgage | null {
    p = p || C.state.profile;
    t = t || C.computeTotals();
    const d = (C.state.debts || []).find((x) => C.isMortgage(x));
    if (!d) return null;
    const balance = num(d.balance), apr = num(d.apr);
    const payment = num(d.minPayment != null ? d.minPayment : d.minMonthly);
    const extra = num(p.mortgageExtraMonthly);
    const investPct = C.netReturn(p) * 100 + (C.INFLATION_PCT || 2);   // The plan's return for your risk level, less fund fees
    const base = amortize(balance, apr, payment, 0);
    const out = { name: d.name || "Mortgage", balance, apr, payment, extra, investPct, base, homeValue: t.homeValue, equity: t.homeEquity };
    if (balance <= 0 || !Number.isFinite(base.months)) return Object.assign(out, { ok: balance <= 0, stuck: balance > 0 });
    const fast = amortize(balance, apr, payment, extra);
    const ri = investPct / 100 / 12;
    const fv = (pmt: number, n: number) => (n <= 0 ? 0 : ri > 0 ? pmt * (Math.pow(1 + ri, n) - 1) / ri : pmt * n);
    // Both end up in a brokerage account, sold when the loan would have ended. What was put in comes back untaxed, and the gain is
    // taxed at today's long-term rates, state included.
    const cut = extra > 0 ? C.gainsCost(p, 10000).long / 10000 : 0, kept = (pmt: number, n: number) => fv(pmt, n) - cut * Math.max(0, fv(pmt, n) - pmt * Math.max(0, n));
    const prepayEnd = kept(payment + extra, base.months - fast.months);
    // The tax each year's interest saves on either path. Interest counts on the first $750,000 owed.
    const tax = C.computeTaxProfile(p), age = Math.max(18, num(p.age) || 32), working = C.stopAge(p, age) - age, limit = tax.status === "mfs" ? 375000 : 750000;
    const saves = (path: typeof base, y: number) => { const x = path.byYear[y]; return x ? C.interestSaves(p!, tax, x.interest * Math.min(1, limit / x.owed), y) : 0; };
    let taxSaved = 0, fromTax = 0;
    for (let y = 0; extra > 0 && y < Math.min(working, base.byYear.length); y++) {
      const more = saves(base, y) - saves(fast, y), grown = Math.pow(1 + ri, Math.max(0, base.months - 12 * (y + 1)));
      taxSaved += more; fromTax += more * (grown - cut * Math.max(0, grown - 1));
    }
    const investEnd = kept(extra, base.months) + fromTax;
    return Object.assign(out, {
      ok: true, fast,
      monthsSooner: base.months - fast.months,
      interestSaved: Math.max(0, base.interest - fast.interest),
      prepayEnd, investEnd, taxSaved,
      winner: extra <= 0 ? null : Math.abs(investEnd - prepayEnd) < Math.max(500, 0.01 * investEnd) ? "even" : investEnd > prepayEnd ? "invest" : "prepay",
      difference: Math.abs(investEnd - prepayEnd)
    });
  }

  /* ---------- Yearly review ----------
     A dated snapshot of the key numbers, compared with the last one. Deadlines: 401(k) deferrals come out of
     pay in the calendar year; IRA and HSA contributions for a year can be made until that year's filing
     deadline, not counting extensions (IRS Publications 590-A and 969). The 2026 deadline is April 15, 2027. */
  const FILING_DEADLINE: Record<number, string> = { 2026: "April 15, 2027" };
  function reviewSnapshot(): Review {
    const p = C.state.profile, t = C.computeTotals(), tax = C.computeTaxProfile(p);
    const mc = C.M ? C.M.mc() : null;
    const d = new Date();
    return {
      d: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"),
      nw: Math.round(t.netWorth), inv: Math.round(t.totalInvestments), cash: Math.round(t.cash), debt: Math.round(t.totalDebt),
      income: Math.round(tax.householdIncome), spend: Math.round(num(p.totalMonthly) * 12), saved: Math.round(t.totalAnnualSaved),
      odds: mc ? Math.round(mc.successRatePct) : null
    };
  }
  function reviewDeadlines(p?: Profile) {
    const year = C.getActiveTaxYear();
    const fd = FILING_DEADLINE[year] || "the " + (year + 1) + " filing deadline, usually mid-April (the IRS confirms the date)";
    const age = num(p!.age);
    const list = [
      { label: "401(k) contributions for " + year, when: "Your last paycheck of December " + year, sub: "Deferrals count in the year they come out of pay." },
      { label: "IRA contributions for " + year, when: fd, sub: "Traditional or Roth, until the filing deadline without extensions." }
    ];
    if (p!.hsaType === "individual" || p!.hsaType === "family") list.push({ label: "HSA contributions for " + year, when: fd, sub: "Same deadline as the IRA." });
    if (age >= 73) list.push({ label: "Required withdrawal for " + year, when: "December 31, " + year, sub: "The first one can wait until April 1 of the next year, which means two in that year." });
    list.push({ label: "Check beneficiaries and insurance", when: "Once a year", sub: "And after a marriage, divorce, birth or new job." });
    return list;
  }

  /* ---------- Plan moves from this module ---------- */
  function lifeMoves(actions: PlanAction[], ctx: PlanContext) {
    const p = ctx.p, tax = ctx.tax;
    const pr = computeProtection(p, ctx.totals, tax);
    if (pr.relies && pr.lifeGap >= 25000) {
      actions.push({
        id: "act_life",
        priority: 4.5,
        title: "Look into term life insurance",
        impact: "About " + M(Math.ceil(pr.lifeGap / 10000) * 10000) + " more cover would replace your income",
        detail: "If you died, your household would need about " + M(pr.need) + ". Savings outside retirement accounts and the cover you have pay " + M(pr.savings + pr.have) +
          ". A term policy for about " + pr.years + " years is the usual low-cost way to fill a gap like this. Quotes from several insurers for the same cover and term are the way to compare price.",
        math: [["Income to replace", M(pr.incomeYearly) + " a year for " + pr.years + " years"], ["Debts", M(pr.debts)]]
          .concat(pr.college > 0 ? [["College still to save", M(pr.college)]] : [])
          .concat(pr.otherCosts > 0 ? [["Other costs", M(pr.otherCosts)]] : [])
          .concat([["Need", M(pr.need)], ["Cash and taxable investments", "−" + M(pr.savings)], ["Life cover you have", "−" + M(pr.have)], ["Gap", M(pr.lifeGap)]]),
        tab: "protect"
      });
    }
    if (tax.yourIncome + tax.seNet > 0 && pr.coverShare < 0.6) {
      actions.push({
        id: "act_disability",
        priority: 4.6,
        title: "Check your disability cover",
        impact: pr.coverAfterTax > 0 ? "It replaces " + Math.round(pr.coverShare * 100) + "% of your take-home pay" : "Nothing replaces your pay if you can't work",
        detail: "Social Security's actuaries estimate that about 1 in 4 of today's 20-year-olds will be disabled before 67. Look at your employer's long-term disability plan first, then an individual policy for what it doesn't cover.",
        math: [["Your take-home pay", M(pr.needMonthly) + " a month"], ["Work cover after tax", M(pr.groupAfterTax) + " a month"], ["Your own policy", M(pr.ownMonthly) + " a month"],
          ["Share replaced", Math.round(pr.coverShare * 100) + "%"], ["Cairn flags", "Less than 60% of take-home"], ["Odds source", ODDS.source]],
        tab: "protect"
      });
    }
    const gl = computeGoals(p);
    const leftOver = Math.max(0, ctx.totals.monthlySurplus);
    if (gl.monthlyTotal >= 25 && gl.monthlyTotal > leftOver + 25) {
      actions.push({
        id: "act_goals",
        priority: 5.5,
        title: "Make room for your goals",
        impact: "They need " + M(gl.monthlyTotal) + " a month, and you have " + M(leftOver) + " left over",
        detail: "Saving for every goal on time takes more than what's left after spending. Push a date back, lower an amount, or trim spending. Goals due soonest come first.",
        math: gl.list.filter((g) => g.monthly != null).map((g) => [g.label, M(g.monthly!) + " a month"])
          .concat(gl.college.kids.filter((k) => k.monthly! > 0).map((k) => [k.name, M(k.monthly!) + " a month"]))
          .concat([["All goals", M(gl.monthlyTotal) + " a month"], ["Left over after spending", M(leftOver) + " a month"], ["Short by", M(gl.monthlyTotal - leftOver) + " a month"], ["Savings growth assumed", "T-bill yield, " + C.fmtPct(gl.tbill, 2)]]),
        tab: "goals"
      });
    }
    computeEstate(p, ctx.totals).items.forEach((it, i) => actions.push(Object.assign({}, it, {
      priority: 6.5 + i / 100,
      detail: "Rules differ by state. An estate attorney, or your state's statutory forms, can cover this. Check it off here once it's done.",
      tab: null
    })));
  }

  Object.assign(C, {
    computeProtection, computeEstate, lifeMoves, computeGoals, computeCollege, reviewSnapshot, reviewDeadlines,
    computeMortgage, GOAL_HOLD: HOLD
  } satisfies Partial<Cairn>);
})();
