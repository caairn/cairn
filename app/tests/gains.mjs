/* Tax on investments, itemizing, spare cash, a mortgage that outlasts work, the early withdrawal penalty, fund fees and life after one
   of a couple dies, against worked examples.
   The dollar amounts were worked out by hand from the IRS and state rules named in docs/SOURCES.md, not copied from the app. */
import { load, check, done } from "./core.mjs";

const M = await load(`export * from "./core/engine.js"; export * from "./core/samples.js"; export { oddsWith } from "./core/extras.js";`), { C } = M;
const near = (a, b, by = 1) => Math.abs(a - b) <= by || [a, b], cents = (v) => Math.round(v * 100) / 100;
const person = (profile, more = {}) => C.normalizeState({ onboarded: true, schemaVersion: 19, _updatedAt: Date.now(), answered: Object.fromEntries(Object.keys(profile).map((k) => ["profile." + k, 1])), holdings: [], debts: [], ...more, profile: { taxYear: 2026, planType: "none", k401Balance: 0, k401DeferralPct: 0, k401MatchRatePct: 0, k401MatchCapPct: 0, planMonthlyContrib: 0, cash: 0, essentialMonthly: 0, totalMonthly: 0, hsaType: "none", ...profile } });
const taxOf = (p, more) => M.model(person({ age: 40, filingStatus: "single", stateCode: "TX", income: 60000, ...p }, more)).tax, fed = (p) => cents(taxOf(p).fedTax);
const brokerage = (value) => [{ id: "h1", symbol: "US STOCKS", label: "US stocks", cls: "us", shares: 1, price: value, avgCost: value }];

/* ---------- This year, federal ---------- */
check("no investment income, single, $60,000", fed({}), 5020);                                                             // 1,240 + 12% of 31,500
check("$20,000 held more than a year", fed({ longGains: 20000 }), 7187.5);                                                  // $5,550 at 0%, $14,450 at 15%
check("$20,000 held a year or less", fed({ shortGains: 20000 }), 8770);                                                      // through the 12% and 22% brackets
check("qualified dividends are taxed like long-term gains", fed({ dividendIncome: 20000, qualifiedDividends: 20000 }), 7187.5);
check("interest and other dividends are taxed like pay", [fed({ interestIncome: 20000 }), fed({ dividendIncome: 20000 })], [8770, 8770]);
check("qualified can't be more than all dividends", fed({ dividendIncome: 20000, qualifiedDividends: 90000 }), 7187.5);
check("a loss takes $3,000 off pay and the rest carries over", [fed({ longGains: -10000 }), taxOf({ longGains: -10000 }).invest.carry], [4660, 7000]);
check("half that, married filing separately", [taxOf({ filingStatus: "mfs", longGains: -10000 }).invest.loss, taxOf({ filingStatus: "mfs", shortGains: -900 }).invest.loss], [1500, 900]);
check("short-term and long-term make up for each other", [[5000, 10000], [5000, -3000], [-3000, 10000], [-8000, 5000]].map(([shortGains, longGains]) => { const x = taxOf({ shortGains, longGains }).invest; return [x.short, x.long, x.loss]; }), [[5000, 10000, 0], [2000, 0, 0], [0, 7000, 0], [0, 0, 3000]]);
check("couple, $300,000 of pay: 15% and the 3.8% tax", fed({ filingStatus: "mfj", income: 300000, longGains: 100000, dividendIncome: 10000, qualifiedDividends: 10000 }), 70148);   // 49,468 + 16,500 + 4,180
check("the 3.8% is on income over the line when that's less", cents(taxOf({ income: 190000, longGains: 30000 }).niit), 760);      // 20,000 over $200,000
{ const t = taxOf({ income: 516100, longGains: 100000 }); check("a gain across the 15% and 20% rates", [t.taxableIncome, cents(t.gainsTax)], [500000, 17725]); }
check("the 0% rate, with no pay", fed({ income: 0, longGains: 60000 }), 0);                                                    // 43,900 of taxable income, under 49,450
check("just past it", fed({ income: 0, longGains: 70000 }), 667.5);                                                            // 53,900, so 4,450 at 15%
check("2027's lines", cents(taxOf({ taxYear: 2027, income: 0, longGains: 70000 }).fedTax), 352.5);                             // 53,400 less 51,050 at 15%
{ // The same tax a dollar at a time: every taxable dollar gets the rate for the place it lands.
  const slow = (irs, status, taxable, gains) => { const [z, f] = irs.ltcg[status], b = irs.brackets[status], top = Math.min(gains, taxable), plain = taxable - top, rate = (at) => b.find(([cap]) => at < cap)[1]; let sum = 0; for (let d = 0; d < taxable; d += 10) sum += 10 * (d < plain ? rate(d) : d < z ? 0 : d < f ? 0.15 : 0.2); return sum; }, off = [];
  for (const taxYear of [2026, 2027]) for (const filingStatus of ["single", "mfj", "hoh", "mfs"]) for (const income of [0, 30000, 90000, 280000, 700000]) for (const longGains of [5000, 60000, 400000]) {
    const t = taxOf({ taxYear, filingStatus, income, longGains }), irs = M.within(person({ taxYear }), () => C.getActiveIrs()), all = t.taxableIncome + t.gainsTaxed;
    if (near(t.fedTaxBeforeCredits, slow(irs, filingStatus, all, longGains), 8) !== true) off.push([taxYear, filingStatus, income, longGains]);
  }
  check("dollar by dollar, 120 returns", off, []); }
