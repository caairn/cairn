/* The shapes the math works with. Everything a person enters is in State and Profile; what each calculation gives back is below.
   Types only: nothing here ends up in the app. Numbers a person typed can arrive as text or be missing in an old save,
   so the math still wraps them in Number(), and `npm run check` holds every file in this folder to strict mode. */

export type Status = "single" | "mfj" | "mfs" | "hoh";
export type PlanType = "401k" | "403b" | "457b" | "tsp" | "simple" | "sep" | "none";
export type Risk = "conservative" | "moderate" | "growth";
export type AssetClass = "us" | "intl" | "bond" | "cash" | "crypto";
export type AccountKey = "k401" | "pk401" | "ira" | "hsa";
export type Bracket = [number, number];

/* ---------- What a person enters ---------- */

/** A mix as shares that add to 1. */
export interface Mix { us: number; intl: number; bond: number; cash: number; crypto: number }
/** A fund someone lists for an account: a type, a target-date family ("tdf:vanguard"), or a mix typed from its fact sheet. */
export interface FundRow { name?: string; type?: string; year?: number | string; pct?: number; er?: number; us?: number; intl?: number; bond?: number; cash?: number; crypto?: number }
/** How an account is invested. */
export interface AccountMix extends Omit<FundRow, "type"> { kind?: string; series?: string; funds?: FundRow[]; window?: { symbol?: string; value?: number }[] }
export interface CollegeKid { id: string; name: string; startYear: number; school: string; sharePct: number; saved: number; age?: number }

export interface Profile {
  name: string; filingStatus: Status; age: number; retireAge: number; risk: Risk; planToAge: number; taxYear: number;
  activeAccounts: Record<string, boolean>; acctMix: Partial<Record<AccountKey, AccountMix>>; riskQuiz: Record<string, number> | null;
  // Pay and spending
  company: string; income: number; raisePay: number; raiseYear: number; payPeriods?: number | string; partnerPayPeriods?: number | string;
  taxFreeMonthly: number; pensionMonthly: number; pensionAge: number; pensionRises?: string;
  cash: number; essentialMonthly: number; totalMonthly: number; debtExtraMonthly: number; tbillYieldPct: number;
  // Your plan at work
  planType: PlanType; planWindow: string; planAfterTax: string; feePct: number;
  k401Balance: number; k401RothPct: number; k401DeferralPct: number; k401ContribRothPct: number;
  k401MatchRatePct: number; k401MatchCapPct: number; k401Match2RatePct: number; k401Match2CapPct: number; k401MatchInDollars?: boolean | number; k401Match3RatePct?: number; k401Match3CapPct?: number; k401MatchMaxDollars?: number; k401MatchCatchUp?: string;
  k457Balance: number; k457DeferralPct: number; profitSharingPct: number;
  // IRA, HSA and extra investing
  iraBalance: number; iraRothBalance: number; iraContribType: string; iraAnnualContrib: number; iraSplitPending?: boolean;
  hsaBalance: number; hsaAnnualContrib: number; hsaType: string; planMonthlyContrib: number;
  // Investments outside retirement accounts: what was paid for them, and this year's income from them
  brokeragePaid: number; interestIncome: number; dividendIncome: number; qualifiedDividends: number; shortGains: number; longGains: number;
  // Retirement
  goalAnnualSpend: number; spendHasMortgage: string; propertyTax: number; charityYearly: number; survivorAge: number; survivorSpendPct: number; pensionSurvivorPct: number; planReturnPct: number; withdrawalRatePct: number; retireTaxes: boolean;
  includeSS: boolean; ssClaimAge: number; ssBenefitAt67: number; ssCutPct: number; retireHealth: boolean; preMedicareYearly: number; healthPremiumMonthly: number;
  // Partner
  partnerIncome: number; partnerAge: number; partnerRetireAge: number; partnerSsAt67: number; partnerSsClaimAge: number;
  partnerPlanType: PlanType; partnerK401Balance: number; partnerDeferralPct: number; partnerProfitSharingPct: number;
  partnerMatchRatePct: number; partnerMatchCapPct: number; partnerMatch2RatePct: number; partnerMatch2CapPct: number; partnerMatchInDollars?: boolean | number;
  partnerIraBalance: number; partnerIraRothBalance: number; partnerIraContribType: string; partnerIraAnnualContrib: number;
  partnerHsaBalance: number; partnerHsaAnnualContrib: number; partnerHsaType: string;
  // Where you live, children and your own business
  stateCode: string; retireStateCode: string; localTaxPct: number; kids: number;
  seIncome: number; seRetireType: string; seRetireContrib: number;
  collegeKids: CollegeKid[]; collegeOtherYearly: number; collegeReturnPct: number;
  // Home, cover and estate basics
  homeValue: number; vehicleValue: number; mortgageDebtId: string; mortgageExtraMonthly: number; debtGoal: boolean;
  lifeCoverWork: number; lifeCoverOwn: number; lifeYears: number; lifeIncomeToReplace: number; lifeOtherCosts: number; othersRely: boolean;
  ltdWorkPct: number; ltdWorkCapMonthly: number; ltdPaidBy: string; ltdOwnMonthly: number;
  estateWill: string; estateBeneficiaries: string; estatePoa: string; estateHealth: string; estateGuardian: string;
}

