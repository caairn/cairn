import { C } from "./engine.js";
import { follow } from "./checkin.js";

/* Honest blanks for a new person: no made-up example numbers. */
export function blankState(theme) {
  const s = C.defaultState();
  s.theme = theme || "system";
  s.mode = "advanced";
  Object.assign(s.profile, {
    income: 0, cash: 0, essentialMonthly: 0, totalMonthly: 0, goalAnnualSpend: 0,
    k401Balance: 0, k401DeferralPct: 0, k401MatchRatePct: 0, k401MatchCapPct: 0,
    planMonthlyContrib: 0, debtExtraMonthly: 0, mortgageExtraMonthly: 0, planType: "none",
  });
  for (const k of Object.keys(s.profile.activeAccounts)) s.profile.activeAccounts[k] = k === "cash";
  return s;
}

/* A made-up household to look around with. */
export function sampleState(theme) {
  const s = C.defaultState();
  const due = (m) => { const d = new Date(); return C.monthKey(new Date(d.getFullYear(), d.getMonth() + m, 1)); };
  Object.assign(s, {
    onboarded: true, isDemo: true, mode: "advanced", answered: null, theme: theme || "system",
    holdings: [
      { symbol: "VTI", shares: 92, avgCost: 212, price: 248 },
      { symbol: "NVDA", shares: 38, avgCost: 96, price: 150 },
    ],
    debts: [
      { id: "d_card", name: "Rewards card", balance: 4800, apr: 21.9, minPayment: 140 },
      { id: "d_auto", name: "Auto loan", balance: 11200, apr: 4.9, minPayment: 265 },
    ],
    goals: [
      { id: "g_trip", label: "Trip to Lisbon", amount: 3000, saved: 1200, due: due(7) },
      { id: "g_home", label: "Home down payment", amount: 60000, saved: 14000, due: due(54) },
    ],
    completedActions: { act_estate_benef: true },
    planName: "Sample employer",
  });
  Object.assign(s.profile, {
    name: "Jordan", age: 34, retireAge: 58, stateCode: "VA", income: 128000, cash: 36000, essentialMonthly: 4100, totalMonthly: 5333,
    planType: "401k", k401Balance: 142000, k401DeferralPct: 4, k401MatchRatePct: 100, k401MatchCapPct: 3, k401Match2RatePct: 50, k401Match2CapPct: 3, profitSharingPct: 3, payPeriods: "26",
    hsaType: "individual", hsaBalance: 14500, hsaAnnualContrib: 2400, iraRothBalance: 38000, iraAnnualContrib: 4000,
    brokeragePaid: 23152, planMonthlyContrib: 300, goalAnnualSpend: 84000, planReturnPct: 5, feePct: 0.45, debtExtraMonthly: 100, preMedicareYearly: 15914,
    vehicleValue: 18000, lifeCoverWork: 128000, ltdWorkPct: 60, ltdWorkCapMonthly: 10000, planWindow: "yes",
    acctMix: { k401: { kind: "tdf", series: "vanguard", year: 2055 }, ira: { kind: "mix", us: 70, intl: 10, bond: 20, cash: 0 }, hsa: { kind: "mix", us: 70, intl: 10, bond: 20, cash: 0 } },
    activeAccounts: { cash: true, k401: true, brokerage: true, ira: true, hsa: true, debts: true, goals: true, kids529: false, protect: false, otherIncome: false },
  });
  // Last month's numbers, so "What changed" has something to show.
  s.marks = [{ at: Date.now() - 32 * 864e5, answered: null, holdings: s.holdings, goals: s.goals, extraAccounts: [], profile: { ...s.profile, k401DeferralPct: 3, k401Balance: 139100, cash: 34800, iraRothBalance: 37600, hsaBalance: 14300 },
    debts: s.debts.map((d) => ({ ...d, balance: { d_card: 5900, d_auto: 11420 }[d.id] })) }];
  // Half a year of check-ins: a good month, a drop, and the way back. The last two match the numbers above.
  const kept = (x) => ({ cash: x.profile.cash, k401Balance: x.profile.k401Balance, iraRothBalance: x.profile.iraRothBalance, hsaBalance: x.profile.hsaBalance, brokerage: 28516, ...Object.fromEntries(x.debts.map((d) => ["d|" + d.id, d.balance])) });
  const all = [[185, 200500, 16400, 21300, 62.3], [154, 205900, 17300, 20500, 63.1], [123, 204300, 18100, 19700, 61.8], [93, 207100, 19200, 18900, 62.1], [62, 214000, 20100, 18100, 63.4], [32, 219516, 20800, 17320, 62], [0, 223016, 22000, 16000, 65.3, kept(s)]];
  s.checkins = [];
  for (const [ago, inv, cash, owe, odds, b] of all) { const here = { at: Date.now() - ago * 864e5, inv, cash, owe, odds, b: b || kept(s.marks[0]) }, prev = s.checkins[s.checkins.length - 1]; s.checkins.push(prev ? follow(s, prev, here, { said: "yes" }) : here); }
  return s;
}
/* The sample has no blanks, since there's nobody to fill them in: a box emptied in it goes back to the sample's own number. */
export function whole(s) {
  if (!s.isDemo || !s.answered) return s;
  const from = sampleState(s.theme).profile;
  return { ...s, answered: null, profile: { ...s.profile, ...Object.fromEntries(Object.keys(from).filter((k) => !s.answered["profile." + k]).map((k) => [k, from[k]])) } };
}