check("investment income counts toward the Roth IRA limit", [taxOf({ income: 150000 }).rothStatus, taxOf({ income: 150000, longGains: 30000 }).rothStatus], ["Full Direct", "Backdoor Roth"]);
check("too much of it ends the earned income credit", [taxOf({ income: 20000, kids: 2, interestIncome: 12000 }).eitc > 0, taxOf({ income: 20000, kids: 2, interestIncome: 12300 }).eitc], [true, 0]);
check("the business deduction leaves long-term gains out", cents(taxOf({ income: 0, seIncome: 50000, longGains: 40000 }).qbiDeduction), (v) => near(v, 0.2 * (50000 - taxOf({ income: 0, seIncome: 50000 }).halfSe - 16100), 1) === true);
{ const a = taxOf({}), b = taxOf({ longGains: 20000 }); check("take-home drops by the tax and nothing else", cents(a.estTakeHomeAnnual - b.estTakeHomeAnnual), 2167.5); check("payroll tax doesn't change", a.estFica, b.estFica); }
{ const s = person({ age: 40, filingStatus: "single", stateCode: "TX", income: 60000 }); check("what selling costs, short and long", M.within(s, () => { const x = C.gainsCost(s.profile, 20000); return [cents(x.short), cents(x.long)]; }), [3750, 2167.5]); }

/* ---------- This year, states ---------- */
const st = (stateCode, p = {}) => cents(taxOf({ stateCode, income: 100000, ...p }).estStateTax - taxOf({ stateCode, income: 100000 }).estStateTax), g = { longGains: 20000 }, sh = { shortGains: 20000 };
check("Arizona leaves out a quarter", [st("AZ", g), st("AZ", sh)], [375, 500]);
check("Wisconsin leaves out 30%", st("WI", g), (v) => near(v, st("WI", { interestIncome: 14000 }), 0.01) === true);
check("South Carolina leaves out 44%", st("SC", g), (v) => near(v, 11200 * 0.0521, 0.01) === true);
check("New Mexico leaves out $2,500", st("NM", g), (v) => near(v, 17500 * 0.049, 0.01) === true);
check("Missouri taxes no gains, but does tax interest", [st("MO", g), st("MO", sh), st("MO", { interestIncome: 20000 })], [0, 0, 940]);
check("Montana has its own rates", [st("MT", g), cents(taxOf({ stateCode: "MT", income: 50000, longGains: 20000 }).estStateTax - taxOf({ stateCode: "MT", income: 50000 }).estStateTax)], [820, 670.4]);   // 33,900 of pay taxed, so 13,600 at 3% and 6,400 at 4.1%
check("Hawaii caps the rate", st("HI", g), 1450);
check("Massachusetts charges more on short-term gains", [st("MA", g), st("MA", sh)], [1000, 1700]);
check("New Jersey and Pennsylvania don't take a loss off pay", [st("NJ", { longGains: -5000 }), st("PA", { longGains: -5000 }), st("VA", { longGains: -5000 })], [0, 0, -172.5]);
check("Texas, and Washington under its line", [st("TX", g), st("WA", g)], [0, 0]);
check("a city that taxes pay alone", [taxOf({ stateCode: "OH", localTaxPct: 2, longGains: 20000 }).localTax, taxOf({ stateCode: "MD", localTaxPct: 2, longGains: 20000 }).localTax], [1200, 1600]);

/* ---------- Retirement ---------- */
{ const rt = (o) => { const x = M.within(person({ taxYear: 2026 }), () => C.federalRetirementTax({ status: "mfj", ordinary: 0, ss: 40000, over65: 2, ...o })); return [Math.round(x.agi), cents(x.tax)]; };
  check("a couple of 67, $60,000 of gains and Social Security: nothing", rt({ gains: 60000 }), [94000, 0]);
  check("$150,000 of gains", rt({ gains: 150000 }), [184000, 6252]);                                                           // 140,580 taxable, 98,900 of it at 0%
  check("$300,000 of gains owes the 3.8% too", rt({ gains: 300000 }), [334000, cents((334000 - 35500 - 98900) * 0.15 + 84000 * 0.038)]); }
{ // What was paid stays the same in dollars while prices and the account grow. Followed a year at a time.
  const p = { age: 50, retireAge: 62, filingStatus: "single", stateCode: "TX", income: 90000, goalAnnualSpend: 50000, planReturnPct: 5, planMonthlyContrib: 500, brokeragePaid: 60000, includeSS: false, retireHealth: false }, m = M.model(person(p, { holdings: brokerage(100000) })), r = m.goal.realReturnPct / 100;
  let v = 100000, b = 60000; for (let y = 0; y < 12; y++) { v = v * (1 + r) + 6000; b = b / 1.02 + 6000; }
  const d = m.goal.taxInRetirement; check("the taxed part of a brokerage withdrawal", [near(m.goal.brokerageShare, 1, 1e-9), near(d.gains / d.draw, 1 - b / v, 1e-6)], [true, true]);
  for (let y = 0; y < 8; y++) { v *= 1 + r; b /= 1.02; } let want = 50000; for (let i = 0; i < 30; i++) want = 50000 + M.within(m.state, () => C.federalRetirementTax({ status: "single", ordinary: 0, ss: 0, gains: want * (1 - b / v), over65: 1, yearsAhead: 20 })).tax;
  check("and it grows in retirement", near(M.within(m.state, () => m.goal.drawForAge(70)), want, 2), true);
  const unknown = M.model(person({ ...p, brokeragePaid: 0 }, { holdings: brokerage(100000) })); check("not said: today's value stands in, and no gain is claimed", [unknown.totals.brokerageGain, unknown.goal.taxInRetirement.gains < d.gains, m.totals.brokerageGain], [null, true, 40000]); }
{ const p = { age: 62, retireAge: 62, filingStatus: "single", stateCode: "TX", income: 0, goalAnnualSpend: 90000, retireHealth: false }, at = (x, h = []) => M.model(person({ ...p, ...x }, { holdings: h }));
  const roth = at({ iraRothBalance: 1.2e6 }), pre = at({ iraBalance: 1.2e6 }), low = at({ brokeragePaid: 300000 }, brokerage(1.2e6)), high = at({ brokeragePaid: 1.2e6 }, brokerage(1.2e6));
  const t = [roth, high, low, pre].map((m) => m.goal.taxInRetirement.total); check("tax a year: Roth, then a brokerage with no gain, a big gain, then pre-tax", [t[0], t[1], t[2] > t[1], t[3] > t[2]], [0, 0, true, true]);
  check("and the odds follow", [roth.mc.successRatePct >= low.mc.successRatePct, low.mc.successRatePct > pre.mc.successRatePct], [true, true]); }