export interface Holding { symbol: string; shares: number; avgCost?: number; price?: number; label?: string; cls?: string }
export interface Debt { id: string; name: string; balance: number; apr: number; minPayment?: number; minMonthly?: number }
export interface Goal { id: string; label: string; amount: number; saved: number; due: string }
export interface ExtraAccount { id: string; label: string; type: "k401" | "trad_ira" | "roth_ira"; owner: "you" | "partner"; balance: number; feePct: number }
export interface Review { d: string; nw: number; inv: number; cash: number; debt: number; income: number; spend: number; saved: number; odds: number | null }

/** One monthly check-in (src/core/checkin.js). inv, cash and owe are totals, b is each balance by itself. plan is where the forecast
    said inv would be. due is the money the plan had going in since the one before, by is how far off that was, and added is what was
    entered for the first time. The first one has none of these: it's where the line starts. */
export interface CheckIn { at: number; inv: number; cash: number; owe: number; b: Record<string, number>; odds: number | null; plan?: number | null; due?: number | null; by?: number; said?: string; added?: number }

export interface State {
  onboarded: boolean; isDemo: boolean; theme: string; livePrices: boolean; mode: string; lastTab: string;
  profile: Profile; holdings: Holding[]; symbolMeta: Record<string, SymbolMeta>; goals: Goal[]; extraAccounts: ExtraAccount[]; debts: Debt[];
  /** State paths a person has entered; null counts everything as entered (older saves and the sample). */
  answered: Record<string, unknown> | null;
  completedActions: Record<string, unknown>; history: { d: string; nw: number; src?: string; in?: number }[]; reviews: Review[]; checkins?: CheckIn[]; fileAccounts?: Record<string, string>; scenarios?: unknown[];
  balancesAt: number; balanceSig: string; schemaVersion: number; _updatedAt: number;
  /** The calendar year the tax year was last settled in, and the note about its January move (src/core/taxyear.js). */
  yearAt?: number; yearNote?: { from: number; to: number; again: number } | null;
}

/* ---------- Tables ---------- */

type ByStatus<T> = Record<Status, T>;
/** One year of federal limits and brackets. */
export interface Irs {
  year: number; k401LimitUnder50: number; k401TotalLimit: number; k401CatchUp50: number; k401CatchUp60to63: number;
  simpleLimit: number; simpleCatchUp50: number; simpleCatchUp60to63: number; rothCatchUpWageThreshold: number;
  iraLimitUnder50: number; iraCatchUp50: number; hsaIndividual: number; hsaFamily: number; hsaCatchUp55: number;
  ssWageBase: number; salt: { cap: number; from: number }; ssBend: number[]; ctc: number; ctcRefundable: number; addlStd65: { unmarried: number; married: number };
  stdDeduction: ByStatus<number>; rothPhaseOut: ByStatus<number[]>; qbiThreshold: ByStatus<number>; qbiRange: ByStatus<number>;
  qbiMin: { amount: number; minQbi: number }; compLimit: number;
  eitc: { earnedAmount: number[]; max: number[]; start: number[]; startMfj: number[]; rateIn: number[]; rateOut: number[]; investLimit: number };
  iraDeductPhaseOut: { single: number[]; mfj: number[]; spouseCovered: number[]; mfs: number[] };
  brackets: ByStatus<Bracket[]>;
  /** Where the 0% rate on long-term gains ends, and where the 15% rate ends. */
  ltcg: ByStatus<[number, number]>;
  /** Help for people who save on a lower income: a credit until 2026, a match paid into the account from 2027. */
  saver: { credit?: ByStatus<[number, number, number]>; match?: ByStatus<[number, number]> };
  /** Marketplace health cover before 65. pays: up to this many times the poverty line, the percent of income at the start and end of the band. */
  marketplace: { poverty: [first: number, each: number]; pays: [upTo: number, from: number, to: number][] };
}
/** What is known about a ticker: from Cairn's list, a live quote, or a name the person gave. */
export interface SymbolMeta { name?: string; assetClass?: string; [more: string]: unknown }
export interface Quote extends SymbolMeta { price?: number; open?: number; source?: string }

