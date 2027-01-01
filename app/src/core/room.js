/* How much an account can really take for one person, past the yearly limit printed for everyone: what a plan at work has room for next to
   the employer's money and payroll tax, and how much can go straight into a Roth IRA. The spare money step, the older saving steps, a
   bonus and Pebble all ask here. */
import { C, within, patched, num, money, pct } from "./engine.js";

export const taxOf = (state) => within(state, () => C.computeTaxProfile(state.profile));
export const put = (state, path, v) => patched(state, { ["profile." + path]: v });

/* The percent of pay that reaches a plan's yearly limit, to the tenth a payroll site takes. Everything that sets or says a share of pay goes
   by this one, so a slider ends where the advice does. 100 when the pay never gets there. */
export const limitPct = (pay, limit) => (pay > 0 && limit > 0 ? Math.min(100, Math.ceil((limit / pay) * 1000) / 10) : 100);
/* A slider for the share of pay going into a plan. It stops at the yearly limit, since past it only the percent would climb. now: what's saved, which can be over. */
export const payShare = (pay, limit, now, most = 100) => { const end = limitPct(pay, limit); return { min: 0, max: Math.max(Math.min(most, end), num(now)), step: 0.1, full: (v) => end < 100 && num(v) >= end }; };

const PATH = (theirs) => (theirs ? "partnerDeferralPct" : "k401DeferralPct");
const employer = (t, theirs) => (theirs ? t.partnerMatch + t.partnerProfitSharing : t.k401EmployerMatch + t.profitSharing);
/* The percent of someone's pay their plan can get at all. Social Security and Medicare tax, an HSA and health insurance come out of the
   same pay, and what they and the employer put in together can't pass it (IRS, 401(k) contribution limits). */
function payRoom(t, theirs) {
  const pay = theirs ? t.partnerIncome : t.yourIncome, hsa = Math.min(t.hsaIn, t.yourIncome), health = Math.min(t.healthPremium, Math.max(0, t.yourIncome - hsa)), rest = theirs ? pay - t.partnerHsaIn - (t.healthPremium - health) : pay - hsa - health;
  const left = rest * (1 - 0.0765 - t.statePayroll / (t.yourIncome + t.partnerIncome)) - (theirs ? 0 : t.k457Annual);
  return Math.max(0, Math.floor((Math.min(left, pay - employer(t, theirs)) / pay) * 1000) / 10);
}
/* The percent that gets someone's full match, or 0 when there's none left to get. */
export const matchPct = (t, p, theirs) => (!theirs ? (t.matchGap > 1 ? t.k401FullMatchPct : 0) : t.partnerMatchGap > 1 ? Math.round((num(p.partnerDeferralPct) + t.partnerNeedMoreDeferralPct) * 10) / 10 : 0);
/* The most of their pay worth putting in, as a percent, with the match filled on the way. Past the yearly total, or inside a 457(b)'s one
   limit, more of their own money pushes the employer's out, so it stops before that. why: what stopped it short of the yearly limit. */
export function planMost(state, theirs) {
  const path = PATH(theirs), t0 = taxOf(state), full = matchPct(t0, state.profile, theirs), from = Math.max(num(state.profile[path]), full && matchMost(state, theirs, full)), t = full ? taxOf(put(state, path, from)) : t0;
  const pay = theirs ? t.partnerIncome : t.yourIncome, limit = theirs ? t.partnerK401Limit : t.k401Limit; if (!(pay > 0 && limit > 0)) return { to: 0 };
  const now = employer(t, theirs), room = payRoom(t, theirs), whole = limitPct(pay, limit), top = Math.min(whole, room), keeps = (v) => employer(taxOf(put(state, path, v)), theirs) >= now - 1;
  if (top <= from || keeps(top)) return { to: top, why: room < whole ? "pay" : "" };
  let lo = Math.round(from * 10), hi = Math.round(top * 10); while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (keeps(mid / 10)) lo = mid; else hi = mid; }
  return { to: lo / 10, why: "employer" };
}
/* The match is worth reaching for while each step up still brings more of it. In a 457(b) it can stop before the plan's last matched percent. */
export function matchMost(state, theirs, to) {
  const path = PATH(theirs), from = num(state.profile[path]), at = (v) => employer(taxOf(put(state, path, v / 10)), theirs); to = Math.min(to, payRoom(taxOf(put(state, path, to)), theirs)); const top = Math.round(to * 10);
  if (top - from * 10 < 1 || at(top) > at(top - 1) + 0.005) return to;
  let lo = Math.round(from * 10), hi = top; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at(mid) > at(mid - 1) + 0.005) lo = mid; else hi = mid; }
  return at(lo) >= at(top) + 1 ? lo / 10 : to;
}
/* How this year's IRA money can go in, by the income `end` leaves. Inside the Roth range only part of it can go straight in (IRS Pub. 590-A,
   worksheet 2-2), and the backdoor takes all of it. Pre-tax IRA money already there (pre) makes part of a backdoor taxable, SEP and SIMPLE
   plans included (Form 8606). When that's half of it or more, to stops at what can go straight in. */
export function iraWay(t, state, theirs, end = t) {
  const p = state.profile, cap = Math.round(theirs ? t.partnerIraLimit : t.iraLimit), [lo, hi] = end.rothPhaseOut, under = hi - Math.round(end.magiBeforeIra);   // whole dollars, as on the worksheet, and divided last so a limit that comes out even isn't rounded up
  if (theirs ? end.partnerIraTraditional && end.partnerIraDeductLimit > 0 : end.iraTraditional && end.iraDeductShare > 0) return { label: "Traditional IRA", to: cap, cap, direct: cap };
  const direct = under >= hi - lo ? cap : under <= 0 ? 0 : Math.min(cap, Math.max(200, Math.ceil((cap * under) / (hi - lo) / 10) * 10)); if (direct >= cap) return { label: "Roth IRA", to: cap, cap, direct };
  const yours = within(state, () => C.preTaxIraYou(p)), sep = (type, v) => (["sep", "simple"].includes(type) ? num(v) : 0), pre = theirs ? within(state, () => C.tradIraHousehold(p)) - yours + sep(p.partnerPlanType, p.partnerK401Balance) : yours + sep(p.planType, p.k401Balance);
  return pre >= cap ? { label: "Roth IRA", to: direct, cap, direct, pre } : { label: "Backdoor Roth IRA", to: cap, cap, direct, ...(pre >= 1 && { pre }) };
}
/* How much of a year's amount is worth putting in: a backdoor no bigger than the pre-tax money beside it would be mostly taxed. */
export const iraWorth = (way, amount) => (way.pre && amount > way.direct && amount <= way.pre ? way.direct : amount);
/* How much of a backdoor that money makes taxable, and why. Nothing when it's under 1%. */
export const taxedWhy = (way, theirs, amount = way.cap) => { const part = way.pre ? (way.pre / (way.pre + amount)) * 100 : 0; return part >= 1 ? `about ${pct(part)} taxed, because ${theirs ? "your partner already has" : "you already have"} ${money(way.pre)} in pre-tax IRA money` : ""; };
/* What a year's amount goes in as. The backdoor is only for more than can go straight in. */
export const goesIn = (way, amount) => (way.label === "Backdoor Roth IRA" && way.direct > 0 && amount <= way.direct ? "Roth IRA" : way.label);