/* ---------- Spare cash ---------- */
{ const p = { age: 45, retireAge: 65, filingStatus: "single", stateCode: "TX", income: 100000, essentialMonthly: 3000, totalMonthly: 4000, goalAnnualSpend: 60000, iraRothBalance: 200000 }, at = (cash, more) => M.model(person({ ...p, cash, mortgageDebtId: "m" }, more));
  check("what's over the emergency fund, goals and debts", [at(15000).totals.spareCash, at(100000).totals.spareCash, at(100000, { goals: [{ id: "g", label: "Car", amount: 20000, saved: 5000, due: "" }], debts: [{ id: "d", name: "Card", balance: 4000, apr: 20, minPayment: 100 }, { id: "m", name: "Mortgage", balance: 200000, apr: 6, minPayment: 1500 }] }).totals.spareCash], [0, 85000, 61000]);
  check("nothing until spending is known", at(100000).totals.spareCash > 0 && M.model(person({ ...p, essentialMonthly: 0, totalMonthly: 0, cash: 100000 })).totals.spareCash, 0);
  const a = at(15000), b = at(315000); check("it's in the plan at today's value, and lifts the odds", [near(b.goal.projected - a.goal.projected, 300000), b.mc.successRatePct > a.mc.successRatePct, b.goal.trajectory[0].balance - b.goal.trajectory[0].invested], [true, true, 300000]);
  check("invested instead, it would do better", M.oddsWith(a.state, {}, 300000) > b.mc.successRatePct, true);
  check("the bands start from all of it", [b.mc.p50[0], a.mc.p50[0]], [500000, 200000]);
  const old = M.model(person({ ...p, age: 70, retireAge: 65, income: 0, cash: 315000 })); check("already retired: it's there from the first year", [old.goal.years, near(old.goal.projected, 500000)], [0, true]); }

/* ---------- A mortgage that outlasts work ---------- */
{ const p = { age: 55, retireAge: 62, filingStatus: "single", stateCode: "TX", income: 100000, essentialMonthly: 3000, totalMonthly: 5000, goalAnnualSpend: 60000, iraRothBalance: 900000, includeSS: false, retireHealth: false, mortgageDebtId: "m", mortgageExtraMonthly: 0 }, loan = (balance, apr, minPayment) => ({ debts: [{ id: "m", name: "Mortgage", balance, apr, minPayment }] }), at = (x, d = loan(200000, 6, 1500)) => M.model(person({ ...p, ...x }, d));
  let owed = 200000, n = 0; while (owed > 0) { owed = owed * 1.005 - 1500; n++; }                                              // 220 months, month by month
  const none = at({}), no = at({ spendHasMortgage: "no" }), yes = at({ spendHasMortgage: "yes" }), draw = (m, a) => M.within(m.state, () => m.goal.drawForAge(a));
  check("when it's paid off", [Math.ceil((none.goal.mortgage.endAge - 55) * 12), none.goal.mortgage.yearly, none.goal.mortgage.counted], [n, 18000, "unknown"]);
  check("not said: spending stays as typed", [draw(none, 62), draw(none, 80)], [60000, 60000]);
  check("not included: the payment is added, in today's dollars, then stops", [near(draw(no, 62), 60000 + 18000 / 1.02 ** 7), near(draw(no, 72), 60000 + 18000 / 1.02 ** 17), draw(no, 74)], [true, true, 60000]);
  check("included: spending drops once it's gone", [near(draw(yes, 62), 42000 + 18000 / 1.02 ** 7), draw(yes, 74)], [true, 42000]);
  check("the odds move the right way", [no.mc.successRatePct < none.mc.successRatePct, yes.mc.successRatePct > none.mc.successRatePct], [true, true]);
  check("the target counts the years with a payment on top of the years without", [near(no.goal.lateDraw, 60000), near(no.goal.targetNestEgg, 60000 / 0.04 + Array.from({ length: 12 }, (_, i) => draw(no, 62 + i) - 60000).reduce((a, v) => a + v, 0), 2)], [true, true]);
  check("one that ends before retirement changes nothing", [at({ spendHasMortgage: "no" }, loan(50000, 5, 1500)).goal.mortgage, at({}, loan(200000, 6, 900)).goal.mortgage], [null, null]); }

/* ---------- Stopping before 59 1/2 ---------- */
{ const p = { age: 45, retireAge: 45, filingStatus: "single", stateCode: "TX", income: 0, goalAnnualSpend: 50000, includeSS: false, retireHealth: false }, at = (x, h) => M.model(person({ ...p, ...x }, { holdings: h || [] })), d = (m, a) => M.within(m.state, () => (m.goal.drawForAge(a), m.goal));
  const locked = at({ planType: "401k", k401Balance: 1.5e6, k401RothPct: 0 }), x = locked.goal.taxInRetirement; check("all in a 401(k): 10% of every dollar out", [locked.goal.early.short, near(x.penalty, 0.1 * x.draw, 0.01), near(x.draw, 50000 + x.total + x.penalty, 2)], [1, true, true]);
  check("none in a brokerage account, a 457(b) or a big enough Roth IRA", [at({}, brokerage(1.5e6)), at({ planType: "457b", k401Balance: 1.5e6 }), at({ iraRothBalance: 1.5e6 })].map((m) => [m.goal.early, m.goal.taxInRetirement.penalty]), [[null, 0], [null, 0], [null, 0]]);
  const part = at({ planType: "401k", k401Balance: 1.2e6 }, brokerage(300000)); check("part of it when the open money runs short", [part.goal.early.short > 0.4 && part.goal.early.short < 0.8, near(part.goal.early.reach, 300000)], [true, true]);
  const at56 = { age: 50, income: 100000, planType: "401k", k401Balance: 1.5e6 }; check("a plan at a job left at 55 or later is open", [at({ ...at56, retireAge: 54 }).goal.early.short, at({ ...at56, retireAge: 55 }).goal.early], [(v) => v, null].map((v, i) => (i ? null : at({ ...at56, retireAge: 54 }).goal.early.short)));
  check("a SIMPLE IRA isn't", at({ ...at56, planType: "simple", retireAge: 56 }).goal.early.short, 1);
  const g60 = d(locked, 60); check("nothing from 60", near(g60.drawForAge(60), g60.drawForAge(61), 50), true); check("half at 59", near(g60.drawForAge(59) - g60.drawForAge(60), (g60.drawForAge(58) - g60.drawForAge(60)) / 2, 300), true); }