type Pair = [number, number];
type Fade = [Pair, Pair];
/** How one state taxes income. The field names are explained at the top of states.ts. */
export interface StateRule {
  n: string; t: string; notes?: string[]; s?: Bracket[]; j?: Bracket[]; y2027?: Bracket[]; sd?: "fed" | Pair; ex?: number[]; local?: number;
  exCredit?: boolean; depCredit?: boolean; noHsa?: boolean; noPremium?: boolean; no401k?: boolean; fedDed?: boolean; ohioEx?: boolean; vtMin?: boolean; utahCredit?: number;
  payroll?: { rate: number; cap: number | "ss"; name: string }; ss?: string; gains?: { off?: number; dividends?: number; free?: number; freeCap?: number; none?: boolean; cap?: number; rates?: [low: number, high: number]; short?: number }; noLoss?: boolean; lossOn?: number; localPay?: boolean; sdFade?: Fade; sdFadeFed?: boolean; senior?: boolean; exFade?: Fade; allFade?: Pair; exOff?: Pair; exSteps?: [Pair[], Pair[]];
  ret?: { exempt?: boolean; minAge?: number; excl?: [minAge: number, amount: number, joint?: number][]; k401Only?: boolean; pensionExempt?: boolean; njTest?: boolean; vaTest?: boolean; any?: boolean; under?: Pair; lessSS?: "all" | "taxed" };
}
/** What a state's tax is worked out from: pay while working, or `retire` with income in retirement. */
export interface StateTaxInput {
  status: Status; kids: number; fedAgi: number; fedTax: number; fedStd: number; fedSenior?: number; year: number;
  wages?: number; wageList?: number[]; k401?: number; hsa?: number;
  retire?: { preTax: number; pension: number; ages: number[]; k401Share: number; ss: number; ssFedTaxable: number };
  invest?: InvestIncome;
}
/** A year of income from investments outside retirement accounts, after short-term and long-term results are netted against each other.
    plain is taxed like pay: interest, dividends that aren't qualified and short-term gains, less loss. favored gets the long-term rates. */
export interface InvestIncome { plain: number; long: number; short: number; qualified: number; favored: number; loss: number; carry: number; total: number }
export interface StateTax {
  code: string; name: string; type: string; tax: number; marginal: number; income: number; deductions: number; credits: number; taxable: number;
  exclusion: number; exclusionLabel: string; ssTaxed: number; invested: number; payroll: number; payrollName: string; notes: string[]; brackets: Bracket[] | null;
}
/** A target-date fund's row: ticker, the date of its figures, then the family's own columns. */
export type FundFigures = [string, string, ...number[]];
export interface FundFamily { name: string; short: string; income: string; src: string; mix: (r: number[]) => Omit<Mix, "crypto">; funds: Record<string, FundFigures> }
export type FundYear = number | "income";
export interface TargetDateMix extends Mix { series: string; key: string; ticker: string; fund: string; source: string }
export interface FundSuggestion { ticker: string; name: string; rank: number; words: string[]; sid?: string; year?: FundYear; cls?: string; etf?: boolean; fits?: boolean }

/* ---------- Working inputs ---------- */

/** An opened save before it is checked: anything can be in it, and normalizeState turns it into a State. The one loose type here. */
export type Loose = Record<string, any>;
/** A small addition used to measure a marginal rate: more pay, a pre-tax 401(k) deferral, a payroll HSA contribution, other income, or a
    gain on something held a year or less (short) or longer (long). */
export interface Probe { wage?: number; k401?: number; hsa?: number; other?: number; short?: number; long?: number }
export interface ProbeResult { fedTax: number; incomeTax: number; taxableIncome: number }
export interface RetirementTaxInput { status: Status; ordinary: number; ss: number; gains?: number; over65?: number; yearsAhead?: number; withMarginal?: boolean }
export interface RetirementIncome { preTax: number; pension: number; gains: number; ages: number[]; married: boolean; agi: number; k401Share: number; ss: number; ssTaxable: number }
/* Which of a couple is still living. */
export type Survivor = "you" | "partner";
/** stockW: a fixed stock share for every year. quiet: the odds alone, without the bands. crash: the year from an age goes this way in every
    run. adds: what goes in each working year, in place of the plan's own. */
