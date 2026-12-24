/* The dates ahead: when each debt is gone, each goal is due, and an age changes the rules or your income.
   Every date comes from numbers already entered. A date that would rest on a missing one is left out, never guessed.
   Cairn knows an age but not a birthday, so dates set by an age are to the year. Rules and their sources: docs/SOURCES.md. */
import { C, model, num, money, short, pct } from "./engine.js";
import { missing, noPay, rateUnknown, retired } from "./fields.js";

const MARKS = [1e5, 2.5e5, 5e5, 1e6, 2e6, 3e6, 5e6, 1e7];
const month = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + n, 1); };
const named = (n) => month(n).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const joined = (list) => list.length < 3 ? list.join(" and ") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];

/* at: months from now, for the order. when: the date in words. age: how old you'll be, once Cairn knows how old you are. */
const cache = new WeakMap();
export function datesAhead(state) {
  if (!cache.has(state)) cache.set(state, build(state));
  return cache.get(state);
}
function build(state) {
  const m = model(state), p = m.p, t = m.tax, out = [], old = missing(state, "retirement").includes("age") ? 0 : num(p.age), joint = p.filingStatus === "mfj";
  const put = (id, at, when, title, detail) => out.push({ id, at, when, title, detail: detail.filter(Boolean).join(" ") });
  /* On a known month. */
  const on = (id, at, title, detail) => at >= 0 && put(id, at, named(at), title, detail);
  /* At an age. On average that birthday is half a year before the anniversary of today. whose: the partner's, when it's theirs. */
  const turning = (id, age, title, detail, whose) => {
    const now = whose ? num(p.partnerAge) : old; if (!now || age <= now) return;
    const at = Math.round((age - now) * 12) - 6;
    put(id, at, `${whose ? `When they're ${age}` : `At ${age === 59.5 ? "59½" : age}`}, about ${month(at).getFullYear()}`, title, detail);
  };

  /* Debts, on the same schedule as Goals and debts. One without its rate or minimum would move every date after it. */
  const others = state.debts.filter((d) => num(d.balance) > 0 && d.id !== p.mortgageDebtId), extra = num(p.debtExtraMonthly);
  if (others.length && !others.some((d) => rateUnknown(d) || !num(d.minPayment))) {
    const { gone, months } = m.debt.avalanche;
    if (months < 600) gone.forEach((d, i) => {
      const next = gone[i + 1], frees = others.reduce((a, x) => a + num(x.minPayment), 0) + extra;
      if (next && next.months === d.months) return;   // gone the same month: the last of them says it
      const same = gone.filter((x) => x.months === d.months).map((x) => x.name);
      on("debt_" + d.id, d.months, `${joined(same)} paid off`, [next ? `What you were paying on it goes to ${next.name} from then on.` : `That frees up ${money(frees)} a month.`]);
    });
  }
  const home = m.mortgage && m.mortgage.ok && num(m.mortgage.balance) > 0 && num(m.mortgage.payment) > 0 && !rateUnknown(state.debts.find((d) => d.id === p.mortgageDebtId) || {}) ? m.mortgage : null;
  if (home) on("mortgage", (home.fast || home.base).months, "Mortgage paid off", [`That frees up ${money(home.payment + home.extra)} a month${home.extra > 0 && home.monthsSooner > 0 ? `, sooner because of the extra ${money(home.extra)}` : ""}.`]);

  /* Goals and college. */
  for (const g of m.goals.list) if (g.months != null && !g.pastDue && g.amount > 0) on("goal_" + g.id, g.months, g.label, [g.funded ? `The ${money(g.amount)} is saved.` : g.months > 0 && g.monthly ? `${money(g.amount)}. Saving ${money(g.monthly)} a month gets you there.` : `${money(g.remaining)} still to save.`]);
  for (const k of m.goals.college.kids) if (k.months > 0) on("college_" + k.i, k.months, `${k.name} starts college`, [k.monthly ? `Saving ${money(k.monthly)} a month covers the part you'd pay.` : "The part you'd pay is covered."]);

  /* This year's IRA and HSA room lasts until the tax deadline in April. */
  const works = !noPay(state) && !missing(state, "taxes").length, today = new Date(), last = (t.year + 1 - today.getFullYear()) * 12 + 3 - today.getMonth();
  if (works) {
    const said = (k) => !state.answered || state.answered["profile." + k], room = [said("iraAnnualContrib") && t.iraLimit - num(p.iraAnnualContrib) >= 100 ? `${money(t.iraLimit - num(p.iraAnnualContrib))} in an IRA` : "", t.hsaEligible && said("hsaAnnualContrib") && t.hsaGap >= 100 ? `${money(t.hsaGap)} in an HSA` : ""].filter(Boolean);
    if (room.length && (last > 0 || today.getDate() <= 15)) on("deadline", last, `Last chance to add to ${t.year}'s accounts`, [`You have room for ${joined(room)}. It closes at the tax deadline, usually April 15.`]);
    const raise = num(p.raiseYear) - today.getFullYear(); if (num(p.raisePay) > 0 && raise > 0) put("raise", raise * 12 - today.getMonth(), String(num(p.raiseYear)), "Your raise", [`Your pay goes to ${money(p.raisePay)}.`]);
  }

  if (!old) return out.sort((a, b) => a.at - b.at);
  const ready = !missing(state, "retirement").length, done = retired(state), g = m.goal, stop = done || missing(state, "retirement").includes("retireAge") ? 0 : num(p.retireAge), irs = C.getActiveIrs(), plan = C.planName(p), atWork = (age) => works && !done && (!stop || stop > age);
  const own = m.totals.k401 + m.totals.ira > 0 || t.k401EmployeeAnnual > 0 || num(p.iraAnnualContrib) > 0, workplace = ["401k", "403b", "tsp", "457b"].includes(p.planType), simple = p.planType === "simple";

  /* What you have, passing round numbers. Same steady growth as the projection on Plan. */
  if (ready && !done) MARKS.filter((v) => v > m.totals.totalInvestments && v <= g.projected).slice(0, 3).forEach((v) => {
    const i = g.trajectory.findIndex((x) => x.invested >= v); if (i < 1) return;   // only spare cash gets there, and that isn't invested
    const a = g.trajectory[i - 1], b = g.trajectory[i], at = Math.round((i - 1 + (v - a.invested) / (b.invested - a.invested)) * 12);
    put("mark_" + v, at, `About ${month(at).getFullYear()}`, `Your investments pass ${short(v).replace(".00", "")}`, [`At ${pct(g.realReturnPct, 1)} growth a year after inflation, adding what you add now.`]);
  });

  /* Ages that raise what you can save. */
  if (atWork(50)) { const more = [workplace && `${money(irs.k401CatchUp50)} more a year in your ${plan}`, simple && `${money(irs.simpleCatchUp50)} more a year in your ${plan}`, `${money(irs.iraCatchUp50)} more in an IRA`].filter(Boolean); turning("catchup", 50, "You can save more", [`The year you turn 50, the limits rise. You can put ${joined(more)}, going by ${irs.year}'s limits.`, workplace && num(p.income) > irs.rothCatchUpWageThreshold ? `At your pay, the extra in your ${plan} has to go in as Roth.` : ""]); }
  if (atWork(55) && t.hsaEligible) turning("hsa55", 55, "Your HSA limit rises", [`The year you turn 55, you can add ${money(irs.hsaCatchUp55)} more a year.`]);
  if (atWork(60) && (workplace || simple)) turning("super", 60, "Your highest saving years", [`From 60 to 63 the extra amount in your ${plan} goes up again, to ${money(simple ? irs.simpleCatchUp60to63 : irs.k401CatchUp60to63)} a year.`]);

  /* When the money opens up. An employer plan has no early withdrawal tax after leaving at 55 or later; a government 457(b) never does. */
  if (ready && stop > old) {
    const early = stop < 59.5 && own ? (stop >= 55 && ["401k", "403b", "tsp"].includes(p.planType) ? `Leaving work the year you turn 55 or later means the ${plan} at that job has no 10% early withdrawal tax. An IRA still does until 59½, so moving that money into one brings it back.` : p.planType === "457b" ? "A government 457(b) has no 10% early withdrawal tax once you leave that job. Most other retirement accounts do until 59½." : g.early ? `Until 59½, most retirement accounts charge a 10% tax for taking money out early. You'd need about ${money(g.early.need)} before then, and about ${money(g.early.reach)} is on course to be free of it, so your odds count the tax on the rest.` : "Until 59½, most retirement accounts charge a 10% tax for taking money out early. What you're on course to have outside them covers those years.") : "";
    turning("retire", stop, "You stop working", [`You're on course for ${short(g.projected)}, and enough is about ${short(g.targetNestEgg)}, both in today's dollars.`, early]);
  }
  if (own) turning("open", 59.5, "Your retirement accounts open up", ["You can take money out without the 10% tax on early withdrawals. Pre-tax money is still taxed as income."]);
  if (num(p.pensionMonthly) > 0 && num(p.pensionAge) > 0) turning("pension", num(p.pensionAge), "Your pension starts", [`${money(p.pensionMonthly)} a month.${g.pensionFlat ? " It stays at that while prices rise, so it buys less each year." : ""}`]);
  turning("medicare", 65, "Medicare", ["You can sign up from 3 months before the month you turn 65 until 3 months after it. Cover from a job you still have usually lets you wait.", stop && stop < 65 && num(p.preMedicareYearly) > 0 ? `It replaces the ${money(p.preMedicareYearly)} a year set aside for health cover.` : ""]);
  const ss = g.ssInfo, sure = ss.fromStatement || !missing(state, "taxes").length; if (p.includeSS && sure && ss.you > 0) turning("ss", ss.claimAge, "Social Security starts", [`${money(ss.you / 12)} a month in today's dollars${ss.fromStatement ? "" : ", estimated from your pay"}.`]);
  const rmd = ready && m.rmd.schedule[0]; if (rmd && rmd.rmd >= 1) turning("rmd", m.rmd.rmdStartAge, "Required withdrawals start", [`About ${money(rmd.rmd)} the first year. The IRS makes you take it from pre-tax accounts.`]);

  /* Your partner's own dates. */
  if (joint && num(p.partnerAge) > 0) {
    if (num(p.partnerRetireAge) > 0 && num(p.partnerIncome) > 0) turning("their_retire", num(p.partnerRetireAge), "Your partner stops working", ["Their pay helps cover your spending until then."], true);
    turning("their_medicare", 65, "Medicare for your partner", ["The same 7 months to sign up, around the month they turn 65."], true);
    if (p.includeSS && ss.partner > 0) turning("their_ss", ss.partnerClaimAge, "Your partner's Social Security starts", [`${money(ss.partner / 12)} a month in today's dollars.`], true);
  }
  for (const x of out) x.age = Math.floor(old + (x.at + 6) / 12);
  return out.filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
}

/* The same dates under headings: this year and the four after it, then by the age you'll be. */
export function chapters(list) {
  const out = [], put = (title, x) => { const last = out[out.length - 1]; if (last && last.title === title) last.items.push(x); else out.push({ title, items: [x] }); };
  for (const x of list) put(x.at < 60 ? "The next five years" : x.age == null ? "Later" : `In your ${Math.floor(x.age / 10) * 10}s`, x);
  return out;
}
