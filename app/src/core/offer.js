/* A job offer next to today's job: what each leaves after tax, with everything an employer pays counted.
   The offer sits in state.offer and touches nothing else until takeOffer() is asked for.
   Bonuses count as pay for the plan and its match. Stock is taxed as pay but isn't matched. */
import { C, DID, model, within, clone, num } from "./engine.js";
import { taxBill } from "./extras.js";
import { missing } from "./fields.js";
import { hasFormula, tierFields } from "../plans/match.js";
import { matchDoubt, matchUnknown } from "../plans/directory.js";

const MATCH = ["k401MatchRatePct", "k401MatchCapPct", "k401Match2RatePct", "k401Match2CapPct", "k401Match3RatePct", "k401Match3CapPct", "k401MatchInDollars", "k401MatchMaxDollars", "profitSharingPct"];
/* What has to be known about today's job first. */
export const offerNeeds = (s) => [...missing(s, "taxes"), ...missing(s, "retirement").filter((k) => k === "k401DeferralPct")];
export const offerReady = (o) => num(o && o.pay) > 0;
export const offerPlan = (o) => o.planType || "401k";
export const offerMatch = (o) => Object.fromEntries(MATCH.map((k) => [k, num((o.match || {})[k])]));
/* An employer's plan from the finder, as part of an offer. When its filing doesn't say how the match works, it stays blank. */
export const planFor = (plan) => ({ employer: plan.name, planType: plan.type || "401k", match: hasFormula(plan) ? tierFields(plan) : {}, catchUp: plan.catchUp });
export const matchSaid = (o) => { const m = o.match || {}; return offerPlan(o) === "none" || (offerPlan(o) === "sep" ? "profitSharingPct" in m : "k401MatchRatePct" in m && (!num(m.k401MatchRatePct) || num(m.k401MatchCapPct) > 0)); };
/* What the comparison had to leave out, because nobody has said. Each has what to say, and the box that settles it when it's on that page. */
export function offerBlanks(s) {
  const o = s.offer, m = o.match || {}, auto = num(m.profitSharingPct) > 0, mine = !matchDoubt(s) && !matchUnknown(s);
  return [!matchSaid(o) && [`You haven't filled in ${auto ? "their match, so the offer counts only the automatic money" : "what they'd add to your plan, so the offer counts none"}.`, offerPlan(o) === "sep" ? "Automatic money from them" : num(m.k401MatchRatePct) > 0 ? "Their match limit" : "Their match"], !mine && ["Your own employer's match isn't confirmed. Check it in Your numbers first."],
    "premium" in o ? !premiumSaid(s) && ["You haven't said what you pay for health insurance now, so it counts as $0.", "Health premiums now"] : premiumNow(s) > 0 && ["The new job's health premium is blank, so Cairn uses what you pay now.", "Health premiums there"]].filter(Boolean);
}

/* What health insurance takes from today's paycheck. It lives with the rest of your numbers; older saves kept it in the offer. */
export const premiumNow = (s) => num(s.profile.healthPremiumMonthly) || num((s.offer || {}).premiumNow), premiumSaid = (s) => premiumNow(s) > 0 || !!(s.answered && s.answered["profile.healthPremiumMonthly"]) || "premiumNow" in (s.offer || {});

const premiumThere = (s, o) => ("premium" in o ? num(o.premium) : premiumNow(s)) * 12;

/* Works out one job. base: pay that counts for the plan. stock: taxed, not matched. premium: a year of health premiums.
   `profile` comes back with the plan's own match and limits, for the forecast. The rates below only hold for this year's pay. */
function job(s, profile, { base, stock = 0, premium = 0 }) {
  const taxOf = (p) => within(s, () => C.computeTaxProfile(p)), wages = Math.max(0, base + stock), own = { ...profile, income: base, healthPremiumMonthly: premium / 12 }, p = { ...own };
  const plan = taxOf(p), yours = plan.k401EmployeeAnnual, theirs = plan.k401EmployerMatch, auto = plan.profitSharing;
  // Taxes run on all wages, with the same dollars going into the plan as the plan's own pay allows.
  if (wages !== base) {
    const cap = Math.min(wages, plan.planType === "simple" ? Infinity : plan.compLimit), share = wages > 0 ? (yours / wages) * 100 : 0, matched = Math.min(cap * share / 100, yours);
    Object.assign(p, { income: wages, k401DeferralPct: share, k457DeferralPct: wages > 0 ? (plan.k457Annual / wages) * 100 : 0 }, Object.fromEntries(MATCH.map((k) => [k, 0])), { k401MatchCatchUp: "unknown", k401MatchCapPct: 100, k401MatchRatePct: matched > 0 ? (theirs / matched) * 100 : 0, profitSharingPct: cap > 0 ? (auto / cap) * 100 : 0 });
  }
  const t = wages === base ? plan : taxOf(p);
  const tax = taxBill(t), home = t.estTakeHomeAnnual, household = t.householdGross + t.pensionNowAnnual + t.taxFreeAnnual;
  return { base, stock, premium: t.healthPremium, tax, yours, employer: theirs + auto, home, others: household - wages, saved: household - t.healthPremium - tax - home, gap: plan.matchGap, fullPct: plan.k401FullMatchPct, profile: own };
}
/* Whole dollars that add up on screen: a leftover dollar from rounding goes to tax. */
function whole(x, costs) {
  const r = Object.fromEntries(["base", "stock", "others", "premium", "saved", "home", "employer"].map((k) => [k, Math.round(x[k])])); r.costs = Math.round(costs);
  r.tax = r.base + r.stock + r.others - r.premium - r.saved - r.home; r.year = r.home + r.saved + r.employer - r.costs;
  return r;
}
const NO_RAISE = { raisePay: 0, raiseYear: 0 };                             // a raise belongs to the job it was promised at
function offerProfile(s, o) {
  const p = clone(s.profile), code = o.stateCode || p.stateCode, type = offerPlan(o);
  Object.assign(p, offerMatch(o), NO_RAISE, { planType: type, stateCode: code, k401MatchCatchUp: o.catchUp || "unknown" });
  if (code !== s.profile.stateCode) p.localTaxPct = 0;                    // a local tax belongs to the old place
  if (type !== s.profile.planType) p.k457DeferralPct = 0;
  return p;
}
const now = (s, o) => job(s, s.profile, { base: num(s.profile.income), premium: premiumNow(s) * 12 });
const there = (s, o, pay = num(o.pay)) => job(s, offerProfile(s, o), { base: pay + num(o.bonus), stock: num(o.stock), premium: premiumThere(s, o) });
/* What a year is worth: take-home pay, what both sides put away, less what the job itself costs. */
const worth = (x, costs = 0) => x.home + x.saved + x.employer - costs;