export interface MonteCarloOptions { stockW?: number; quiet?: boolean; alone?: { left: Survivor; at: number; share: number }; care?: { cost: number; years: number; from: number }; crash?: { age: number; pct: number }; adds?: (year: number) => number }
export interface SurvivorSide extends YearDraw { left: Survivor; odds: number }
export interface SurvivorPlan { at: number; from: number; last: number; share: number; spend: number; together: number; taxTogether: number; pensionTogether: number; ssTogether: number; partner: SurvivorSide; you: SurvivorSide }
/* Schedule A: what counts, before and after the limits. */
export interface Itemized { property: number; saltPaid: number; saltCap: number; salt: number; interest: number; given: number; total: number }
export interface SuggestOptions { tdfOnly?: boolean; fundsOnly?: boolean; fitYear?: number; family?: string; limit?: number }
/** A mix with where it came from. */
export interface HeldMix extends Mix { kind?: string; label?: string; year?: number | string | null; er?: number | null; erCoverage?: number; companyShare?: number; fundsPctTotal?: number; windowShare?: number; inPlan?: HeldMix; inWindow?: Mix }
/** One retirement year's tax inputs. */
export interface DrawContext {
  spend: number; taxOn: boolean; status: Status; stateCode: string; placeholderState: boolean; localPct: number;
  preTaxShare: number; k401Share: number; gainShare: number; early: number; ages: number[]; over65: number; yearsAhead: number;
}

/* ---------- What each calculation gives back ---------- */

export interface TaxProfile {
  year: number; status: Status; hasPartner: boolean; kids: number;
  // Pay
  yourIncome: number; partnerIncome: number; householdIncome: number; householdGross: number; earned: number; wageBase: number;
  pensionNowAnnual: number; taxFreeAnnual: number; estTakeHomeAnnual: number; estTakeHomeMonthly: number;
  // Federal
  stdDeduction: number; deduction: number; itemized: Itemized; itemizes: boolean; itemizeSaves: number; giftsOnTop: number; over65: number; seniorDed: number; preTaxShelter: number; magiEst: number; magiBeforeIra: number; taxableIncome: number;
  invest: InvestIncome; gainsTaxed: number; gainsTax: number; niit: number;
  fedTax: number; fedTaxBeforeCredits: number; ctc: ChildTaxCredit; eitc: number; saver: SaverHelp; saversCredit: number; brackets: Bracket[]; addlMedThreshold: number; estFica: number; hsaPayroll: number; healthPremium: number;
  marginalRate: number; marginalPct: number; effectiveRate: number; effectivePct: number; combinedMarginalPct: number; fedNextPct: number; preTaxSavePct: number; totalIncomeTax: number;
  // State and city
  stateCode: string; stateName: string; state: StateTax | null; stateMarginalPct: number; localPct: number; localTax: number; statePayroll: number; estStateTax: number;
  // Your plan at work
  planType: string; planName: string; k401Limit: number; k401TotalLimit: number; k401CatchUp: number; compLimit: number; planPayCapped: boolean;
  mandatoryRothCatchUp: boolean; rothCatchUpWageThreshold: number; k401EmployeeAnnual: number; k401PreTaxYou: number; k401RothYou: number; k401RothContribShare: number;
  k401EmployerMatch: number; k401MaxMatch: number; matchGap: number; k401NeedMoreDeferralPct: number; k401FullMatchPct: number; k401MatchedLimit: number; k401MatchByPaycheck: number; profitSharing: number; megaBackdoorRoom: number;
  k457Annual: number; k457PreTax: number; k457Roth: number; k457Limit: number; youCovered: boolean;
  // IRA and HSA
  iraLimit: number; iraBase: number; iraContrib: number; iraTraditional: boolean; iraDeduction: number; iraDeductShare: number; iraDeductLimit: number; iraRange: number[] | null;
  rothStatus: string; rothPhaseOut: number[]; proRataWarning: boolean; hsaIn: number; hsaLimit: number; hsaEligible: boolean; hsaGap: number; extraContrib: number;
  // Partner
  partnerPlanType: string; partnerPlanName: string; partnerK401Employee: number; partnerK401PreTax: number; partnerK401Roth: number; partnerK401Limit: number; partnerMandatoryRoth: boolean;
  partnerMatch: number; partnerMaxMatch: number; partnerMatchGap: number; partnerNeedMoreDeferralPct: number; partnerProfitSharing: number; partnerCovered: boolean;
  partnerIraLimit: number; partnerIraContrib: number; partnerIraTraditional: boolean; partnerIraDeduction: number; partnerIraDeductLimit: number;
  partnerHsaIn: number; partnerHsaLimit: number; pHsaOwn: boolean;
  // Your own business
  seNet: number; seEarnings: number; seOwes: boolean; seTax: number; halfSe: number; seType: string; seRetireMax: number; seRetireDed: number; seBase: number;
  qbi: number; qbiDeduction: number; qbiLimited: boolean; qbiPartial: boolean; qbiMinApplies: boolean; qbiThreshold: number; qbiRange: number; taxableBeforeQbi: number;
}
/** rate: the share of each person's first $2,000 that comes back, as a credit or a match. */
export interface SaverHelp { rate: number; credit: number; match: number }
export interface ChildTaxCredit { credit: number; nonRefundable: number; refundable: number }
export interface RetirementTax { tax: number; bracket: number; taxableSS: number; agi: number; std: number; senior: number; taxable: number; gainsTax: number; niit: number; marginal?: number }

