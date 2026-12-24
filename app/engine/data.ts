/* Cairn: IRS 2026/2027 tables, saved state, persistence and formatters.
   Sources, checked Dec 16, 2026:
   2026: IRS IR-2025-103 and Rev. Proc. 2025-32 (brackets, standard deduction, $2,200 child tax credit with
         $1,700 refundable, extra deduction at 65), IRS "401(k) limit increases to $24,500 for
         2026" (Nov 2025), IRS 2026 HSA limits, SSA wage base $184,500 and bend points $1,286/$7,749.
   2027: IRS IR-2026-133 and Rev. Proc. 2026-35 (Nov 5, 2026: brackets, standard deduction, child tax credit,
         extra deduction at 65), IR-2026-136 and Notice 2026-66 (Nov 12, 2026: 401(k), IRA, Roth phase-outs,
         415(c), Roth catch-up wage threshold), Rev. Proc. 2026-24 (HSA), SSA Oct 14, 2026 (wage base $192,300)
         and SSA bend points ($1,340/$8,077). */
import type { PlanType, CollegeKid, Profile, State, Irs, Loose, Cairn } from "./types";
import { storageKey } from "./oldname";
(function () {
  "use strict";

  const C = (window.Cairn = window.Cairn || {} as Cairn);
  C.STORAGE_KEY = storageKey();

  const IRS_BY_YEAR: Record<2026 | 2027, Irs> = {
    2026: {
      year: 2026,
      k401LimitUnder50: 24500,
      k401TotalLimit: 72000,
      k401CatchUp50: 8000,
      k401CatchUp60to63: 11250,
      // SIMPLE IRA and SIMPLE 401(k) (IR-2025-111). Some small-employer plans allow $18,100; Cairn uses the usual limit.
      simpleLimit: 17000, simpleCatchUp50: 4000, simpleCatchUp60to63: 5250,
      rothCatchUpWageThreshold: 150000,
      // Long-term gains and qualified dividends: taxed at 0% up to the first amount of taxable income, 15% up to the second,
      // then 20% (Rev. Proc. 2025-32, section 4.03)
      ltcg: { single: [49450, 545500], mfj: [98900, 613700], hoh: [66200, 579600], mfs: [49450, 306850] },
      iraLimitUnder50: 7500,
      iraCatchUp50: 1100,
      hsaIndividual: 4400,
      hsaFamily: 8750,
      hsaCatchUp55: 1000,
      ssWageBase: 184500,
      salt: { cap: 40400, from: 505000 },   // the most state and local tax that can be itemized, and the income where that starts to shrink (IRC 164(b)(7))
      ssBend: [1286, 7749],
      // Saver's Credit: 50%, 20% or 10% of the first $2,000 each person puts in, up to these incomes (Notice 2025-67)
      saver: { credit: { single: [24250, 26250, 40250], mfj: [48500, 52500, 80500], hoh: [36375, 39375, 60375], mfs: [24250, 26250, 40250] } },
      // Marketplace health cover: the poverty line for one person and each one more (2025 HHS guidelines), and the share of income you pay (Rev. Proc. 2025-25)
      marketplace: { poverty: [15650, 5500], pays: [[1.33, 2.10, 2.10], [1.5, 3.14, 4.19], [2, 4.19, 6.60], [2.5, 6.60, 8.44], [3, 8.44, 9.96], [4, 9.96, 9.96]] },
      ctc: 2200,
      ctcRefundable: 1700,
      addlStd65: { unmarried: 2050, married: 1650 },
      stdDeduction: { single: 16100, mfj: 32200, hoh: 24150, mfs: 16100 },
      rothPhaseOut: {
        single: [153000, 168000],
        hoh: [153000, 168000],
        mfj: [242000, 252000],
        mfs: [0, 10000]          // set by law, not indexed (IRS Pub. 590-A)
      },
      // Qualified business income deduction thresholds (Rev. Proc. 2025-32, section 199A)
      qbiThreshold: { single: 201750, hoh: 201750, mfj: 403500, mfs: 201775 },
      // The phase-in range above the threshold ($75,000, $150,000 joint, from 2026) and the minimum
      // deduction of $400 when qualified business income is $1,000 or more (section 199A(i), Rev. Proc. 2025-32)
      qbiRange: { single: 75000, hoh: 75000, mfj: 150000, mfs: 75000 },
      qbiMin: { amount: 400, minQbi: 1000 },
      // Plan pay counted for contributions, section 401(a)(17) (IRS Notice 2025-67)
      compLimit: 360000,
      // Earned income credit by 0, 1, 2 and 3+ qualifying children (Rev. Proc. 2025-32)
      eitc: {
        earnedAmount: [8680, 13020, 18290, 18290],
        max: [664, 4427, 7316, 8231],
        start: [10860, 23890, 23890, 23890],
        startMfj: [18140, 31160, 31160, 31160],
        rateIn: [0.0765, 0.34, 0.40, 0.45],
        rateOut: [0.0765, 0.1598, 0.2106, 0.2106],
        investLimit: 12200
      },
      // Traditional IRA deduction when covered by a workplace plan (IR-2025-111, Nov 13 2025)
      iraDeductPhaseOut: { single: [81000, 91000], mfj: [129000, 149000], spouseCovered: [242000, 252000], mfs: [0, 10000] },
      brackets: {
        single: [
          [12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24],
          [256225, 0.32], [640600, 0.35], [Infinity, 0.37]
        ],
        mfj: [
          [24800, 0.10], [100800, 0.12], [211400, 0.22], [403550, 0.24],
          [512450, 0.32], [768700, 0.35], [Infinity, 0.37]
        ],
        hoh: [
          [17700, 0.10], [67450, 0.12], [105700, 0.22], [201750, 0.24],
          [256200, 0.32], [640600, 0.35], [Infinity, 0.37]
        ],
        // Married filing separately, half the joint thresholds (Rev. Proc. 2025-32)
        mfs: [
          [12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24],
          [256225, 0.32], [384350, 0.35], [Infinity, 0.37]
        ]
      }
    },
    2027: {
      year: 2027,
      k401LimitUnder50: 25500,
      k401TotalLimit: 75000,
      k401CatchUp50: 8500,
      k401CatchUp60to63: 11750,
      // SIMPLE limits for 2027 (IRS, Nov 2026; Notice 2026-66). Some small-employer plans allow $19,100.
      simpleLimit: 17500, simpleCatchUp50: 4000, simpleCatchUp60to63: 5250,
      rothCatchUpWageThreshold: 155000,
      ltcg: { single: [51050, 563200], mfj: [102100, 633600], hoh: [68350, 598400], mfs: [51050, 316800] },   // Rev. Proc. 2026-35, section 3.03
      iraLimitUnder50: 7500,
      iraCatchUp50: 1100,
      hsaIndividual: 4500,
      hsaFamily: 9000,
      hsaCatchUp55: 1000,
      ssWageBase: 192300,
      salt: { cap: 40804, from: 510050 },   // each 1% up on 2026
      ssBend: [1340, 8077],
      // Saver's Match, which replaces the credit from 2027: half of the first $2,000 each person puts in, fading out over these incomes (IRC 6433, Notice 2026-48)
      saver: { match: { single: [20500, 35500], mfj: [41000, 71000], hoh: [30750, 53250], mfs: [20500, 35500] } },
      marketplace: { poverty: [15960, 5680], pays: [[1.33, 2.15, 2.15], [1.5, 3.23, 4.30], [2, 4.30, 6.78], [2.5, 6.78, 8.66], [3, 8.66, 10.22], [4, 10.22, 10.22]] },   // 2026 guidelines, Rev. Proc. 2026-26
      ctc: 2300,
      ctcRefundable: 1800,
      addlStd65: { unmarried: 2100, married: 1700 },
      stdDeduction: { single: 16600, mfj: 33200, hoh: 24925, mfs: 16600 },
      rothPhaseOut: {
        single: [158000, 173000],
        hoh: [158000, 173000],
        mfj: [250000, 260000],
        mfs: [0, 10000]
      },
      qbiThreshold: { single: 208300, hoh: 208300, mfj: 416600, mfs: 208325 },   // Rev. Proc. 2026-35, section 3.28
      qbiRange: { single: 75000, hoh: 75000, mfj: 150000, mfs: 75000 },
      qbiMin: { amount: 415, minQbi: 1030 },
      compLimit: 375000,                                                          // Notice 2026-66
      eitc: {                                                                     // Rev. Proc. 2026-35
        earnedAmount: [8960, 13450, 18880, 18880],
        max: [685, 4573, 7552, 8496],
        start: [11210, 24660, 24660, 24660],
        startMfj: [18730, 32170, 32170, 32170],
        rateIn: [0.0765, 0.34, 0.40, 0.45],
        rateOut: [0.0765, 0.1598, 0.2106, 0.2106],
        investLimit: 12600
      },
      // Traditional IRA deduction when covered by a workplace plan (IR-2026-136, Nov 12 2026)
      iraDeductPhaseOut: { single: [83000, 93000], mfj: [133000, 153000], spouseCovered: [250000, 260000], mfs: [0, 10000] },
      brackets: {
        single: [
          [12800, 0.10], [52025, 0.12], [109125, 0.22], [208325, 0.24],
          [264550, 0.32], [661375, 0.35], [Infinity, 0.37]
        ],
        mfj: [
          [25600, 0.10], [104050, 0.12], [218250, 0.22], [416650, 0.24],
          [529100, 0.32], [793650, 0.35], [Infinity, 0.37]
        ],
        hoh: [
          [18250, 0.10], [69650, 0.12], [109100, 0.22], [208300, 0.24],
          [264550, 0.32], [661350, 0.35], [Infinity, 0.37]
        ],
        mfs: [
          [12800, 0.10], [52025, 0.12], [109125, 0.22], [208325, 0.24],
          [264550, 0.32], [396825, 0.35], [Infinity, 0.37]
        ]
      }
    }
  };
  /* The temporary deduction for people 65 and older (section 151(f), added by Public Law 119-21 for
     2025 through 2028; IRS Publication 6142): $6,000 for each person 65 or older,
     each $6,000 reduced by 6% of modified AGI over $75,000 ($150,000 joint). Not for married filing
     separately. Taken whether or not you itemize. The dollar amounts aren't indexed. */
  const SENIOR_DEDUCTION = { amount: 6000, start: { single: 75000, mfj: 150000 }, rate: 0.06, lastYear: 2028 };
  /* Net investment income tax (IRS Topic 559): 3.8% of investment income, or of income above these amounts if that's less.
     They're set by law and don't rise with prices. */
  const NIIT = { rate: 0.038, start: { single: 200000, hoh: 200000, mfj: 250000, mfs: 125000 } };
  // How much of a net loss from selling comes off other income in a year (IRS Topic 409). The rest carries to later years.
  const CAPITAL_LOSS_MAX = { single: 3000, hoh: 3000, mfj: 3000, mfs: 1500 };
  // The extra tax on money taken out of a retirement account before 59 1/2 (IRS Topics 557 and 558).
  const EARLY_PENALTY = 0.10;
  /* Inflation used to turn fixed-dollar tax amounts (Social Security's taxation thresholds and the senior
     deduction, which aren't indexed, and the net investment income tax's start) into today's dollars for future years. 2% is the Federal Reserve's goal
     and matches the mortgage comparison. */
  const INFLATION_PCT = 2;
  // Default 3-month Treasury yield, mid-December 2026 (FRED TB3MS averaged 4.12% in November 2026 on a
  // discount basis; daily par yields were about 4.3% to 4.4%). The person can change it in Settings.
  const DEFAULT_TBILL_YIELD_PCT = 4.37;

  /* Medicare Part B for 2026 (CMS fact sheet, November 14, 2025). Standard premium $202.90 a month;
     IRMAA rows are [single MAGI up to, joint MAGI up to, surcharge a month]. MAGI is from two years earlier. */
  const MEDICARE = {
    partB: 202.90,
    irmaa: [[109000, 218000, 0], [137000, 274000, 81.20], [171000, 342000, 202.90], [205000, 410000, 324.60], [499999.99, 749999.99, 446.30], [Infinity, Infinity, 487.00]],
    // Married, lived together, filing separately: [MAGI up to, surcharge a month]
    irmaaMfs: [[109000, 0], [390999.99, 446.30], [Infinity, 487.00]],
    source: "CMS, 2026 Medicare Parts A and B premiums and deductibles (November 14, 2025)"
  };
  /* KFF (February 26, 2026): before subsidies, the average 2026 benchmark silver plan costs a 60-year-old
     $15,914 a year. Marketplace help stops above 400% of poverty, $62,600 for one person in 2026. */
  /* College Board, Trends in College Pricing 2026-27: average published tuition and fees a year. */
  const COLLEGE: Cairn["COLLEGE"] = {
    costs: { public_in: 12290, public_out: 32730, private: 46350 },
    names: { public_in: "Public, in-state", public_out: "Public, out-of-state", private: "Private nonprofit" },
    source: "College Board, Trends in College Pricing 2026-27"
  };
  const PRE65_REF = { silver60: 15914, source: "KFF, loss of enhanced premium tax credits and older adults (February 26, 2026)" };

  // IRS Uniform Lifetime Table III (Pub 590-B, effective 2022-2026+ RMDs)
  const IRS_TABLE_III = {
    72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1,
    80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4,
    88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9,
    96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4
  };


  // Lightweight reference hints for popular ETFs & benchmarks only (NOT a ticker restriction —
  // any stock, ETF, mutual fund, ADR, index, or crypto ticker can be searched and added live).
  const POPULAR_META: Cairn["POPULAR_META"] = {
    VOO:  { name: "Vanguard S&P 500 ETF", type: "ETF", assetClass: "us" },
    VTI:  { name: "Vanguard Total Stock Market ETF", type: "ETF", assetClass: "us" },
    SPY:  { name: "SPDR S&P 500 ETF Trust", type: "ETF", assetClass: "us" },
    QQQ:  { name: "Invesco QQQ Trust", type: "ETF", assetClass: "us" },
    QQQM: { name: "Invesco NASDAQ 100 ETF", type: "ETF", assetClass: "us" },
    SCHD: { name: "Schwab U.S. Dividend Equity ETF", type: "ETF", assetClass: "us" },
    VXUS: { name: "Vanguard Total International Stock ETF", type: "ETF", assetClass: "intl" },
    IXUS: { name: "iShares Core MSCI Total International Stock ETF", type: "ETF", assetClass: "intl" },
    VEA:  { name: "Vanguard FTSE Developed Markets ETF", type: "ETF", assetClass: "intl" },
    VWO:  { name: "Vanguard FTSE Emerging Markets ETF", type: "ETF", assetClass: "intl" },
    VT:   { name: "Vanguard Total World Stock ETF", type: "ETF", assetClass: "world" },
    BND:  { name: "Vanguard Total Bond Market ETF", type: "ETF", assetClass: "bond" },
    AGG:  { name: "iShares Core U.S. Aggregate Bond ETF", type: "ETF", assetClass: "bond" },
    SGOV: { name: "iShares 0-3 Month Treasury Bond ETF", type: "ETF", assetClass: "cash" },
    BIL:  { name: "SPDR Bloomberg 1-3 Month T-Bill ETF", type: "ETF", assetClass: "cash" },
    VBIL: { name: "Vanguard 0-3 Month Treasury Bill ETF", type: "ETF", assetClass: "cash" },
    FXAIX:{ name: "Fidelity 500 Index Fund", type: "Mutual Fund", assetClass: "us" },
    FSKAX:{ name: "Fidelity Total Market Index Fund", type: "Mutual Fund", assetClass: "us" },
    FTIHX:{ name: "Fidelity Total International Index Fund", type: "Mutual Fund", assetClass: "intl" },
    FXNAX:{ name: "Fidelity U.S. Bond Index Fund", type: "Mutual Fund", assetClass: "bond" },
    // Core index funds people find in 401(k) plans, so a typed name or ticker is suggested and placed offline.
    // Names and tickers from the SEC EDGAR series and class lists of each trust (VIIIX, VINIX: Vanguard's fund pages), Dec 2026.
    VFIAX:{ name: "Vanguard 500 Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "us" },
    VFFSX:{ name: "Vanguard 500 Index Fund Institutional Select Shares", type: "Mutual Fund", assetClass: "us" },
    VIIIX:{ name: "Vanguard Institutional Index Fund Institutional Plus Shares", type: "Mutual Fund", assetClass: "us" },
    VINIX:{ name: "Vanguard Institutional Index Fund Institutional Shares", type: "Mutual Fund", assetClass: "us" },
    VTSAX:{ name: "Vanguard Total Stock Market Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "us" },
    VITSX:{ name: "Vanguard Total Stock Market Index Fund Institutional Shares", type: "Mutual Fund", assetClass: "us" },
    VSMPX:{ name: "Vanguard Total Stock Market Index Fund Institutional Plus Shares", type: "Mutual Fund", assetClass: "us" },
    VEXAX:{ name: "Vanguard Extended Market Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "us" },
    VIEIX:{ name: "Vanguard Extended Market Index Fund Institutional Shares", type: "Mutual Fund", assetClass: "us" },
    VIMAX:{ name: "Vanguard Mid-Cap Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "us" },
    VSMAX:{ name: "Vanguard Small-Cap Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "us" },
    VTIAX:{ name: "Vanguard Total International Stock Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "intl" },
    VTSNX:{ name: "Vanguard Total International Stock Index Fund Institutional Shares", type: "Mutual Fund", assetClass: "intl" },
    VTPSX:{ name: "Vanguard Total International Stock Index Fund Institutional Plus Shares", type: "Mutual Fund", assetClass: "intl" },
    VGTSX:{ name: "Vanguard Total International Stock Index Fund Investor Shares", type: "Mutual Fund", assetClass: "intl" },
    VTMGX:{ name: "Vanguard Developed Markets Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "intl" },
    VEMAX:{ name: "Vanguard Emerging Markets Stock Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "intl" },
    VBTLX:{ name: "Vanguard Total Bond Market Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "bond" },
    VBTIX:{ name: "Vanguard Total Bond Market Index Fund Institutional Shares", type: "Mutual Fund", assetClass: "bond" },
    VBMPX:{ name: "Vanguard Total Bond Market Index Fund Institutional Plus Shares", type: "Mutual Fund", assetClass: "bond" },
    VBMFX:{ name: "Vanguard Total Bond Market Index Fund Investor Shares", type: "Mutual Fund", assetClass: "bond" },
    VTABX:{ name: "Vanguard Total International Bond Index Fund Admiral Shares", type: "Mutual Fund", assetClass: "bond" },
    VAIPX:{ name: "Vanguard Inflation-Protected Securities Fund Admiral Shares", type: "Mutual Fund", assetClass: "bond" },
    FZROX:{ name: "Fidelity ZERO Total Market Index Fund", type: "Mutual Fund", assetClass: "us" },
    FNILX:{ name: "Fidelity ZERO Large Cap Index Fund", type: "Mutual Fund", assetClass: "us" },
    FSMAX:{ name: "Fidelity Extended Market Index Fund", type: "Mutual Fund", assetClass: "us" },
    FSMDX:{ name: "Fidelity Mid Cap Index Fund", type: "Mutual Fund", assetClass: "us" },
    FSSNX:{ name: "Fidelity Small Cap Index Fund", type: "Mutual Fund", assetClass: "us" },
    FSPSX:{ name: "Fidelity International Index Fund", type: "Mutual Fund", assetClass: "intl" },
    FSGGX:{ name: "Fidelity Global ex U.S. Index Fund", type: "Mutual Fund", assetClass: "intl" },
    FZILX:{ name: "Fidelity ZERO International Index Fund", type: "Mutual Fund", assetClass: "intl" },
    FPADX:{ name: "Fidelity Emerging Markets Index Fund", type: "Mutual Fund", assetClass: "intl" },
    FIPDX:{ name: "Fidelity Inflation-Protected Bond Index Fund", type: "Mutual Fund", assetClass: "bond" },
    FUAMX:{ name: "Fidelity Intermediate Treasury Bond Index Fund", type: "Mutual Fund", assetClass: "bond" },
    SPAXX:{ name: "Fidelity Government Money Market Fund", type: "Mutual Fund", assetClass: "cash" },
    SWPPX:{ name: "Schwab S&P 500 Index Fund", type: "Mutual Fund", assetClass: "us" },
    SWTSX:{ name: "Schwab Total Stock Market Index Fund", type: "Mutual Fund", assetClass: "us" },
    SWISX:{ name: "Schwab International Index Fund", type: "Mutual Fund", assetClass: "intl" },
    SWAGX:{ name: "Schwab U.S. Aggregate Bond Index Fund", type: "Mutual Fund", assetClass: "bond" },
    SWVXX:{ name: "Schwab Value Advantage Money Fund", type: "Mutual Fund", assetClass: "cash" },
    SCHB:  { name: "Schwab U.S. Broad Market ETF", type: "ETF", assetClass: "us" },
    SCHX:  { name: "Schwab U.S. Large-Cap ETF", type: "ETF", assetClass: "us" },
    SCHF:  { name: "Schwab International Equity ETF", type: "ETF", assetClass: "intl" },
    SCHZ:  { name: "Schwab U.S. Aggregate Bond ETF", type: "ETF", assetClass: "bond" }
  };

  function defaultActiveAccounts() {
    return {
      cash: true,
      k401: true,
      brokerage: true,
      ira: false,
      hsa: false,
      debts: false,
      kids529: false,
      // Situations from setup's "what applies" step; they decide which pages the simple view shows.
      protect: false,       // someone besides you relies on your income
      goals: false,         // saving for something besides retirement
      otherIncome: false    // VA disability, a pension or other income besides pay
    };
  }

  function defaultState(): State {
    return {
      onboarded: false,
      isDemo: false,
      theme: "system",
      livePrices: false,
      profile: {
        name: "",
        filingStatus: "single",
        age: 32,
        retireAge: 62,
        risk: "moderate",
        activeAccounts: defaultActiveAccounts(),
        company: "",
        income: 95000,
        cash: 18500,
        essentialMonthly: 3400,
        totalMonthly: 4600,
        k401Balance: 42000,
        k401DeferralPct: 6,
        k401MatchCapPct: 6,
        k401MatchRatePct: 100,
        planType: "401k",       // Workplace plan type (C.PLAN_TYPES); "none" if no plan
        k457DeferralPct: 0,     // A governmental 457(b) next to a 401(k), 403(b) or TSP has its own limit
        k457Balance: 0,
        taxFreeMonthly: 0,      // Income that isn't taxed, such as VA disability compensation
        raisePay: 0,            // A known raise: new yearly pay, and the year it starts
        raiseYear: 0,
        iraBalance: 0,          // Traditional (pre-tax) IRA; before v14 this held traditional and Roth together
        iraRothBalance: 0,
        iraContribType: "roth", // "roth" or "traditional", for new IRA contributions
        k401ContribRothPct: 0,  // share of your new 401(k) contributions that go in as Roth
        iraAnnualContrib: 0,
        hsaBalance: 0,
        hsaAnnualContrib: 0,
        hsaType: "none",
        goalAnnualSpend: 60000,
        includeSS: true,
        ssClaimAge: 67,
        withdrawalRatePct: 4.0,
        feePct: 0.65,
        debtExtraMonthly: 300,
        planMonthlyContrib: 600,
        brokeragePaid: 0,       // what was paid for everything in the brokerage account (cost basis), for the tax on its gains
        // This year's investment income outside retirement accounts. Losses go in below zero.
        interestIncome: 0, dividendIncome: 0, qualifiedDividends: 0, shortGains: 0, longGains: 0,
        propertyTax: 0, charityYearly: 0,   // for itemizing; mortgage interest and state tax come from the numbers already here
        survivorAge: 80, survivorSpendPct: 80, pensionSurvivorPct: 0,   // a couple's plan after one of you dies
        spendHasMortgage: "unknown",   // whether retirement spending includes the mortgage payment, when it outlasts work
        planReturnPct: 5.5,
        taxYear: thisTaxYear(),
        tbillYieldPct: 4.37,
        planToAge: 95,
        partnerIncome: 0,
        partnerAge: 0,
        partnerK401Balance: 0,
        partnerPlanType: "401k",       // Partner's workplace plan type (C.PLAN_TYPES), like planType
        partnerProfitSharingPct: 0,    // Their employer's money on top of the match (a SEP's whole contribution)
        partnerDeferralPct: 0,
        partnerMatchRatePct: 0,
        partnerMatchCapPct: 0,
        acctMix: {},
        riskQuiz: null,
        profitSharingPct: 0,
        pensionMonthly: 0,
        pensionAge: 0,
        pensionRises: "unknown",       // whether it rises with prices: unknown and no both count as flat dollars
        k401Match2RatePct: 0,
        k401Match2CapPct: 0,
        planWindow: "unknown",
        planAfterTax: "unknown",
        k401MatchCatchUp: "unknown",   // whether the plan matches catch-up money, from age 50
        stateCode: "",          // two-letter state for income tax; "" until the person picks one
        retireStateCode: "",    // state you expect to retire in; "" means the same state
        localTaxPct: 0,         // city or county income tax, percent
        kids: 0,                // children under 17, for the child tax credit and state exemptions
        retireTaxes: true,      // gross up retirement withdrawals for federal and state income tax
        k401RothPct: 0,         // share of your 401(k) balance that is Roth
        ssBenefitAt67: 0,       // monthly benefit at full retirement age from your Social Security statement
        partnerSsAt67: 0,
        // Protection (life and disability insurance) and estate basics
        lifeCoverWork: 0,       // group life insurance through work
        lifeCoverOwn: 0,        // policies you own
        lifeYears: 10,          // years of income to replace
        lifeIncomeToReplace: 0, // 0 uses your take-home pay
        lifeOtherCosts: 0,
        othersRely: false,      // someone besides a spouse or children relies on your income
        ltdWorkPct: 0,          // long-term disability through work, percent of pay
        ltdWorkCapMonthly: 0,
        ltdPaidBy: "employer",
        ltdOwnMonthly: 0,
        estateWill: "unknown", estateBeneficiaries: "unknown", estatePoa: "unknown", estateHealth: "unknown", estateGuardian: "unknown",
        // Home and vehicle values the person enters, and which debt is the mortgage.
        homeValue: 0,
        vehicleValue: 0,
        mortgageDebtId: "",
        mortgageExtraMonthly: 200,
        debtGoal: false,        // "Pay off a debt" picked on Goals: its payoff shows there too
        // Health coverage after you retire, per person: a yearly cost before 65, then Medicare Part B.
        retireHealth: true,
        preMedicareYearly: 0, healthPremiumMonthly: 0, ssCutPct: 0,
        // College savings, one entry per student: {id, name, startYear, school, sharePct, saved}
        collegeKids: [],
        collegeOtherYearly: 0,  // room, board and other costs per year, per child
        collegeReturnPct: 4,    // assumed return after inflation on college savings
        // Self-employment (your own business or side work), net profit after expenses
        seIncome: 0,
        seRetireType: "none",   // none, sep or solo (solo 401(k))
        seRetireContrib: 0,
        // Partner parity
        partnerMatch2RatePct: 0,
        partnerMatch2CapPct: 0,
        partnerIraBalance: 0,
        partnerIraRothBalance: 0,
        partnerIraAnnualContrib: 0,
        partnerIraContribType: "roth",
        partnerHsaType: "none",
        partnerHsaAnnualContrib: 0,
        partnerHsaBalance: 0,
        partnerRetireAge: 0,    // 0: retires when you do
        partnerSsClaimAge: 0    // Partner's Social Security claiming age; 0: the same age as you
      },
      holdings: [],
      symbolMeta: {},
      goals: [],              // {id, label, amount, saved, due: "YYYY-MM"}; replaces Upcoming bills
      reviews: [],            // Yearly review snapshots {d, nw, inv, cash, debt, income, spend, saved, odds}
      extraAccounts: [],      // More accounts of a type {id, label, type: k401|trad_ira|roth_ira, owner: you|partner, balance}
      debts: [],
      completedActions: {},
      history: [],
      lastTab: "home",
      balancesAt: 0,          // When an entered balance last changed (ms); Overview notes it after 30 days
      balanceSig: "",         // Short hash of the entered balances, to tell when one changes
      mode: "simple",         // "simple" or "advanced"; saves from before v19 open in advanced
      answered: {},           // State paths the person has entered; null for older saves (all answered)
      schemaVersion: 19,
      _updatedAt: 0
    };
  }

  function loadState(): State {
    try {
      const raw = localStorage.getItem(C.STORAGE_KEY);
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  /* Normalizes any saved object (localStorage, disk, or a backup file) into the current shape. */
  /* Goals replace Upcoming bills. A bill was "in N months" from when it was saved, so it becomes a goal
     due that many months after the save date, with nothing saved toward it yet. */
  function monthKey(date: Date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  }
  /* Whole months from this month to a "YYYY-MM" month; negative once it has passed, null without a date. */
  function monthsUntil(due: unknown, now?: Date) {
    if (!/^\d{4}-\d{2}$/.test(String(due || ""))) return null;
    const [y, m] = String(due).split("-").map(Number);
    now = now || new Date();
    return (y * 12 + m - 1) - (now.getFullYear() * 12 + now.getMonth());
  }
  function normalizeGoals(parsed: Loose) {
    const clean = (g: Loose) => ({
      id: String(g.id || "g_" + Math.random().toString(36).slice(2, 9)),
      label: String(g.label || ""),
      amount: Math.max(0, Number(g.amount) || 0),
      saved: Math.max(0, Number(g.saved) || 0),
      due: /^\d{4}-\d{2}$/.test(String(g.due || "")) ? String(g.due) : ""
    });
    if (Array.isArray(parsed.goals)) return parsed.goals.filter((g) => g && typeof g === "object").map(clean);
    if (!Array.isArray(parsed.obligations)) return [];
    const base = Number(parsed._updatedAt) > 0 ? new Date(Number(parsed._updatedAt)) : new Date();
    return parsed.obligations.filter((o) => o && typeof o === "object").map((o) => {
      const d = new Date(base.getFullYear(), base.getMonth() + Math.max(0, Math.round(Number(o.monthsAway) || 0)), 1);
      return clean({ id: o.id, label: o.label, amount: o.amount, saved: 0, due: monthKey(d) });
    });
  }

  /* Workplace plan types. 401(k), 403(b), governmental 457(b) and the TSP share the elective deferral
     limit and catch-ups (IR-2025-111). Differences Cairn models: a governmental 457(b) has its own limit
     (it stacks with a 401(k) or 403(b)), employer money counts inside that limit, it doesn't count as
     workplace coverage for the IRA deduction (26 USC 219(g)(5)), and it has no 10% early-withdrawal tax
     after you leave the job. SIMPLE plans have lower limits. A SEP IRA through an employer is employer money
     only, up to 25% of pay. Not modeled (niche): 403(b) 15-year catch-up, 457(b) final-3-years catch-up,
     non-governmental 457(b), 401(a) mandatory plans. */
  const PLAN_TYPES: Cairn["PLAN_TYPES"] = {
    "401k": { name: "401(k)", sub: "Most private employers" },
    "403b": { name: "403(b)", sub: "Schools, hospitals and nonprofits" },
    "457b": { name: "457(b)", sub: "State and local government" },
    tsp: { name: "TSP", sub: "Federal employees and the military" },
    simple: { name: "SIMPLE IRA", sub: "Small employers, with lower limits" },
    sep: { name: "SEP IRA", sub: "Your employer pays in and you don't" },
    none: { name: "workplace plan", sub: "No plan at work" }
  };
  C.PLAN_TYPES = PLAN_TYPES;
  C.PLAN_OPTIONS = (Object.keys(PLAN_TYPES) as PlanType[]).map((k) => [k, k === "none" ? "No plan at work" : PLAN_TYPES[k].name]);
  C.planName = (p?: Partial<Profile>) => (PLAN_TYPES[(p || (C.state && C.state.profile) || {}).planType as PlanType] || PLAN_TYPES["401k"]).name;
  const ESTATE_KEYS: [keyof Profile, string][] = [["estateWill", "act_estate_will"], ["estateBeneficiaries", "act_estate_benef"], ["estatePoa", "act_estate_poa"], ["estateHealth", "act_estate_health"], ["estateGuardian", "act_estate_guardian"]];

  function normalizeState(parsed: Loose): State {
    const base = defaultState();
    if (!parsed || typeof parsed !== "object") return base;
    const mergedProfile: Loose = { ...base.profile, ...(parsed.profile || {}) };
    mergedProfile.activeAccounts = { ...defaultActiveAccounts(), ...((parsed.profile && parsed.profile.activeAccounts) || {}) };
    // Fields retired after the v12 audit. Old saves still load; the keys are just dropped.
    ["investorStyle", "primaryGoal", "investStyle", "withdrawalPref", "hasKids", "allocModel", "showAnnuity"].forEach((k) => { delete mergedProfile[k]; });
    // The IRA splits into traditional and Roth. A split typed on v13's Roth conversion card is kept;
    // otherwise the old combined balance counts as traditional until the person enters a Roth balance.
    const oldProfile = parsed.profile || {};
    if (!("iraRothBalance" in oldProfile)) {
      const combined = Math.max(0, Number(oldProfile.iraBalance) || 0);
      const trad = oldProfile.tradIraBalance;
      if (trad != null && trad !== "" && Number(trad) >= 0 && Number(trad) <= combined) {
        mergedProfile.iraBalance = Number(trad);
        mergedProfile.iraRothBalance = combined - Number(trad);
      } else {
        mergedProfile.iraRothBalance = 0;
        if (combined > 0) mergedProfile.iraSplitPending = true;
      }
    }
    delete mergedProfile.tradIraBalance;
    mergedProfile.collegeKids = (Array.isArray(mergedProfile.collegeKids) ? mergedProfile.collegeKids : []).filter((k: unknown) => k && typeof k === "object").map((k: Loose, i: number): CollegeKid => ({
      // v21 asks the year college starts instead of a child's age; older saves convert their age to that year.
      id: String(k.id || "k_" + i), name: String(k.name || ""),
      startYear: Number(k.startYear) > 1900 ? Math.round(Number(k.startYear)) : new Date().getFullYear() + Math.max(0, 18 - Math.max(0, Math.min(25, Math.round(Number(k.age) || 0)))),
      school: COLLEGE.costs[k.school] ? k.school : "public_in", sharePct: Math.max(0, Math.min(100, Number(k.sharePct != null ? k.sharePct : 100))), saved: Math.max(0, Number(k.saved) || 0)
    }));
    const out: State & Loose = {
      ...base,
      ...parsed,
      profile: mergedProfile as Profile,
      holdings: Array.isArray(parsed.holdings) ? parsed.holdings : [],
      symbolMeta: (parsed.symbolMeta && typeof parsed.symbolMeta === "object") ? parsed.symbolMeta : {},
      goals: normalizeGoals(parsed),
      extraAccounts: (Array.isArray(parsed.extraAccounts) ? parsed.extraAccounts : []).filter((a) => a && typeof a === "object").map((a, i) => ({
        id: String(a.id || "x_" + i), label: String(a.label || ""), type: ["k401", "trad_ira", "roth_ira"].indexOf(a.type) >= 0 ? a.type : "k401",
        owner: a.owner === "partner" ? "partner" : "you", balance: Math.max(0, Number(a.balance) || 0), feePct: Math.max(0, Number(a.feePct) || 0)
      })),
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews.filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.d))) : [],
      debts: Array.isArray(parsed.debts) ? parsed.debts.filter((d) => d && typeof d === "object").map((d, i) => (d.id ? d : Object.assign({}, d, { id: "d_" + i + "_" + Math.random().toString(36).slice(2, 7) }))) : [],
      completedActions: (parsed.completedActions && typeof parsed.completedActions === "object") ? parsed.completedActions : {},
      history: Array.isArray(parsed.history) ? parsed.history.filter((h) => h && typeof h.d === "string") : [],
      checkins: Array.isArray(parsed.checkins) ? parsed.checkins.filter((x) => x && Number(x.at) > 0 && Number.isFinite(x.inv) && x.b && typeof x.b === "object").sort((a, b) => a.at - b.at) : [],
      // Where each account in a broker's file goes in the check-in, by its name in the file (core/positions.js).
      fileAccounts: parsed.fileAccounts && typeof parsed.fileAccounts === "object" ? Object.fromEntries(Object.entries(parsed.fileAccounts).filter(([, to]) => typeof to === "string")) as Record<string, string> : {},
      scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios.filter((x) => x && x.profile) : [],
      schemaVersion: 19,
      _updatedAt: Number(parsed._updatedAt) || 0
    };
    // Older saves keep every page (advanced) and count every field as answered.
    const legacy = !(Number(parsed.schemaVersion) >= 19);
    out.mode = parsed.mode === "simple" || parsed.mode === "advanced" ? parsed.mode : (legacy && parsed.onboarded ? "advanced" : "simple");
    // null means "count everything as entered": kept once set (a migrated save, sample data), so it survives a reload.
    out.answered = parsed.answered === null ? null
      : parsed.answered && typeof parsed.answered === "object" ? parsed.answered
      : (legacy && parsed.onboarded) || parsed.isDemo ? null : {};
    // v22 and earlier asked what each holding cost; later versions ask once, for the whole account. Holdings from v23 on carry an id, and
    // a cost that's only a copy of the price, so theirs isn't taken.
    if (!("brokeragePaid" in oldProfile) && out.holdings.length && out.holdings.every((h: Loose) => !h.id && Number(h.avgCost) > 0) && out.holdings.some((h) => Number(h.price) > 0 && Number(h.price) !== Number(h.avgCost)))
      out.profile.brokeragePaid = Math.round(out.holdings.reduce((sum, h) => sum + (Number(h.shares) || 0) * Number(h.avgCost), 0));
    if (!PLAN_TYPES[out.profile.planType]) out.profile.planType = "401k";
    // Saves from before v22.7 had no partner plan type; their plan counted as a 401(k), so it stays one.
    if (!PLAN_TYPES[out.profile.partnerPlanType]) out.profile.partnerPlanType = "401k";
    // Estate basics answered "yes" on v14-v18's Protection checklist become done items on Plan.
    ESTATE_KEYS.forEach(([k, id]) => { if (out.profile[k] === "yes") out.completedActions[id] = true; });
    // Saves from before the balance date start the clock when they first load here.
    out.balanceSig = typeof parsed.balanceSig === "string" && parsed.balanceSig ? parsed.balanceSig : balanceSig(out);
    out.balancesAt = Number(parsed.balancesAt) > 0 ? Number(parsed.balancesAt) : (out.onboarded ? Date.now() : 0);
    ["watchlist", "feedProvider", "apiKey", "paused", "sidebarCollapsed", "visitedSteps", "chartHistory", "obligations"].forEach((k) => { delete out[k]; });
    if (out.profile.mortgageDebtId && !out.debts.some((d) => d && d.id === out.profile.mortgageDebtId)) out.profile.mortgageDebtId = "";
    // Live prices are off until the person turns them on in Settings, next to the notice about the sources.
    // A save that already had them on (v22.7 and earlier, where they started on) keeps them on.
    out.livePrices = out.livePrices === true;
    return out;
  }

  /* A short hash of every balance the person types or imports: cash, account balances, home and
     vehicle values, debts, extra accounts and holding share counts. Prices are left out, since quotes
     update on their own. */
  function balanceSig(s: Pick<State, "profile" | "debts" | "extraAccounts" | "holdings">) {
    const p = s.profile || {};
    const parts = Object.keys(p).filter((k) => /Balance$/.test(k) || k === "cash" || k === "homeValue" || k === "vehicleValue").sort()
      .map((k) => k + ":" + (Number(p[k as keyof Profile]) || 0));
    (s.debts || []).forEach((d) => parts.push("d" + d.id + ":" + (Number(d.balance) || 0)));
    (s.extraAccounts || []).forEach((a) => parts.push("x" + a.id + ":" + (Number(a.balance) || 0)));
    (s.holdings || []).forEach((h) => parts.push("h" + String(h.symbol || "") + ":" + (Number(h.shares) || 0)));
    let x = 0x811c9dc5;                                   // FNV-1a, 32-bit
    const str = parts.join("|");
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    return x.toString(16);
  }

  function saveState() {
    const now = Date.now();
    const sig = balanceSig(C.state);
    if (sig !== C.state.balanceSig || (!C.state.balancesAt && C.state.onboarded)) { C.state.balanceSig = sig; C.state.balancesAt = now; }
    // Date.now() can repeat within one millisecond. Keep saves from this window strictly ordered
    // so a rapid delete followed by Undo is never mistaken for an old snapshot in another window.
    C.state._updatedAt = Math.max(now, (Number(C.state._updatedAt) || 0) + 1);
    C.state.schemaVersion = 19;
    if (typeof C.keep === "function") { C.keep(); return; }   // the password lock encrypts first (src/core/lock.js)
    try { localStorage.setItem(C.STORAGE_KEY, JSON.stringify(C.state)); } catch (e) {}
    if (typeof C.onSaved === "function") C.onSaved();
  }

  /* The newest year with tables that has started. New saves begin with it; core/taxyear.js moves older ones to it. */
  function thisTaxYear(now = new Date()): number {
    const years = Object.keys(IRS_BY_YEAR).map(Number);
    return Math.min(Math.max(now.getFullYear(), Math.min(...years)), Math.max(...years));
  }

  function getActiveTaxYear() {
    const yr = Number(C.state && C.state.profile && C.state.profile.taxYear);
    return yr === 2027 ? 2027 : 2026;
  }

  function getActiveIrs() {
    return IRS_BY_YEAR[getActiveTaxYear()] || IRS_BY_YEAR[2026];
  }

  // One formatter per decimal count: toLocaleString with options builds a new one on every call, which made
  // money formatting most of the time a page took to draw. The output is the same.
  const moneyFormats: Record<number, Intl.NumberFormat> = {};
  function fmtMoney(v: unknown, decimals?: number) {
    const d = typeof decimals === "number" ? decimals : 0;
    const n = Number(v) || 0;
    const f = moneyFormats[d] || (moneyFormats[d] = new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
    return (n < 0 ? "-" : "") + "$" + f.format(Math.abs(n));
  }

  function fmtSignedMoney(v: unknown, decimals?: number) {
    const n = Number(v) || 0;
    return (n >= 0 ? "+" : "-") + fmtMoney(Math.abs(n), decimals);
  }

  function fmtPct(v: unknown, decimals?: number) {
    const d = typeof decimals === "number" ? decimals : 1;
    const n = Number(v) || 0;
    return n.toFixed(d) + "%";
  }

  function escHtml(s: unknown) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function downloadFile(filename: string, content: BlobPart, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  C.TAX_YEARS = Object.keys(IRS_BY_YEAR).map(Number);
  Object.assign(C, {
    SENIOR_DEDUCTION, NIIT, CAPITAL_LOSS_MAX, EARLY_PENALTY, INFLATION_PCT, DEFAULT_TBILL_YIELD_PCT, MEDICARE
  } satisfies Partial<Cairn>);
  C.FILING_OPTIONS = [["single", "Single"], ["mfj", "Married filing jointly"], ["mfs", "Married filing separately"], ["hoh", "Head of household"]];
  Object.assign(C, {
    COLLEGE, PRE65_REF, IRS_TABLE_III, POPULAR_META, defaultActiveAccounts, defaultState, normalizeState, monthKey,
    monthsUntil, balanceSig, saveState, thisTaxYear, getActiveTaxYear, getActiveIrs, fmtMoney, fmtSignedMoney, fmtPct, escHtml, downloadFile
  } satisfies Partial<Cairn>);

  C.state = loadState();
  C.prices = {};
  C.ui = {
    activeTab: "home",
    mcRunNonce: 0
  };
})();