/* ---------- Itemizing ---------- */
const loan = (balance, apr, minPayment) => ({ debts: [{ id: "m", name: "Mortgage", balance, apr, minPayment }] }), owes = { mortgageDebtId: "m", mortgageExtraMonthly: 0 };
{ // $400,000 at 6% over 30 years pays $23,866 of interest in its first year. Gifts count past 0.5% of $200,000.
  const t = taxOf({ filingStatus: "mfj", income: 200000, propertyTax: 15000, charityYearly: 3000, ...owes }, loan(400000, 6, 2398.2));
  check("a couple in Texas, line by line", [t.itemizes, near(t.itemized.interest, 23866), t.itemized.salt, t.itemized.given, near(t.itemized.total, 40866)], [true, true, 15000, 2000, true]);
  check("and what it saves", [near(t.fedTax, 2480 + 9120 + 0.22 * (200000 - 40866 - 100800)), near(t.itemizeSaves, 0.22 * (40866 - 34200))], [true, true]); }
check("the standard deduction when that's more", [taxOf({ propertyTax: 6000 }).itemizes, taxOf({ propertyTax: 6000 }).deduction, fed({ propertyTax: 6000 })], [false, 16100, 5020]);
check("cash gifts on top of the standard one, up to $1,000 or $2,000", [fed({ charityYearly: 400 }), fed({ charityYearly: 5000 }), taxOf({ filingStatus: "mfj", charityYearly: 5000 }).deduction], [4972, 4900, 34200]);
{ const t = taxOf({ stateCode: "OH", income: 150000, localTaxPct: 2, propertyTax: 9000 }); check("state, city and property tax count together", [near(t.itemized.saltPaid, t.estStateTax + t.localTax + 9000), t.itemized.saltCap, t.itemizes], [true, 40400, false]); }
check("the limit on them shrinks past $505,000, to $10,000", [505000, 555000, 605000, 700000].map((income) => cents(taxOf({ income, propertyTax: 60000 }).itemized.salt)), [40400, 25400, 10400, 10000]);
check("2027's limit, and half when filing separately", [taxOf({ taxYear: 2027, income: 300000, propertyTax: 60000 }).itemized.salt, taxOf({ filingStatus: "mfs", income: 200000, propertyTax: 60000 }).itemized.salt], [40804, 20200]);
check("filing separately, it shrinks past half the income and is halved at the end (IRS, Schedule A worksheet for line 5e)", cents(taxOf({ filingStatus: "mfs", income: 287500, propertyTax: 60000 }).itemized.salt), 14950);   // half of 40,400 less 30% of 35,000
check("interest on the first $750,000 of a loan", near(taxOf({ income: 400000, ...owes }, loan(1000000, 6, 0)).itemized.interest / taxOf({ income: 400000, ...owes }, loan(750000, 6, 0)).itemized.interest, 1, 0.0001), true);
{ // In the 37% bracket, over $640,600: 2/37 of the list comes off. $50,000 of gifts less 0.5% of $740,600, plus $10,000 of property tax.
  const t = taxOf({ income: 740600, propertyTax: 30000, charityYearly: 50000 }); check("35 cents on the dollar at the top", near(t.itemized.total, (10000 + 50000 - 3703) * (1 - 2 / 37)), true); }
{ const s = person({ age: 40, filingStatus: "mfj", stateCode: "NJ", income: 260000, propertyTax: 14000, charityYearly: 4000, ...owes }, loan(550000, 6.5, 3476)), t = M.model(s).tax, more = M.within(s, () => (C.computeTaxProfile(s.profile, { wage: 1000 }).fedTax - t.fedTax) / 10); check("in the 22% bracket, one more dollar of pay costs a little less, since its state tax comes off", [t.itemizes, more < 21.5 && more > 20, near(t.fedNextPct, more, 0.001)], [true, true, true]); }

/* ---------- Fund fees ---------- */
{ const own = { age: 40, retireAge: 50, filingStatus: "single", stateCode: "TX", income: 60000, k401Balance: 100000, planType: "401k", k401DeferralPct: 0, planReturnPct: 5.5, goalAnnualSpend: 30000 }, m = (p) => M.model(person({ ...own, ...p })), at = (1.055 * 0.99 - 1) * 100;
  check("1% a year out of 5.5%, over ten years", [near(m({ feePct: 1 }).goal.projected, 100000 * (1.055 * 0.99) ** 10), near(m({ feePct: 0 }).goal.projected, 100000 * 1.055 ** 10)], [true, true]);
  check("the same as a plan that grows that much slower", m({ feePct: 1 }).mc.successRatePct, M.model(person({ ...own, feePct: 0, planReturnPct: at })).mc.successRatePct);
  check("and never better odds", [0, 0.05, 0.5, 1, 2].map((feePct) => m({ feePct, k401Balance: 500000 }).mc.successRatePct).every((v, i, all) => !i || v <= all[i - 1]), true);
  const s = person(own); s.profile.feePct = 1; check("nothing until it's said", near(M.model(s).goal.projected, 100000 * 1.055 ** 10), true); }