export interface PricedHolding {
  symbol: string; name: string; shares: number; price: number; open: number; hasLive: boolean; source: string; assetClass: string;
  value: number; cost: number; gain: number; gainPct: number; dayDelta: number; dayPct: number;
}
export interface Totals {
  cash: number; k401: number; ira: number; hsa: number; brokerageVal: number; brokeragePaid: number; brokerageGain: number | null; spareCash: number; brokerageTodayDelta: number; brokerageTodayPct: number;
  unpricedCount: number; pricedHoldings: PricedHolding[]; totalInvestments: number; homeValue: number; vehicleValue: number; college529: number; grossAssets: number;
  mortgageBalance: number; homeEquity: number; totalDebt: number; highAprDebt: number; weightedDebtApr: number; monthlyMinDebt: number; netWorth: number;
  obligations12m: number; totalAnnualSaved: number; retireRatePct: number; savingsRatePct: number; monthlySurplus: number;
}
export interface TargetAllocation { risk: string; usStock: number; intlStock: number; stocks: number; bonds: number }
export interface Portfolio {
  investedTotal: number; cashTotal: number; us: number; intl: number; bond: number; cashEq: number; crypto: number;
  usPct: number; intlPct: number; bondPct: number; cashPct: number; cryptoPct: number; riskPct: number; deltas: { us: number; intl: number; bond: number };
  accounts: Partial<Record<AccountKey, { name: string; balance: number; mix: HeldMix }>>; brokerage: { balance: number; mix: Mix } | null; target: TargetAllocation; concentrated: { symbol: string; value: number; pct: number }[];
}
export interface RiskScore { answered: boolean; willingness: string | null; capacity: string; suggested: string; reasons: string[]; chosen: string; willScore: number | null; capScore: number }
export interface Liquidity {
  essMissing: boolean; essUsed: number; scenario: string; cash: number; forGoals: number; effCash: number; effInv: number; targetMonths: number; targetCash: number; runwayMonths: number; cashGap: number; idleCash: number;
  tbillPct: number; extraTbillYield: number; coverageRatio12m: number; monthlySurplus: number; needsPct: number; wantsPct: number; savePct: number;
}
export interface PayoffPlan { months: number; totalInterest: number; order: string[]; gone: { id: string; name: string; months: number; payment: number }[] }
export interface DebtPayoff { avalanche: PayoffPlan; snowball: PayoffPlan; interestSaved: number; monthsSaved: number }

