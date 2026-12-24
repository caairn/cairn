// Deterministic test households for the before/after comparison. Each is a saved-state object that
// normalizeState() fills in; "__sample" means C.sampleState().
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const STATES = ["", "CA", "NY", "TX", "VA", "UT", "PA", "MD", "GA", "SC", "AR", "WV", "IL", "NJ", "OR", "FL", "WA", "MA", "AZ", "DC"];
const FILING = ["single", "mfj", "hoh", "mfs"];
const PLANS = ["401k", "403b", "457b", "tsp", "simple", "sep", "none"];
const RISK = ["conservative", "moderate", "growth"];
const SYMS = ["VTI", "VXUS", "BND", "SGOV", "VT", "NVDA", "QQQ", "FXNAX", "ZZZQ", "BTC-USD"];
const YNU = ["yes", "no", "unknown"];

function make(i) {
  const r = rng(1000 + i * 7919);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const money = (hi) => Math.round(r() * hi / 100) * 100;
  const fs = FILING[i % 4];
  const age = int(22, 78);
  const couple = fs === "mfj" || fs === "mfs";
  const debts = [];
  const nd = int(0, 3);
  for (let k = 0; k < nd; k++) debts.push({ id: "d" + k, name: pick(["Credit card", "Car loan", "Student loan", "Mortgage"]), balance: money(300000) + 500, apr: Math.round(r() * 2400) / 100, minPayment: int(25, 2500) });
  const p = {
    name: "H" + i, filingStatus: fs, stateCode: pick(STATES), retireStateCode: r() < 0.3 ? pick(STATES) : "",
    age, retireAge: Math.min(80, age + int(-5, 35)), risk: pick(RISK), planType: pick(PLANS),
    income: r() < 0.1 ? 0 : money(420000), partnerIncome: couple ? money(250000) : 0, partnerAge: couple ? int(22, 80) : 0,
    cash: money(90000), essentialMonthly: int(800, 9000), totalMonthly: int(1500, 16000), kids: int(0, 3),
    k401Balance: money(900000), k401DeferralPct: int(0, 25), k401MatchRatePct: pick([0, 50, 100]), k401MatchCapPct: pick([0, 3, 6]),
    k401ContribRothPct: pick([0, 0, 50, 100]), k401RothPct: pick([0, 20]), k457DeferralPct: r() < 0.2 ? int(1, 20) : 0, k457Balance: money(50000),
    profitSharingPct: r() < 0.2 ? int(1, 8) : 0, k401Match2RatePct: r() < 0.2 ? 50 : 0, k401Match2CapPct: r() < 0.2 ? 2 : 0,
    iraBalance: money(200000), iraRothBalance: money(120000), iraAnnualContrib: pick([0, 3000, 7500]), iraContribType: pick(["roth", "traditional"]),
    hsaType: pick(["none", "individual", "family"]), hsaBalance: money(30000), hsaAnnualContrib: pick([0, 2000, 4400]),
    goalAnnualSpend: money(150000) + 20000, includeSS: r() < 0.85, ssClaimAge: int(62, 70), withdrawalRatePct: pick([3, 3.5, 4, 4.5]),
    feePct: pick([0.05, 0.35, 0.65, 1.0]), debtExtraMonthly: pick([0, 100, 300, 800]), planMonthlyContrib: pick([0, 300, 900, 2500]),
    planReturnPct: pick([4, 5, 5.5, 6.5]), taxYear: pick([2026, 2027]), planToAge: pick([90, 95, 100]),
    ssBenefitAt67: r() < 0.4 ? int(900, 4200) : 0, partnerSsAt67: couple && r() < 0.4 ? int(600, 3500) : 0, partnerSsClaimAge: couple ? pick([0, 62, 67, 70]) : 0,
    partnerK401Balance: couple ? money(400000) : 0, partnerDeferralPct: couple ? int(0, 15) : 0, partnerMatchRatePct: couple ? pick([0, 100]) : 0, partnerMatchCapPct: couple ? pick([0, 4]) : 0,
    partnerIraBalance: couple ? money(60000) : 0, partnerIraRothBalance: couple ? money(60000) : 0, partnerRetireAge: couple ? pick([0, 60, 67]) : 0,
    pensionMonthly: r() < 0.2 ? int(500, 4000) : 0, pensionAge: pick([0, 60, 65]), taxFreeMonthly: r() < 0.15 ? int(200, 3800) : 0,
    raisePay: r() < 0.2 ? money(300000) : 0, raiseYear: pick([0, 2027, 2028]), localTaxPct: pick([0, 0, 1, 3.876]),
    seIncome: r() < 0.25 ? money(150000) : 0, seRetireType: pick(["none", "sep", "solo"]), seRetireContrib: pick([0, 5000, 20000]),
    lifeCoverWork: pick([0, 100000, 250000]), lifeCoverOwn: pick([0, 500000]), ltdWorkPct: pick([0, 60]), ltdWorkCapMonthly: pick([0, 10000]), ltdOwnMonthly: pick([0, 3000]),
    othersRely: r() < 0.1, estateWill: pick(YNU), estateBeneficiaries: pick(YNU), estatePoa: pick(YNU), estateHealth: pick(YNU), estateGuardian: pick(YNU),
    homeValue: debts.some((d) => d.name === "Mortgage") ? money(800000) + 100000 : 0, vehicleValue: money(40000),
    mortgageDebtId: (debts.find((d) => d.name === "Mortgage") || {}).id || "",
    retireHealth: r() < 0.8, preMedicareYearly: pick([0, 15914, 9000]), retireTaxes: r() < 0.9,
    collegeKids: r() < 0.3 ? [{ id: "k1", name: "Ana", age: int(0, 17), school: pick(["public_in", "public_out", "private"]), sharePct: pick([50, 100]), saved: money(40000) }] : [],
    acctMix: r() < 0.5 ? { k401: pick([{ kind: "tdf", year: 2055 }, { kind: "mix", us: 60, intl: 20, bond: 20, cash: 0 }, { kind: "funds", funds: [{ name: "S&P 500", type: "us", pct: 60, er: 0.02 }, { name: "Co", type: "company", pct: 15 }, { name: "Bonds", type: "bond", pct: 25, er: 0.4 }] }, { kind: "unknown" }]), ira: { kind: "mix", us: 50, intl: 30, bond: 20, cash: 0 } } : {},
    riskQuiz: r() < 0.5 ? { react: int(1, 4), goal: int(1, 4), experience: int(1, 4), income: int(1, 4) } : null,
    activeAccounts: { cash: true, k401: r() < 0.8, brokerage: r() < 0.7, ira: r() < 0.6, hsa: r() < 0.4, debts: nd > 0 || r() < 0.2, kids529: r() < 0.3, protect: r() < 0.3, goals: r() < 0.4, otherIncome: r() < 0.3 }
  };
  const holdings = [];
  const nh = int(0, 5);
  for (let k = 0; k < nh; k++) holdings.push({ symbol: SYMS[(i + k) % SYMS.length], shares: int(1, 400), avgCost: int(5, 500) });
  const goals = [];
  if (r() < 0.6) goals.push({ id: "g1", label: "Trip", amount: 4000, saved: 1000, due: "2027-0" + int(1, 9) });
  if (r() < 0.4) goals.push({ id: "g2", label: "House", amount: 80000, saved: 9000, due: "2030-06" });
  const extraAccounts = r() < 0.3 ? [{ id: "x1", label: "Old 401(k)", type: "k401", owner: "you", balance: money(80000) }, { id: "x2", label: "Roth", type: "roth_ira", owner: couple ? "partner" : "you", balance: money(30000) }] : [];
  const mode = i % 3 === 0 ? "advanced" : "simple";
  return { onboarded: true, isDemo: false, mode, answered: i % 5 === 1 ? { "profile.age": 1 } : null, profile: p, holdings, debts, goals, extraAccounts,
    history: i % 4 === 0 ? [{ d: "2026-06-30", nw: 100000, src: "entered" }, { d: "2026-11-30", nw: 120000, src: "entered" }] : [],
    reviews: i % 6 === 0 ? [{ d: "2025-12-01", nw: 90000, inv: 60000, cash: 10000, debt: 5000, income: 90000, spend: 50000, saved: 12000, odds: 70 }] : [],
    completedActions: i % 2 ? {} : { act_emergency: 1 }, schemaVersion: 19 };
}

const legacy = { // a v12-era save: Upcoming bills, no schemaVersion, combined IRA balance
  onboarded: true, theme: "dark", profile: { name: "Old", age: 45, retireAge: 63, income: 140000, cash: 30000, iraBalance: 50000, k401Balance: 210000, filingStatus: "mfj", partnerIncome: 60000, partnerAge: 44 },
  bills: [{ name: "Insurance", amount: 1200, months: 4 }], holdings: [{ symbol: "VOO", shares: 10, avgCost: 400 }], debts: [{ name: "Card", balance: 3000, apr: 24, minPayment: 100 }], _updatedAt: 1765000000000
};
const fresh = { onboarded: true, mode: "simple", answered: {}, profile: { stateCode: "" } };

module.exports = { list: ["__sample", legacy, fresh].concat(Array.from({ length: 24 }, (_, i) => make(i))) };