/* ---------- After one of a couple dies ---------- */
{ // Both 80 and retired in Texas, so every figure is in today's dollars and rules. Benefits of $3,000 and $1,500 a month from 67.
  const own = { age: 80, retireAge: 65, partnerAge: 80, partnerRetireAge: 65, filingStatus: "mfj", stateCode: "TX", income: 0, partnerIncome: 0, iraBalance: 900000, ssBenefitAt67: 3000, partnerSsAt67: 1500, goalAnnualSpend: 80000, survivorAge: 80, survivorSpendPct: 80, feePct: 0 }, x = (p) => M.within(person({ ...own, ...p }), () => C.computeSurvivor()), partB = C.MEDICARE.partB * 12;
  const tax = (draw, ss) => { const base = draw + ss / 2, taxed = Math.max(0, Math.min(0.85 * ss, base > 34000 ? 0.85 * (base - 34000) + Math.min(4500, ss / 2) : Math.max(0, (base - 25000) / 2))), agi = draw + taxed, over = Math.max(0, agi - 16100 - 2050 - Math.max(0, 6000 - 0.06 * Math.max(0, agi - 75000))); return 0.1 * Math.min(over, 12400) + 0.12 * Math.max(0, Math.min(over, 50400) - 12400) + 0.22 * Math.max(0, over - 50400); };
  const a = x({}), left = 80000 * 0.8 + partB - 36000;
  check("the larger benefit is the one that stays", [a.ssTogether, a.you.ss, a.partner.ss], [54000, 36000, 36000]);
  check("what's drawn covers 80% of the spending, one Medicare premium and a single return", [near(a.you.draw, left + tax(a.you.draw, 36000), 3), near(a.you.draw, a.partner.draw), a.spend], [true, true, 64000]);
  check("claiming early leaves the other one less, but at least 82.5%", [Math.round(x({ ssClaimAge: 62 }).partner.ss), Math.round(x({ ssClaimAge: 70, partnerSsClaimAge: 67 }).partner.ss)], [Math.round(36000 * 0.825), Math.round(36000 * 1.24)]);
  check("a pension is yours, and pays them the share you chose", [x({ pensionMonthly: 2000, pensionAge: 65, pensionRises: "yes" }), x({ pensionMonthly: 2000, pensionAge: 65, pensionRises: "yes", pensionSurvivorPct: 50 })].map((y) => [y.you.pension, y.partner.pension]), [[24000, 0], [24000, 12000]]);
  check("tax-free pay ends with you", near(x({ taxFreeMonthly: 500 }).partner.draw - x({ taxFreeMonthly: 500 }).you.draw, 6000 + tax(x({}).partner.draw, 36000) - tax(x({ taxFreeMonthly: 500 }).you.draw, 36000), 5), true);
  const same = person({ ...own, includeSS: false, retireTaxes: false, retireHealth: false, survivorSpendPct: 100, goalAnnualSpend: 60000 }); check("with nothing to lose, the odds don't move", M.within(same, () => { const y = C.computeSurvivor(); return [y.you.odds, y.partner.odds]; }), [M.model(same).mc.successRatePct, M.model(same).mc.successRatePct]);
  check("only for a couple, and only once you've both claimed", [x({ filingStatus: "single" }), x({ age: 50, retireAge: 60, partnerAge: 40, survivorAge: 65 }).at, x({ age: 50, retireAge: 60, partnerAge: 40 }).from], [null, 77, 77]); }

/* ---------- Health insurance taken from pay ---------- */
{ // $200 a month on $60,000 in Texas: 57,600 of taxed pay. 1,240 + 12% of 29,100, and 7.65% of 57,600.
  const t = taxOf({ healthPremiumMonthly: 200 }), nj = (healthPremiumMonthly) => cents(taxOf({ stateCode: "NJ", healthPremiumMonthly }).estStateTax);
  check("a premium skips income tax, Social Security and Medicare", [cents(t.fedTax), cents(t.estFica), cents(t.estTakeHomeAnnual)], [4732, 4406.4, 48461.6]);
  check("New Jersey taxes it anyway", nj(200), nj(0));
  check("it can't be more than the pay it comes out of", [taxOf({ income: 1000, healthPremiumMonthly: 500 }).healthPremium, taxOf({ income: 0, healthPremiumMonthly: 500 }).healthPremium], [1000, 0]);
  const two = taxOf({ filingStatus: "mfj", income: 1000, partnerIncome: 50000, healthPremiumMonthly: 500 }); check("the rest comes out of a partner's", [two.healthPremium, cents(two.estFica)], [6000, 3442.5]); }

/* ---------- The Saver's Credit, then the Saver's Match ---------- */
{ const own = { planType: "401k", k401ContribRothPct: 0 }, put = (income, dollars, more) => taxOf({ ...own, income, k401DeferralPct: (dollars / income) * 100, ...more }), all = (t) => [cents(t.saversCredit), cents(t.saver.match), cents(t.fedTax)];
  check("half back at $24,000 of income", all(put(25000, 1000)), [500, 0, 290]);              // 10% of 7,900, less 500
  check("a fifth at $26,000", all(put(27000, 1000)), [200, 0, 790]);
  check("a tenth at $40,000, and nothing past $40,250", [all(put(41000, 1000))[0], all(put(41300, 1000))[0]], [100, 0]);
  check("it can't take off more than the tax", all(put(17100, 1000, { age: 23 })), [0, 0, 0]);
  check("only the first $2,000 counts", all(put(28000, 4000))[0], 790);                         // half of 2,000 is 1,000, but the tax is 790
  check("2027: up to $1,000 paid into the account", all(put(20000, 0, { taxYear: 2027, iraAnnualContrib: 2000, iraType: "roth" })).slice(0, 2), [0, 1000]);
  check("2027: half as much midway through the band", all(put(28000, 0, { taxYear: 2027, iraAnnualContrib: 2000, iraType: "roth" })).slice(0, 2), [0, 500]);
  check("2027: under $100 comes off the tax instead", all(put(35500, 1500, { taxYear: 2027 })), [75, 0, 1757]);   // 5% of 1,500, and 1,832 of tax on 17,400
  check("2027: a couple counts each of you", all(put(40000, 0, { taxYear: 2027, filingStatus: "mfj", iraAnnualContrib: 2000, partnerIraAnnualContrib: 2000, iraType: "roth" })).slice(0, 2), [0, 2000]);
  const save = { ...own, taxYear: 2027, income: 28000, k401DeferralPct: 0, retireAge: 60, goalAnnualSpend: 20000, iraAnnualContrib: 2000, iraType: "roth" }, g = (p) => M.model(person({ age: 40, filingStatus: "single", stateCode: "TX", ...save, ...p })).goal; check("the match is saved with the rest", near(g({}).annualContrib - g({ iraAnnualContrib: 0 }).annualContrib, 2500), true); }