export interface SocialSecurity {
  you: number; partner: number; total: number; youOwn: number; partnerOwn: number; youTopUp: number; partnerTopUp: number; youTopUpStart: number; partnerTopUpStart: number;
  claimAge: number; partnerClaimAge: number; ageGap: number; at: (age: number) => number; firstAge: number | null; fullAge: number | null; youPia: number; partnerPia: number;
  fromStatement: boolean; partnerFromStatement: boolean; partnerSpousal: boolean; youSpousal: boolean; partnerWorks: boolean; married: boolean; ifYouDie: number; ifPartnerDies: number; cutFrom: number;
  /** The share of benefits paid at an age, below 1 once a cut you're planning for has started. Years of pay counted, out of 35. */
  kept: (age: number) => number; youYears: number; partnerYears: number;
}
/** What one retirement year takes out of the portfolio, and the tax on it. The details are missing when retirement taxes are off. */
export interface Draw { draw: number; gross: number; fed: number; state: number; local: number; penalty: number; total: number; gains?: number; fedDetail?: RetirementTax; stateDetail?: StateTax | null }
export interface YearDraw extends Draw { age: number; ss: number; pension: number; partnerPay: number; health: number; irmaa: number; partB: number; pre65: number; mortgage: number; market: { full: number; paid: number; income: number; limit: number; atLimit: number } | null }
export interface RetirementGoal {
  age: number; retireAge: number; years: number; coastNumber: number; coastReached: boolean; pensionAnnual: number; pensionAge: number; pensionFlat: boolean; realReturnPct: number; withdrawalRatePct: number; goalAnnualSpend: number;
  ssAnnual: number; ssInfo: SocialSecurity; ssClaimAge: number; partnerSsClaimAge: number; ssAt: (age: number) => number; ssFullAge: number | null;
  netSpendFromPortfolio: number; taxInRetirement: YearDraw; lateDetail: YearDraw; retireTaxesOn: boolean; retireStateCode: string; retireStateName: string;
  moveCompare: () => { nest: number; taxPerYear: number } | null; preTaxShare: number; brokerageShare: number; spareCash: number;
  mortgage: { endAge: number; yearly: number; counted: "unknown" | "yes" | "no" } | null; early: { short: number; need: number; reach: number } | null; contribPre: number; preTaxNow: number; drawForAge: (age: number) => number; drawDetail: (age: number) => YearDraw; drawAlone: (age: number, left: Survivor, share: number) => YearDraw; aloneFrom: number | null;
  health: { on: boolean; pre65PerPerson: number; partBMonthly: number; atRetire: number; later: number; irmaaLater: number; preYears: number; people: number; source: string };
  partnerWork: { retireAge: number | null; yourAgeThen: number | null; payNet: number; years: number };
  stableAge: number; cutAt: number | null; bridgeYears: number; bridgeExtra: number; bridgeBefore: string; lateDraw: number; incomeStart: number; targetNestEgg: number;
  /** Set when your partner stops before you: in how many years, what stops going in, and what your pay can't cover. */
  partnerFirst: { inYears: number; age: number; yourAge: number; saving: number; pre: number; short: number } | null;
  annualContrib: number; contribAt: (year: number) => number; raise: { pay: number; year: number; inYears: number; extra: number } | null;
  projected: number; shortfall: number; surplus: number; monthlyGap: number; fundedPct: number; trajectory: { age: number; balance: number; invested: number; target: number }[];
}
export interface SimulatedOdds { runs: number; successRatePct: number; endAge: number }
export interface MonteCarlo extends SimulatedOdds { ages: number[]; p10: number[]; p50: number[]; p90: number[]; medianEnd: number; p10End: number }

/** One step on the Plan. math: rows of [label, value]. weigh: what speaks for it and against it. */
export interface PlanAction {
  id: string; priority: number; title: string; impact: string; detail: string; tab?: string | null; math?: string[][]; weigh?: { pros: string[][]; cons: string[][] };
}
export interface PlanResult { actions: PlanAction[]; doneCount: number; tax: TaxProfile; liq: Liquidity; alloc: TargetAllocation; port: Portfolio; debtOpt: DebtPayoff; totals: Totals; yearsToRetire: number }

/* ---------- window.Cairn ---------- */

type Hold = [number, string, string];
/** Everything the math offers, kept on window.Cairn (`C`). It reads and writes C.state. */
export interface Cairn {
  state: State; prices: Record<string, Quote>; ui: { activeTab: string; mcRunNonce: number }; STORAGE_KEY: string;
  /** Set by the screens: a cached simulation, the ticker cleaner, a hook after each save, and the password lock's own save. */
  M?: { mc: () => MonteCarlo; reset: () => void }; cleanSymbol?: (text: unknown) => string; onSaved?: () => void; keep?: (() => void) | null;

