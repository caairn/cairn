/* The paycheck helper: what to type on a payroll site for a change, and what it does to each check.
   A percent of pay takes the same share of every check, so a year's figures divide evenly across them. The tax part is
   the year's change in tax spread the same way, which is close to what withholding does but not exact. */
import { C, model, within, patched, num } from "./engine.js";
import { planMost } from "./room.js";

const cents = (v, up) => (up ? Math.ceil(v * 100 - 1e-6) : Math.floor(v * 100 + 1e-6)) / 100, tenth = (v) => Math.ceil(v * 10 - 1e-6) / 10;
/* Changes made through payroll, by the input they set. pct: entered as a percent of pay, otherwise in dollars. */
const KINDS = {
  k401DeferralPct: { pct: true, every: "payPeriods", name: (t) => t.planName, pay: (t) => t.yourIncome, limit: (t) => t.k401Limit, put: (t) => t.k401EmployeeAnnual, match: (t) => t.k401EmployerMatch, full: (t) => t.k401FullMatchPct },
  partnerDeferralPct: { pct: true, every: "partnerPayPeriods", theirs: true, name: (t) => t.partnerPlanName, pay: (t) => t.partnerIncome, limit: (t) => t.partnerK401Limit, put: (t) => t.partnerK401Employee, match: (t) => t.partnerMatch },
  hsaAnnualContrib: { every: "payPeriods", name: () => "HSA", pay: (t) => t.yourIncome, limit: (t) => t.hsaLimit, put: (t) => t.hsaIn, match: () => 0 },
};
export const paidThrough = (patch) => Object.keys(patch || {}).map((k) => k.replace("profile.", "")).find((k) => KINDS[k]);

/* Paychecks still to come this year, from the calendar. Off by one at most, so people can correct it. */
export function checksLeft(every, today = new Date()) {
  const y = today.getFullYear(), days = Math.round((Date.UTC(y, 11, 31) - Date.UTC(y, today.getMonth(), today.getDate())) / 864e5), months = 11 - today.getMonth();
  return every === 12 ? months + 1 : every === 24 ? months * 2 + (today.getDate() < 15 ? 2 : 1) : Math.floor(days / (364 / every));
}

/* patch: the change. rest: {soFar, left} aims for the yearly limit in what's left of this year instead of a full one.
   Null when the change isn't made through payroll. Per-check amounts wait until it's known how often you're paid. */
export function paycheck(state, patch, rest) {
  const key = paidThrough(patch);
  if (!key) return null;
  const k = KINDS[key], next = patched(state, patch), a = model(state).tax, b = within(next, () => C.computeTaxProfile(next.profile)), every = num(state.profile[k.every]);
  const limit = k.limit(b), filling = k.put(b) >= limit - 1, now = k.put(a), then = k.put(b), check = every ? k.pay(b) / every : 0;
  // What a dollar put in takes out of take-home pay, once tax has paid its share.
  const cost = then !== now ? (a.estTakeHomeAnnual - b.estTakeHomeAnnual) / (then - now) : 1;
  const out = { key, pct: !!k.pct, theirs: !!k.theirs, name: k.name(b), field: k.every, every, limit, filling, year: b.year, enter: k.pct ? num(next.profile[key]) : then };
  if (every) {
    let put = then / every;
    if (rest && rest.left > 0) {
      const need = Math.max(0, limit - num(rest.soFar)) / rest.left;
      put = Math.min(check, need);
      Object.assign(out, { short: need > check, enter: k.pct ? Math.min(100, tenth((need / Math.max(1, check)) * 100)) : 0 });
    }
    Object.assign(out, { from: now / every, to: cents(put, !filling), match: [k.match(a) / every, k.match(b) / every], home: -(put - now / every) * cost });
    if (!k.pct) out.enter = out.to;
  }
  // Sites that take only whole numbers: up to keep a full match, down so a maxed plan (and its match) lasts all year,
  // or when a whole percent more is past what fits.
  if (k.pct && out.enter % 1) { const full = filling || Math.ceil(out.enter) > planMost(next, k.theirs).to, whole = full || rest ? Math.floor(out.enter) : Math.ceil(out.enter); if (!full || whole >= num(k.full && k.full(b))) out.whole = whole; }
  const roth = key === "k401DeferralPct" ? b.k401RothContribShare : 0;
  if (roth > 0) out.roth = roth;
  if (key === "k401DeferralPct" && b.mandatoryRothCatchUp && then > limit - b.k401CatchUp + 1) out.rothCatchUp = then - (limit - b.k401CatchUp);
  return out;
}
