/* The monthly check-in (src/core/checkin.js) against sums worked out by hand: where the plan's line goes, what counts as put in and
   what as the market, the one thing to do, and how check-ins are saved. Today is Dec 21, 2026. */
import { createRequire } from "node:module";
import { load, check, done, setToday } from "./core.mjs";

const M = await load(`export * from "./core/store.js"; export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/checkin.js"; export * from "./core/extras.js"; export * from "./core/fields.js";`);
const DAY = 864e5, now = Date.now(), near = (a, b, by = 1) => Math.abs(a - b) <= by, all = createRequire(import.meta.url)("./households.cjs").list.map((s, i) => [i, M.C.normalizeState(s === "__sample" ? M.sampleState("light") : s)]);
const person = (profile, more = {}) => M.C.normalizeState({ onboarded: true, _updatedAt: now, answered: Object.fromEntries(Object.keys(profile).map((k) => ["profile." + k, 1])), profile, holdings: [], debts: [], ...more });
/* $80,000 of pay, 5% in and 5% matched: $8,000 a year going in, at 5% growth. With prices rising 2%, that's 7.1% on a statement. */
const base = { age: 40, retireAge: 65, filingStatus: "single", stateCode: "OH", income: 80000, essentialMonthly: 2500, totalMonthly: 4000, cash: 20000, planType: "401k", k401Balance: 40000, k401DeferralPct: 5, k401MatchRatePct: 100, k401MatchCapPct: 5, goalAnnualSpend: 45000, planReturnPct: 5, risk: "moderate", hsaType: "none", planMonthlyContrib: 0 };
/* Someone whose starting point is some days back, then a check-in now. */
const from = (days, profile = {}, more = {}) => { const s = person({ ...base, ...profile }, more); return { ...s, checkins: [{ ...M.checkedIn(s, {}, now)[0], at: now - days * DAY }] }; };
const visit = (s, patch, went, at = now) => { const next = M.patched(s, patch); return { ...next, checkins: M.checkedIn(next, went, at) }; };
const bal = (v) => ({ "profile.k401Balance": v }), last = (s) => s.checkins[s.checkins.length - 1];

/* The plan's line. */
{ const s = from(60); check("what goes in a year", M.flow(s), 8000); check("and in 60 days", near(M.goingIn(s, now - 60 * DAY, now), 8000 * 60 / 365.25, 0.01), true);
  const x = visit(s, bal(41500), { said: "yes" }), r = last(x), want = 40000 * 1.071 ** (60 / 365.25) + 8000 * 60 / 365.25;   // 40,453 + 1,314 = 41,767
  check("the plan after 60 days", [r.plan, near(r.plan, want), r.due], [41767, true, 1314]);
  const o = M.outcome(x); check("the parts", o.rows.map((k) => k.v), [40000, 1314, 186]); check("what the plan hoped for from the market", near(o.hoped, 453), true); check("within half a month's savings is on plan", [o.gap, o.verdict, o.title, o.todo.title], [-267, "near", "You're right on your plan", "Nothing to change"]); }
{ const s = from(365.25), x = visit(s, bal(60000), { said: "yes" }), g = M.model(s).goal; check("a year on matches the forecast on Retirement, in that year's dollars", [near(last(x).plan - 8000, (g.trajectory[1].invested - g.annualContrib) * 1.02), g.trajectory[1].invested], [true, 50000]); check("ahead", M.outcome(x).title, "You're $9,160 ahead of your plan"); }
{ const one = visit(from(60), bal(38000), { said: "yes" }, now - 30 * DAY), two = visit(one, bal(39000), { said: "yes" }), r = last(two), want = one.checkins[1].plan * 1.071 ** (30 / 365.25) + 8000 * 30 / 365.25;
  check("the next one carries on from the plan, not from the balance", [near(r.plan, want), two.checkins.length], [true, 3]); check("behind is said plainly", [M.outcome(two).verdict, /the gap is the market/i.test(M.outcome(two).todo.text)], ["behind", true]);
  const w = M.sinceStart(two); check("since the start adds up too", [w.rows.slice(1).reduce((a, k) => a + k.v, w.rows[0].v), w.rows[1].v], [39000, r.due + one.checkins[1].due]); }