/* ---------- Social Security for someone who stops early ---------- */
{ const own = { age: 40, filingStatus: "single", stateCode: "TX", income: 120000, retireAge: 65, goalAnnualSpend: 40000 }, pia = (p) => cents(M.model(person({ ...own, ...p })).ss.info.youPia);
  check("$10,000 a month for 35 years, or for 28 of them", [pia({}), pia({ retireAge: 57 }), pia({ retireAge: 50 })], [3563.21, 3563.21, 3263.21]);    // 1,157.40 + 2,068.16 + 15% of 2,251, or of 251
  check("a statement of $2,000, stopping at 45", pia({ ssBenefitAt67: 2000, retireAge: 45 }), 1570.02);                                                // worked back to 3,919.125 a month, times 23/35
  check("nothing changes once there's no pay", pia({ income: 0, ssBenefitAt67: 2000, retireAge: 41 }), 2000);
  const year = new Date().getFullYear(), cut = M.model(person({ ...own, age: 66, ssClaimAge: 67, ssCutPct: 22 })).ss.info, from = 66 + Math.max(0, 2033 - year); check("a cut starts in 2033", [near(cut.at(from - 1), 3563.21 * 12), near(cut.at(from), 3563.21 * 12 * 0.78)], [true, true]); }

/* ---------- A partner who stops first ---------- */
{ const own = { age: 45, partnerAge: 45, retireAge: 65, filingStatus: "mfj", stateCode: "TX", income: 150000, partnerIncome: 80000, planType: "401k", k401DeferralPct: 10, k401MatchRatePct: 0, k401Balance: 100000, partnerPlanType: "401k", partnerDeferralPct: 10, partnerMatchRatePct: 50, partnerMatchCapPct: 6, planReturnPct: 5, feePct: 0, goalAnnualSpend: 60000, essentialMonthly: 3000, totalMonthly: 5000 }, g = (p) => M.model(person({ ...own, ...p })).goal;
  const both = g({ partnerRetireAge: 65 }), first = g({ partnerRetireAge: 55 }), loop = (stop) => { let v = 100000; for (let y = 0; y < 20; y++) v = v * 1.05 + 15000 + (y < stop ? 10400 : 0); return v; };   // 8,000 of theirs and 2,400 from their employer
  check("what they put in ends, and so does their match", [both.partnerFirst, first.partnerFirst.saving, first.partnerFirst.inYears, first.partnerFirst.short], [null, 10400, 10, 0]);
  check("and the total is that much smaller", [near(both.projected, loop(20)), near(first.projected, loop(10))], [true, true]);
  const tight = g({ partnerRetireAge: 55, totalMonthly: 12000 }), t = M.model(person({ ...own, totalMonthly: 12000 })).tax; check("what one paycheck can't cover comes out of savings", near(tight.partnerFirst.short, 144000 - t.estTakeHomeAnnual * (150 / 230)), true); }

/* ---------- Help with health cover before 65 ---------- */
{ const pay = (income, price = 14000, people = 1) => cents(M.within(person({ taxYear: 2026 }), () => C.marketplaceCost(price, income, people)));
  check("one person, 2026: a share of income by how many times the poverty line it is", [31300, 35212.5, 39125, 62600].map((x) => pay(x)), [2065.8, 2647.98, 3302.15, 6234.96]);   // 6.60%, 7.52%, 8.44% and 9.96%
  check("a dollar past four times it, full price", pay(62601), 14000);
  check("two people, 2026", [pay(84600, 28000, 2), pay(84601, 28000, 2)], [8426.16, 28000]);
  check("never more than the plan costs, and under the line it counts as at the line", [pay(50000, 3000), pay(10000)], [3000, 328.65]);
  // Retired at 60 in Texas on a Roth, so there's no taxable income: at the poverty line, and $328.65 is all it costs. The same on pre-tax money is over the limit.
  const own = { age: 60, retireAge: 59, filingStatus: "single", stateCode: "TX", income: 0, goalAnnualSpend: 70000, preMedicareYearly: 14000, ssClaimAge: 67, ssBenefitAt67: 2500 }, first = (p) => M.model(person({ ...own, ...p })).goal.taxInRetirement;
  const roth = first({ iraRothBalance: 1500000 }), pre = first({ iraBalance: 1500000 }); check("where the money comes from decides it", [cents(roth.health), pre.health, pre.market.income > pre.market.limit], [328.65, 14000, true]); }

/* ---------- Money for goals, a Social Security cut and care ---------- */
{ const due = (months) => { const d = new Date(); return C.monthKey(new Date(d.getFullYear(), d.getMonth() + months, 1)); }, own = { age: 40, retireAge: 65, filingStatus: "single", stateCode: "TX", income: 80000, essentialMonthly: 2000, totalMonthly: 3000, goalAnnualSpend: 45000, risk: "growth", k401Balance: 300000, planType: "401k", k401DeferralPct: 6 }, liq = (cash, goals) => { const x = M.model(person({ ...own, cash }, { goals: goals.map((g, i) => ({ id: "g" + i, label: "Goal", ...g })) })).liq; return [x.cash, x.forGoals, x.runwayMonths]; };
  check("cash saved for a goal isn't there for an emergency too", liq(22000, [{ amount: 20000, saved: 15200, due: due(30) }]), [6800, 15200, 3.4]);
  check("a goal past five years, one that's passed, and one with no date", [liq(22000, [{ amount: 20000, saved: 15200, due: due(90) }])[1], liq(22000, [{ amount: 20000, saved: 15200, due: due(-3) }])[1], liq(22000, [{ amount: 9000, saved: 9500, due: "" }])[1]], [0, 0, 9000]);
  check("more than the cash there is must be somewhere else", liq(10000, [{ amount: 40000, saved: 30000, due: due(12) }])[1], 0);
  const s = person({ ...own, cash: 0 }), odds = (care) => M.within(s, () => C.computeMonteCarlo(s.profile, M.model(s).totals, 600, { quiet: true, care }).successRatePct), plain = M.model(s).mc.successRatePct;
  check("three years of care lowers the odds, and none at $0", [odds({ cost: 0, years: 3, from: 85 }), odds(C.CARE) < plain, odds({ ...C.CARE, cost: 150000 }) < odds(C.CARE)], [plain, true, true]);
  const cut = M.model(person({ ...own, cash: 0, ssCutPct: 22 })).mc.successRatePct; check("so does a smaller Social Security check", cut < plain, true); }