export function compareOffer(s) {
  const o = s.offer, a = now(s, o), b = there(s, o), costs = num(o.costs) * 12, yearNow = worth(a), yearThere = worth(b, costs);
  // The salary where both years are worth the same, everything else in the offer unchanged.
  let even = null, lo = 0, hi = Math.max(2e6, num(o.pay) * 4);
  const at = (pay) => worth(there(s, o, pay), costs);
  if (at(hi) >= yearNow && at(0) < yearNow) { for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (at(mid) >= yearNow) hi = mid; else lo = mid; } even = Math.ceil(hi / 100 - 1e-6) * 100; }
  // One-time money, taxed on top of the first year's pay there.
  const sign = num(o.sign), signNet = sign > 0 ? job(s, offerProfile(s, o), { base: b.base, stock: b.stock + sign, premium: premiumThere(s, o) }).home - b.home : 0, left = num(o.left);
  // The odds there are the ones the pages would show after taking it.
  const then = clone(s); takeOffer(then); const odds = missing(s, "retirement").length ? null : [{ ...s, profile: a.profile }, then].map((x) => model(x).mc.successRatePct);
  const x = whole(a, 0), y = whole(b, costs);
  return { now: x, offer: y, by: y.year - x.year, even, gap: b.gap, fullPct: b.fullPct, once: sign || left ? { sign, signNet, left, net: signNet - left } : null, odds, raise: model(s).goal.raise, moved: b.profile.stateCode !== s.profile.stateCode };
}

/* Lays the offer over the saved numbers: used as one change, so one undo takes it all back. */
export function takeOffer(d) {
  const o = d.offer, p = d.profile, said = d.answered || {}, put = (k, v) => { p[k] = v; if (d.answered) said["profile." + k] = DID; }, moved = o.stateCode && o.stateCode !== p.stateCode, old = num(p.k401Balance), type = offerPlan(o);
  const more = num(o.costs);
  if ("premium" in o) put("healthPremiumMonthly", num(o.premium));
  put("income", num(o.pay) + num(o.bonus));   // stock is left out: it isn't matched, and it comes as shares, not in a paycheck
  for (const k of Object.keys(NO_RAISE)) { p[k] = NO_RAISE[k]; delete said["profile." + k]; }
  if (moved) { put("stateCode", o.stateCode); p.localTaxPct = 0; }
  if (more && (!d.answered || said["profile.totalMonthly"])) for (const k of ["essentialMonthly", "totalMonthly"]) put(k, Math.max(0, num(p[k]) + more));
  // The old plan's balance stays yours. It moves to the list of old accounts, split if part of it is Roth.
  if (old > 0) {
    const name = d.planName || "Old " + (p.planType === "none" ? "plan" : C.planName(p)), roth = Math.round(old * num(p.k401RothPct)) / 100, add = (label, kind, balance) => balance > 0 && d.extraAccounts.push({ id: "x_" + Math.random().toString(36).slice(2, 9), label, type: kind, owner: "you", balance, feePct: 0 });
    add(name, "k401", old - roth); add(name + ", Roth", "roth_ira", roth); p.k401Balance = 0; p.k401RothPct = 0;
  }
  if (type !== p.planType) p.k457DeferralPct = 0;
  put("planType", type); for (const [k, v] of Object.entries(offerMatch(o))) put(k, v);
  if (!matchSaid(o)) for (const k of MATCH) delete said["profile." + k];   // still a question, not a 0
  if (type === "none") put("k401DeferralPct", 0);
  Object.assign(p, { planWindow: "unknown", planAfterTax: "unknown", k401MatchCatchUp: o.catchUp || "unknown", payPeriods: 0 }); delete said["profile.payPeriods"];
  p.activeAccounts.k401 = type !== "none"; d.planName = o.employer || ""; d.planId = "";
  // Steps about the old plan start over.
  for (const id of ["act_match", "act_401k_max", "act_window"]) for (const k of ["completedActions", "planDone", "planSteps", "planSkip"]) if (d[k]) delete d[k][id];
  delete d.offer;
}
