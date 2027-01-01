/* Reads a save or backup from the v3 single file (cairn_state_v4) into the current shape. Every balance, name,
   plan and finished step comes over; what this version works out for itself (the emergency fund goal) doesn't. */
import { num } from "./engine.js";
import { blankPlan, tierFields } from "../plans/match.js";
import { planId } from "../plans/csv.js";

export const isOldV3 = (o) => !!(o && typeof o === "object" && o.household && typeof o.household === "object" && Array.isArray(o.accounts));

const kindOf = (a) => {
  const s = `${a.type || ""} ${a.name || ""}`.toLowerCase();
  if (/401|403|457|tsp/.test(s)) return /roth/.test(s) ? "k401roth" : "k401";
  if (/hsa|health sav/.test(s)) return "hsa";
  if (/529/.test(s)) return "brokerage";
  if (/roth/.test(s)) return "roth";
  if (/ira|sep|simple/.test(s)) return "trad";
  if (/cash|checking|saving|hysa|money market|\bcd\b/.test(s)) return "cash";
  return "brokerage";
};

export function fromV3(o) {
  const h = o.household, r = o.retirement || {}, e = o.employer401k || {}, joint = h.filingStatus === "mfj";
  // One account of each kind is the main one; the others keep their own name and balance.
  const list = o.accounts.filter((a) => a && typeof a === "object"), seen = {}, extra = [];
  const isMain = (a) => { const k = kindOf(a).replace("k401roth", "k401"); if (!["k401", "trad", "roth"].includes(k)) return true; if (!seen[k]) { seen[k] = list.filter((b) => kindOf(b).replace("k401roth", "k401") === k).sort((x, y) => num(y.annualContrib) - num(x.annualContrib) || num(y.balance) - num(x.balance))[0]; } return seen[k] === a || (k === "k401" && kindOf(a) !== kindOf(seen[k]) && num(a.annualContrib) > 0); };
  const main = list.map((a) => { if (isMain(a)) return a; extra.push({ id: "x_" + (a.id || extra.length), label: a.name || "", type: { trad: "trad_ira", roth: "roth_ira" }[kindOf(a)] || "k401", owner: "you", balance: Math.max(0, num(a.balance)), feePct: 0 }); return { ...a, balance: 0 }; });
  const sum = (kind, field) => main.filter((a) => kindOf(a) === kind).reduce((t, a) => t + Math.max(0, num(a[field])), 0);
  const planOf = (x) => ({ tiers: (x.tiers || []).map((t) => [num(t.matchPct), num(t.upToPct)]), max: num(x.capDollars), auto: num(x.nonElectivePct) });
  const work = sum("k401", "balance") + sum("k401roth", "balance"), workIn = sum("k401", "annualContrib") + sum("k401roth", "annualContrib");
  const pay = num(h.salary), spend = num(r.annualSpending), q = o.riskAnswers || {};
  const roth = work > 0 ? Math.round((sum("k401roth", "balance") / work) * 100) : 0;
  const deferral = num(o.employerContribPct) || (pay > 0 ? Math.round((workIn / pay) * 1000) / 10 : 0);
  const hasPlan = work > 0 || deferral > 0, own = (o.customEmployers || []).find((x) => x && x.name && x.name === e.name);
  const out = {
    onboarded: true, schemaVersion: 19, mode: "advanced",
    planName: hasPlan ? e.name || "" : "", planId: !hasPlan || !e.name ? "" : own ? "my-" + (own.id || own.name) : planId(e.name),
    profile: Object.assign({
      name: h.name === "Sample Household" ? "" : h.name || "", filingStatus: h.filingStatus || "single", stateCode: h.state || "",
      age: num(h.age) || 34, partnerAge: joint ? num(h.spouseAge) || num(h.age) : 0, kids: num(h.dependents), income: pay,
      retireAge: num(r.retireAge) || 62, ssClaimAge: num(r.ssClaimAge) || 67, goalAnnualSpend: spend,
      essentialMonthly: 0, totalMonthly: Math.round(spend / 12), taxYear: o.taxYear === 2027 ? 2027 : 2026,
      cash: sum("cash", "balance"), planType: hasPlan ? "401k" : "none", k401Balance: work, k401RothPct: roth, k401DeferralPct: deferral,
      k401ContribRothPct: workIn > 0 ? Math.round((sum("k401roth", "annualContrib") / workIn) * 100) : 0,
      iraBalance: sum("trad", "balance"), iraRothBalance: sum("roth", "balance"), iraAnnualContrib: sum("trad", "annualContrib") + sum("roth", "annualContrib"),
      iraContribType: sum("trad", "annualContrib") > sum("roth", "annualContrib") ? "traditional" : "roth",
      hsaBalance: sum("hsa", "balance"), hsaAnnualContrib: sum("hsa", "annualContrib"),
      hsaType: sum("hsa", "balance") + sum("hsa", "annualContrib") > 0 ? (joint ? "family" : "individual") : "none",
      planMonthlyContrib: Math.round(sum("brokerage", "annualContrib") / 12), debtExtraMonthly: num(o.extraDebtMonthly), planReturnPct: 5,
      risk: num(r.stockAllocation) >= 88 ? "growth" : num(r.stockAllocation) && num(r.stockAllocation) < 65 ? "conservative" : "moderate",
      riskQuiz: { react: num(q.drop20) + 1, goal: num(q.priority) + 1 },
      activeAccounts: { cash: true, k401: hasPlan, brokerage: sum("brokerage", "balance") > 0, ira: sum("trad", "balance") + sum("roth", "balance") > 0, hsa: sum("hsa", "balance") > 0, debts: (o.debts || []).length > 0, goals: (o.goals || []).length > 0 },
    }, hasPlan && e.tiers ? tierFields(planOf(e)) : {}),
    extraAccounts: extra,
    plans: (o.customEmployers || []).filter((x) => x && x.name).map((x) => ({ ...blankPlan(), ...planOf(x), id: "my-" + (x.id || x.name), name: x.name, vesting: x.vesting || "", trueUp: x.trueUp ? "yes" : "unknown", afterTax: x.megaBackdoor ? "yes" : "unknown" })),
    holdings: list.filter((a) => kindOf(a) === "brokerage" && num(a.balance) > 0).map((a) => ({ symbol: String(a.name || "Brokerage").toUpperCase(), label: a.name || "Brokerage", cls: "us", shares: 1, price: num(a.balance), avgCost: num(a.balance) })),
    debts: (o.debts || []).map((d) => ({ id: d.id, name: d.name, balance: num(d.balance), apr: num(d.apr), minPayment: num(d.minPayment) })),
    // v3's goals held a year; the emergency fund is worked out from spending now, so it isn't a goal.
    goals: (o.goals || []).filter((g) => !/emergency/i.test(g.name || "")).map((g) => ({ id: g.id, label: g.name, amount: num(g.target), saved: num(g.current), due: num(g.targetYear) ? g.targetYear + "-12" : "" })),
    completedActions: Object.fromEntries(Object.entries({ "move-match": "act_match", "move-debt": "act_high_apr", "move-ef": "act_emergency_cash", "move-hsa": "act_hsa", "move-ira": "act_ira", "move-k401-max": "act_401k_max" }).filter(([k]) => (o.completedMoves || {})[k]).map(([, id]) => [id, true]).concat([["will", "act_estate_will"], ["beneficiaries", "act_estate_benef"], ["poa", "act_estate_poa"], ["healthcare", "act_estate_health"]].filter(([k]) => o.estate && o.estate[k]).map(([, id]) => [id, true]))),
  };
  // v3 never asked for these, so they stay open questions instead of turning into guesses.
  const unknown = ["essentialMonthly", ...(joint ? ["partnerIncome"] : []), ...(spend ? [] : ["goalAnnualSpend", "totalMonthly"]), ...(pay ? [] : ["income"])];
  out.answered = Object.fromEntries(Object.keys(out.profile).filter((k) => !unknown.includes(k)).map((k) => ["profile." + k, 1]));
  return out;
}