  // data.ts
  PLAN_TYPES: Record<PlanType, { name: string; sub: string }>; PLAN_OPTIONS: string[][]; FILING_OPTIONS: string[][]; TAX_YEARS: number[]; INFLATION_PCT: number; DEFAULT_TBILL_YIELD_PCT: number;
  NIIT: { rate: number; start: ByStatus<number> }; CAPITAL_LOSS_MAX: ByStatus<number>; EARLY_PENALTY: number;
  SENIOR_DEDUCTION: { amount: number; start: { single: number; mfj: number }; rate: number; lastYear: number };
  MEDICARE: { partB: number; irmaa: number[][]; irmaaMfs: number[][]; source: string }; COLLEGE: { costs: Record<string, number>; names: Record<string, string>; source: string };
  PRE65_REF: { silver60: number; source: string }; IRS_TABLE_III: Record<number, number>; POPULAR_META: Record<string, { name: string; assetClass: string; type: string }>;
  planName(p?: Partial<Profile>): string; defaultActiveAccounts(): Record<string, boolean>; defaultState(): State; normalizeState(parsed: unknown): State; saveState(): void; balanceSig(s: Pick<State, "profile" | "debts" | "extraAccounts" | "holdings">): string;
  monthKey(date: Date): string; monthsUntil(due: unknown, now?: Date): number | null; thisTaxYear(now?: Date): number; getActiveTaxYear(): 2026 | 2027; getActiveIrs(): Irs;
  fmtMoney(v: unknown, decimals?: number): string; fmtSignedMoney(v: unknown, decimals?: number): string; fmtPct(v: unknown, decimals?: number): string; escHtml(s: unknown): string;
  downloadFile(filename: string, content: BlobPart, mime: string): void;

  // tdf.ts and states.ts
  TDF: Record<string, FundFamily>; TDF_OPTIONS: string[][]; tdfVintages(family: string): [FundYear, string][]; tdfPick(family: string, year: FundYear): FundYear;
  tdfFundMix(family: string, year: FundYear): TargetDateMix | null; tdfTicker(ticker: unknown): TargetDateMix | null; tdfMatch(text: unknown): { sid: string; year: FundYear } | null;
  fundSuggest(text: unknown, opts?: SuggestOptions): FundSuggestion[];
  STATE_TAX: Record<string, StateRule>; STATE_TAX_SOURCE: string; STATE_RETIRE_SOURCE: string; STATE_OPTIONS: string[][];

  // engine.ts
  computeTaxProfile(profile?: Profile): TaxProfile; computeTaxProfile(profile: Profile | undefined, probe: Probe): ProbeResult;
  computeStateTax(code: string, o: StateTaxInput): StateTax | null; stateSummary(code: string, status: Status): string; federalRetirementTax(o: RetirementTaxInput): RetirementTax;
  fedBracketTax(brackets: Bracket[], taxable: number): { tax: number; marginal: number }; seniorDeduction(status: Status, people: number, magi: number, calYear: number, deflate?: number): number;
  earnedIncomeCredit(irs: Irs, status: Status, kids: unknown, earned: number, agi: number, ages: number[], invested?: number): number;
  computeTotals(): Totals; computePortfolioBreakdown(): Portfolio; computeTargetAllocation(profile?: Profile): TargetAllocation; computeLiquidity(scenario?: string): Liquidity;
  getHoldingQuote(h: Holding): PricedHolding; classifySymbol(symbol: unknown, meta?: SymbolMeta): string; fundClass(text: unknown): string;
  extraAccounts(p?: Profile): ExtraAccount[]; preTaxIraYou(p?: Profile): number; tradIraHousehold(p?: Profile): number; rothIraHousehold(p?: Profile): number;
  gainsCost(p: Profile, amount: number): { amount: number; short: number; long: number }; gainsRoom(p: Profile): number; interestSaves(p: Profile, tax: TaxProfile, interest: number, ahead: number): number; stopAge(p: Profile, age: number): number;
  isMortgage(d: Debt): boolean; payoffDebts(): Debt[]; computeDebtPayoff(debts: Debt[], extraMonthly: number): DebtPayoff;
  modelStockPct(p: Profile, age: number): number; planReturn(p: Profile): number; netReturn(p: Profile): number; planToAge(): number; tdfYearForAge(age: number): number; glideEquity(yearsToTarget: number): number;
  marketplaceCost(price: number, income: number, people: number): number; SS_SHORT: { from: number; payable: number }; CARE: { cost: number; years: number; from: number }; saverHelp(irs: Irs, status: Status, magi: number, put: number[]): SaverHelp;
  ssClaimFactor(claimAge: number, spouse?: boolean): number; socialSecurity(p: Profile, claimAge?: number, partnerClaim?: number): SocialSecurity;
  computeSocialSecurityComparison(profile?: Profile): { a62: number; a67: number; a70: number; atYours: number; info: SocialSecurity; partnerAt: number; household: number; be67vs62: number | null; be70vs67: number | null };
  computeRetirementGoal(profile?: Profile, totals?: Totals): RetirementGoal;
  computeMonteCarlo(profile?: Profile, totals?: Totals, runs?: number, opts?: MonteCarloOptions): MonteCarlo; computeMonteCarlo(profile: Profile | undefined, totals: Totals | undefined, runs: number, opts: { quiet: true } & Pick<MonteCarloOptions, "alone" | "care" | "crash">): SimulatedOdds;
  computeSurvivor(profile?: Profile, totals?: Totals): SurvivorPlan | null;
  computeSafeSpend(profile?: Profile, totals?: Totals, targetPct?: number, crash?: MonteCarloOptions["crash"]): { spend: number; below?: number; targetPct: number };
  computeRmdProjection(profile?: Profile, totals?: Totals): { birthYear: number; rmdStartAge: number; projectedPreTaxAtRmd: number; schedule: { age: number; divisor: number; balance: number; rmd: number; spendingDraw: number }[]; realReturnPct: number; retireAge: number };
  cashOutCost(p: Profile, amount: number): { amount: number; incomeTax: number; penalty: number; penaltyMaybe: boolean; under59: boolean; total: number; withheld: number; keep: number };
  computeFeeDrag(invested: number, feePct: number, lowFeePct: number, years: number, returnPct: number): { years: number; endHigh: number; endLow: number; lifetimeCost: number };
  computeWindowGain(moved: number, planFeePct: number, indexFeePct: number, flatFee: number, years: number, returnPct: number): { years: number; endPlan: number; endWindow: number; gain: number; paysFrom: number };
  effectiveFee(profile?: Profile): { pct: number; typed: number; fromFundsShare: number }; matchText(p: Profile): string; buildSixPagePlan(): PlanResult;
  stressTest(mix: Mix): { id: string; label: string; dollars: number; pct: number }[]; crashAt(p: Profile, age: number): number; scoreRisk(): RiskScore;
  RISK_LEVELS: string[][]; riskLabel(risk: string): string; riskPlain(p: Profile, risk: Risk): { stocks: number; after: number };