/* A raise in what goes in counts from the day it was made: 20 days at $8,000 a year, then 40 at $12,000. */
{ const day = (n) => { const d = new Date(now - n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }, s = { ...from(60), history: [{ d: day(70), nw: 1, in: 8000 }, { d: day(40), nw: 1, in: 12000 }] };
  check("a raise counts from its day", near(M.goingIn(s, now - 60 * DAY, now), (8000 * 20 + 12000 * 40) / 365.25, 12000 / 365.25), true); }

/* What went in, and the one thing to do. */
{ const x = visit(from(60), bal(39900), { said: "less", by: -1200 }), o = M.outcome(x); check("less went in", [o.rows[1].v, o.rows[1].sub, o.rows.slice(1).reduce((a, k) => a + k.v, 40000)], [114, "$1,200 less than planned", 39900]); check("so make it up over a year", [o.todo.title, /in 12 months and fits what you have left/.test(o.todo.text)], ["Put in $100 more a month", true]);
  const tight = visit(from(60, { totalMonthly: 5000 }), bal(39900), { said: "less", by: -1200 }), free = M.cashFlow(M.model(tight)).free, t = M.outcome(tight).todo; check("never more than the month has", [free > 5 && free < 100, Number(t.title.replace(/\D/g, "")) <= free], [true, true]);
  const none = visit(from(60, { totalMonthly: 6000 }), bal(39900), { said: "less", by: -1200 }); check("nor from nothing", [M.outcome(none).todo.title, /nothing is left over/.test(M.outcome(none).todo.text)], ["Get back to your usual amount", true]);
  const lucky = visit(from(60), bal(43500), { said: "less", by: -300 }); check("a market that made up for it leaves nothing to do", M.outcome(lucky).todo.title, "Nothing to change");
  const blank = visit(from(60), bal(37000), {}); check("not saying keeps it an estimate", [M.outcome(blank).rows[1].sub, /^If you put in what you planned/.test(M.outcome(blank).todo.text)], ["Estimated from your plan", true]); }
{ const card = [{ id: "c", name: "Visa", balance: 2000, apr: 24, minPayment: 60 }], x = visit(from(30, {}, { debts: card }), { ...bal(41000), debts: [{ ...card[0], balance: 2600 }] }, { said: "yes" }), o = M.outcome(x); check("a debt that grew", [o.todo.title, o.todo.text, o.owe], ["Stop a debt from growing", "Visa went up $600 since Nov 21. At 24%, that adds about $144 of interest a year.", 600]); }
{ const s = from(30), x = visit(s, bal(41000), { said: "yes" }); x.checkins[0].odds = 83.2; x.checkins[1].odds = 78.4; check("odds that fell under 80%", [M.outcome(x).todo.title, /from 83\.2% to 78\.4%/.test(M.outcome(x).todo.text)], ["See what gets you back to 80%", true]); }
{ const s = visit({ ...from(60), debts: [{ id: "v", name: "Visa", balance: 2000, apr: 24, minPayment: 60 }] }, bal(39900), { said: "less", by: -1200 }), o = M.outcome(s); check("a costly card comes before making it up", [o.todo.title, /7% APR/.test(o.todo.text)], ["Get back to your usual amount", true]); }
check("a month after Jan 31 is the end of February", M.dayOf(M.nextDay({ checkins: [{ at: new Date(2027, 0, 31, 9).getTime() }] })).startsWith("Feb 28"), true);
{ const o = M.outcome(visit(from(30), bal(410000), { said: "yes" })); check("a jump that big isn't called the market", [o.todo.title, /market did better/.test(o.todo.text)], ["Check for money that moved", false]); }
{ const o = (v) => M.outcome(visit(from(30), bal(v), { said: "yes" })).odd; check("an extra zero is questioned, a bad month isn't", [o(410000), o(4100), o(37500), o(43500)], [true, true, false, false]); }

/* Accounts that weren't there before. */
{ const old = [{ id: "x1", label: "Old 401(k)", type: "k401", owner: "you", balance: 30000 }], x = visit(from(30), { ...bal(41000), extraAccounts: old }, { said: "yes" }), o = M.outcome(x); check("one entered later isn't growth", [last(x).added, o.verdict, o.rows.map((k) => k.v).slice(1).reduce((a, v) => a + v, 40000)], [30000, "near", 71000]);
  const moved = visit(from(30), { ...bal(0), "profile.iraBalance": 40900 }, { said: "yes" }); check("a rollover isn't new money", [last(moved).added, M.outcome(moved).verdict], [0, "near"]);
  const opened = visit(from(30), { ...bal(40500), "profile.iraRothBalance": 500 }, { said: "yes" }); check("nor is an account opened with this month's savings", last(opened).added, 0); }

/* Living on savings: the plan's line goes down by what's drawn. */
{ const s = from(30, { age: 70, retireAge: 65, income: 0, planType: "none", k401Balance: 0, iraBalance: 600000, ssBenefitAt67: 2000, goalAnnualSpend: 50000 }), g = M.model(s).goal, x = visit(s, { "profile.iraBalance": 598000 }, { said: "yes" }), o = M.outcome(x);
  check("what comes out a year is the plan's own", [M.flow(s) < 0, near(-M.flow(s), g.drawForAge(70), 0.01)], [true, true]); check("and it's said that way", [o.rows[1].label, o.rows[1].v < 0, last(x).plan < 604000], ["You took out", true, true]);
  const over = visit(s, { "profile.iraBalance": 585000 }, { said: "more", by: -9000 }); check("taking out more", [M.outcome(over).rows[1].sub, M.outcome(over).todo.title], ["$9,000 more than planned", "Check what you're taking out"]); }

/* Never a guess: without what goes in there's no plan to compare with, and the line starts again once there is. */
{ const { k401DeferralPct, ...rest } = base, s0 = person(rest), s = { ...s0, checkins: [{ ...M.checkedIn(s0, {}, now)[0], at: now - 60 * DAY }] }, x = visit(s, bal(41000), {}, now - 30 * DAY), o = M.outcome(x); check("it waits", [last(x).plan, o.kind, o.title, /your 401\(k\) contribution\.$/.test(o.todo.text), M.progress(x)], [null, "wait", "You're $1,000 up since Oct 22", true, null]);
  const y = visit(x, { "profile.k401DeferralPct": 5, "profile.k401Balance": 41900 }, { said: "yes" }); check("then starts from there", [near(last(y).plan, 41000 * 1.071 ** (30 / 365.25) + 8000 * 30 / 365.25), M.outcome(y).kind, M.progress(y).points.length], [true, "plan", 2]);
  const cash = visit(from(30, { planType: "none", k401Balance: 0, k401DeferralPct: 0 }), { "profile.cash": 20700 }, {}); check("no investments, no forecast", [M.outcome(cash).kind, M.outcome(cash).title], ["plain", "You're $700 up since Nov 21"]); }

/* Keeping them. */
{ const s = visit(from(60), bal(41500), { said: "yes" }, now - 4 * DAY), again = visit(s, bal(41600), { said: "yes" }); check("a few days later it corrects the last one", [again.checkins.length, last(again).inv, M.isFix(s)], [2, 41600, true]); check("two weeks later it's a new one", visit(from(60), bal(41500), {}, now - 14 * DAY).checkins.length + 1, visit(visit(from(60), bal(41500), {}, now - 14 * DAY), bal(41600), {}).checkins.length); }
{ const s = person(base, { balancesAt: now - 20 * DAY }); check("older numbers start the line on the day they were typed", [M.startPoint(s)[0].at, M.startPoint(s)[0].inv], [now - 20 * DAY, 40000]);
  M.C.state = M.C.normalizeState({ onboarded: true, answered: {}, profile: {}, _updatedAt: now }); check("nothing entered, no start", (M.getState().checkins || []).length, 0);
  M.set("profile.cash", 5000); M.set("profile.k401Balance", 1200); M.set("profile.k401Balance", 12000); check("the first days move it", [M.getState().checkins.length, M.getState().checkins[0].inv], [1, 12000]);
  setToday("2027-01-15T17:00:00Z"); M.set("profile.k401Balance", 13000); check("after that it stays", [M.getState().checkins.length, M.getState().checkins[0].inv, M.canCheck(M.getState()), M.isDue(M.getState())], [1, 12000, true, false]); setToday("2027-01-21T18:00:00Z"); check("and a month on it's time", M.isDue(M.getState()), true); setToday("2026-12-21T17:00:00Z"); }
{ M.C.state = from(60); const before = JSON.stringify(M.getState().checkins); M.edit((d) => { d.profile.k401Balance = 41500; d.checkins = M.checkedIn(d, { said: "yes" }); }, "Check-in"); check("one undo takes a check-in back, balances and all", [M.getState().checkins.length, M.undo(), JSON.stringify(M.getState().checkins) === before, M.getState().profile.k401Balance], [2, "Check-in", true, 40000]); }
{ const s = visit(from(60), bal(41500), { said: "yes" }), back = M.C.normalizeState(JSON.parse(JSON.stringify(s))); check("saved and opened again unchanged", back.checkins, s.checkins); check("damaged ones are dropped", M.C.normalizeState({ ...s, checkins: [null, { at: 5 }, "x", s.checkins[1], s.checkins[0]] }).checkins, s.checkins); check("a save without any opens", M.C.normalizeState({ ...s, checkins: undefined }).checkins, []); }

/* Every household: balances add up to the total, the flow is the forecast's own, typed balances land where they belong, and the words hold together. */
const off = [], words = [];
for (const [i, s] of all) {
  const m = M.model(s), rows = M.rowsFor(s), own = rows.filter((r) => r.invest).reduce((a, r) => a + r.worth, 0), owe = rows.filter((r) => r.owe).reduce((a, r) => a + r.worth, 0), f = M.flow(s);
  if (!near(own, m.totals.totalInvestments) || !near(owe, m.totals.totalDebt)) off.push([i, "balances", own, m.totals.totalInvestments, owe, m.totals.totalDebt]);
  if (f != null && !M.stopped(s) && !near(f, m.goal.annualContrib)) off.push([i, "flow", f, m.goal.annualContrib]);
  for (const k of [0.6, 0.97, 1.02, 1.3]) for (const went of [{}, { said: "yes" }, { said: "less", by: -900 }, { said: "more", by: 2500 }]) {
    const typed = Object.fromEntries(rows.flatMap((r) => r.boxes).map(([key, , , v]) => [key, Math.round((v || 1000) * k * 100) / 100])), start = { ...s, checkins: [{ ...M.checkedIn({ ...s, checkins: [] }, {}, now)[0], at: now - 33 * DAY }] }, next = M.withBalances(start, typed);
    if (M.rowsFor(next).flatMap((r) => r.boxes).some(([key, , , v]) => !near(v, typed[key], 0.01))) off.push([i, "typed"]);
    next.checkins = M.checkedIn(next, went); const o = M.outcome(next), sum = o.rows.slice(1).reduce((a, r) => a + r.v, o.rows.length ? o.rows[0].v : 0);
    if (o.rows.length && sum !== o.here.inv) off.push([i, "parts", sum, o.here.inv]);
    if (o.kind === "plan" && o.gap !== Math.round(o.market - o.hoped + o.here.by)) off.push([i, "gap", o.gap, o.market - o.hoped + o.here.by]);
    const text = JSON.stringify([o.title, o.sub, o.todo, o.rows, o.notes, M.progress(next)]); if (/NaN|undefined|Infinity/.test(text) || (o.kind === "plan" && !M.progress(next))) words.push([i, text.slice(0, 200)]);
  }
}
check(`adds up in ${all.length} households`, off.slice(0, 6), []); check("no broken words", words.slice(0, 4), []);
{ const s = M.C.normalizeState(M.sampleState("light")), o = M.outcome(s); check("the sample ends on its own balances", [last(s).inv, last(s).cash, last(s).owe, o.verdict, near(o.prev.cash, 20800)], [Math.round(M.model(s).totals.totalInvestments), 22000, 16000, "ahead", true]); check("the same balances as in What changed", [o.prev.b.k401Balance, o.prev.b["d|d_card"], last(s).odds], [s.marks[0].profile.k401Balance, 5900, Math.round(M.model(s).mc.successRatePct * 10) / 10]); }
done("Check-in");