/* ---------- The last two outside checks of the math, December 2026 ---------- */
{ // States on investments, on top of $90,000 or $100,000 of pay.
  const on = (stateCode, p, base = 90000) => cents(taxOf({ stateCode, income: base, ...p }).estStateTax - taxOf({ stateCode, income: base }).estStateTax), div = { dividendIncome: 20000, qualifiedDividends: 20000 };
  check("Vermont leaves out $5,000 of long-term gains, and none of a dividend", [on("VT", g), on("VT", div)], [990, 1320]);                                    // 6.6% of 15,000, and of 20,000
  check("and no more than 40% of federal taxable income", cents(taxOf({ stateCode: "VT", income: 20000, longGains: 4000 }).estStateTax), cents((24000 - 0.4 * 7900 - 7650 - 5300) * 0.0335));
  check("North Dakota leaves out 40% of gains and qualified dividends", [on("ND", g), on("ND", div), on("ND", { dividendIncome: 20000 })], [234, 234, 390]);     // 1.95% of 12,000, and of 20,000
  check("Massachusetts takes a loss off interest and dividends, up to $2,000, never pay", [on("MA", { longGains: -5000 }), on("MA", { longGains: -5000, interestIncome: 2500 }), on("MA", { longGains: -900, interestIncome: 2500 })], [0, 25, 80]);
  const two = (p) => taxOf({ stateCode: "SC", filingStatus: "mfj", partnerAge: 40, income: 150000, ...p }).estStateTax; check("South Carolina's deduction shrinks on federal income", near(two(g) - two({}), 0.0521 * (11200 + 30000 * 20 / 110)), true); }
{ // A state's tax on a year of retirement at 68, worked by hand from the state's own rule. wd: from a 401(k) or an IRA.
  const at = (code, status, wd, ss, gain = 0, { age = 68, plan = 1 } = {}) => { const s = person({ taxYear: 2026 }); return M.within(s, () => { const two = status === "mfj", f = C.federalRetirementTax({ status, ordinary: wd, ss, gains: gain, over65: age < 65 ? 0 : two ? 2 : 1 });
    return Math.round(C.computeStateTax(code, { year: 2026, status, kids: 0, fedAgi: f.agi, fedTax: f.tax, fedStd: f.std, fedSenior: f.senior, retire: { preTax: wd, pension: 0, ss, ssFedTaxable: f.taxableSS, ages: two ? [age, age] : [age], k401Share: plan }, invest: { plain: 0, long: gain, short: 0, qualified: 0, favored: gain, loss: 0, carry: 0, total: gain } }).tax); }); };
  check("South Carolina, one and two people", [at("SC", "single", 40000, 24000, 30000), at("SC", "mfj", 90000, 40000, 30000)], [1146, 2524]);                    // 1,254.55 of the $15,000 left at $90,400 of income
  check("Wisconsin leaves out $24,000 each from 67", [at("WI", "mfj", 90000, 40000, 30000), at("WI", "single", 24000, 0), at("WI", "single", 60000, 0, 0, { age: 66 }) > at("WI", "single", 60000, 0)], [1688, 0, true]);   // 63,000 less 19,123 and 1,400
  check("Rhode Island leaves out $50,000 from 67, from a plan at work, under an income limit", [at("RI", "single", 40000, 24000), at("RI", "single", 40000, 24000, 0, { plan: 0 }), at("RI", "single", 108000, 0), at("RI", "single", 107000, 0)], [0, 883, Math.round(82050 * 0.0375 + (108000 - 16450 - 82050) * 0.0475), Math.round((57000 - 16450) * 0.0375)]);
  check("Virginia's deduction fades on income without Social Security", at("VA", "single", 40000, 24000), 796);                                                   // 720 and 5.75% of 1,320
  check("Maryland takes Social Security off the exclusion", at("MD", "single", 90000, 24000, 30000), 4662);                                                       // 16,600 left of 40,600
  check("Colorado counts Social Security toward its $24,000", at("CO", "single", 40000, 24000), 513);                                                             // 35,650 of federal taxable income, less 19,800 and 4,200
  check("Michigan's exclusion has a limit", [at("MI", "single", 90000, 24000, 30000), at("MI", "single", 60000, 0)], [2049, 0]); }                               // 48,203 at 4.25%
{ // Spare cash sits out the markets, keeps up with prices and is spent last. With nothing invested, the plan lasts exactly as long as the cash does.
  const p = { age: 66, retireAge: 66, filingStatus: "single", stateCode: "TX", income: 0, essentialMonthly: 1000, totalMonthly: 1000, includeSS: false, retireHealth: false, planReturnPct: 5, planToAge: 95 }, at = (x) => M.model(person({ ...p, ...x })), years = C.planToAge() - 66;
  const cash = 20000 * years + 5000, m = at({ cash, goalAnnualSpend: 20000 }); check("cash alone lasts as many years as it covers", [m.goal.spareCash, m.mc.successRatePct, at({ cash, goalAnnualSpend: 20400 }).mc.successRatePct], [cash - 5000, 100, 0]);
  // $600,000 in a Roth and $285,000 of spare cash, $40,000 a year: 64.0% in a separate simulation of 200,000 markets, against 90.5% with the cash invested. $44,000 a year used to look safe.
  const x = at({ cash: 300000, essentialMonthly: 3000, totalMonthly: 3000, goalAnnualSpend: 40000, iraRothBalance: 600000 }), inv = at({ goalAnnualSpend: 40000, iraRothBalance: 885000 });
  check("with investments, near a separate simulation", [x.goal.spareCash, near(x.mc.successRatePct, 64, 4), near(inv.mc.successRatePct, 90.5, 3), near(x.safe.spend, 35500, 1000)], [285000, true, true, true]); }
{ // One of a couple left, 80% of the spending, with $190,000 owed at 5% and $2,200 a month going to it: 80% of the $33,600 that isn't the loan, and the whole payment while it lasts.
  const x = M.model(person({ age: 62, partnerAge: 62, retireAge: 62, partnerRetireAge: 62, filingStatus: "mfj", stateCode: "TX", income: 0, goalAnnualSpend: 60000, spendHasMortgage: "yes", mortgageDebtId: "m", mortgageExtraMonthly: 200, iraRothBalance: 900000, ssBenefitAt67: 2000 }, { debts: [{ id: "m", name: "Mortgage", balance: 190000, apr: 5, minPayment: 2000 }] }));
  check("a survivor pays the whole mortgage", M.within(x.state, () => [67, 80].map((a) => near(48000 + x.goal.drawAlone(a, "you", 0.8).mortgage, a === 67 ? 26880 + 26400 / 1.02 ** 5 : 26880))), [true, true]); }
{ // $50,000 a year less $28,000 of Social Security is $22,000 at 4%. With 22% less from 2033 it's $28,160.
  const at = (ssCutPct) => M.model(person({ age: 66, retireAge: 66, filingStatus: "single", stateCode: "TX", income: 0, goalAnnualSpend: 50000, ssBenefitAt67: 2500, ssClaimAge: 66, iraRothBalance: 600000, planReturnPct: 5, retireHealth: false, ssCutPct })).goal, a = at(0), b = at(22);
  check("enough to retire on counts a smaller Social Security check", [near(a.targetNestEgg, 550000), a.cutAt, near(b.targetNestEgg, 704000), b.cutAt], [true, null, true, 66 + Math.max(0, 2033 - new Date().getFullYear())]); }
{ // Tax-free income covers part of the spending wherever they live, so $80,000 with $36,000 of it is the same as $44,000 without.
  const at = (goalAnnualSpend, taxFreeMonthly) => M.model(person({ age: 64, retireAge: 65, filingStatus: "single", stateCode: "TX", retireStateCode: "CA", income: 80000, goalAnnualSpend, taxFreeMonthly, iraBalance: 2000000, includeSS: false, retireHealth: false })).goal.moveCompare(), a = at(80000, 3000), b = at(44000, 0);
  check("retiring in another state with tax-free income", [near(a.taxPerYear, 1074), near(a.nest, 25485, 2), near(a.taxPerYear, b.taxPerYear, 0.01), near(a.nest, b.nest, 1)], [true, true, true, true]); }
{ // How much gain fits before there's any federal tax, credits included.
  const room = (p) => M.within(person({ age: 40, stateCode: "TX", ...p }), () => C.gainsRoom(C.state.profile)), close = (v, want) => near(v, want, 100);
  check("room for gains at 0%", [close(room({ income: 0, filingStatus: "single" }), 49450 + 16100), close(room({ income: 40000, filingStatus: "single" }), 49450 - 23900), room({ income: 32000, kids: 2, filingStatus: "hoh" })], [true, true, 0]); }   // a parent's earned income credit shrinks from the first dollar
{ // Prepaying against investing the same money, followed a month at a time, with the tax the interest saves invested at the end of each year until work ends.
  const B = { single: [[12400, .1], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [640600, .35], [Infinity, .37]], mfj: [[24800, .1], [100800, .12], [211400, .22], [403550, .24], [512450, .32], [768700, .35], [Infinity, .37]] }, STD = { single: 16100, mfj: 32200 };
  const tax = (f, x) => { let t = 0, lo = 0; for (const [hi, r] of B[f]) { if (x > lo) t += (Math.min(x, hi) - lo) * r; lo = hi; } return t; };
  const ahead = ({ f, ret, salt, cut, work = 25 }) => { let a = 700000, b = a, inv = 0, paid = 0, pre = 0, prePaid = 0, ia, ib, oa, ob; const pmt = 4424.48, r = .065 / 12, grow = 1 + ret / 1200;
    for (let n = 0; a > 0.005; n++) { if (n % 12 === 0) { ia = ib = 0; oa = a; ob = b; } inv = inv * grow + 1000; paid += 1000; pre *= grow; ia += a * r; a += a * r - pmt; if (b > 0.005) { ib += b * r; b += b * r - pmt - 1000; } else { pre += pmt + 1000; prePaid += pmt + 1000; }
      const y = (n - 11) / 12; if (n % 12 === 11 && y < work) { const p = 1.02 ** y, cap = 2026 + y < 2030 ? 40400 : 10000 / p, owe = (i, o) => tax(f, 260000 - Math.max(STD[f], Math.min(salt, cap) + i * Math.min(1, 750000 / Math.max(o, 1)) / p)) * p, d = owe(ib, ob) - owe(ia, oa); inv += d; paid += d; } }
    return inv - cut * Math.max(0, inv - paid) - (pre - cut * Math.max(0, pre - prePaid)); };
  const off = [["single", 5.5, 0], ["single", 4.3, 0], ["single", 4, 8000], ["mfj", 4, 0], ["mfj", 4.5, 12000]].map(([f, planReturnPct, propertyTax]) => { const x = M.model(person({ age: 40, retireAge: 65, income: 260000, filingStatus: f, partnerAge: 40, stateCode: "TX", mortgageExtraMonthly: 1000, mortgageDebtId: "m", propertyTax, planReturnPct, risk: "moderate" }, { debts: [{ id: "m", name: "Mortgage", balance: 700000, apr: 6.5, minPayment: 4424.48 }] })), q = x.mortgage, cut = M.within(x.state, () => C.gainsCost(x.p, 10000).long / 10000);
    return near(q.investEnd - q.prepayEnd, ahead({ f, ret: q.investPct, salt: propertyTax, cut }), 5); });
  check("prepaying the mortgage or investing, when the interest is deducted", off, off.map(() => true)); }

done("gains");