  // life.ts
  computeProtection(p?: Profile, t?: Totals, tax?: TaxProfile): Protection; computeEstate(p?: Profile, t?: Totals): { items: EstateItem[]; done: number; total: number; open: EstateItem[] };
  lifeMoves(actions: PlanAction[], ctx: PlanContext): void; computeGoals(p?: Profile): GoalsResult; computeCollege(p?: Profile): College;
  computeMortgage(p?: Profile, t?: Totals): Mortgage | null; reviewSnapshot(): Review; reviewDeadlines(p?: Profile): { label: string; when: string; sub: string }[]; GOAL_HOLD: Hold[];
}
/** What the Plan has worked out before it adds the steps from life.ts. */
export interface PlanContext { p: Profile; totals: Totals; tax: TaxProfile; liq: Liquidity; goal: RetirementGoal; mc: MonteCarlo | null; port: Portfolio }
export interface EstateItem { id: string; title: string; impact: string }
export interface Protection {
  relies: boolean; kids: number; married: boolean; yourShare: number; incomeYearly: number; takeHomeYou: number; years: number; college: number; debts: number; otherCosts: number;
  need: number; savings: number; have: number; lifeGap: number; grossMonthly: number; groupMonthly: number; groupTaxed: boolean; avgRate: number; groupAfterTax: number; ownMonthly: number;
  coverAfterTax: number; needMonthly: number; disGap: number; coverShare: number; ssdi: number; odds: { disabled: number; die: number; source: string };
}
export interface College {
  kids: { i: number; name: string; startYear: number; school: string; perYear: number; total: number; saved: number; months: number; need: number; monthly: number | null; stillNeeded: number }[];
  other: number; returnPct: number; monthlyTotal: number; stillNeeded: number; dueNow: number;
}
export interface GoalsResult {
  list: { i: number; id: string; label: string; amount: number; saved: number; due: string; months: number | null; pastDue: boolean; remaining: number; need: number; monthly: number | null; funded: boolean; hold: Hold | null }[];
  tbill: number; college: College; goalsMonthly: number; monthlyTotal: number; remainingTotal: number; nearRemaining: number; nearMonthly: number; nearCount: number; undated: number;
}
export interface Mortgage {
  name: string; balance: number; apr: number; payment: number; extra: number; investPct: number; base: { months: number; interest: number }; homeValue: number; equity: number; ok: boolean; stuck?: boolean;
  fast?: { months: number; interest: number }; monthsSooner?: number; interestSaved?: number; prepayEnd?: number; investEnd?: number; winner?: string | null; difference?: number; taxSaved?: number;
}

declare global { interface Window { Cairn: Cairn } }
