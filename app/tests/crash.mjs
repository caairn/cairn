/* A crash, now or the year someone stops, and Overview's line with Plan's steps in it.
   The odds are checked against a simulation written here from the rules in docs/SOURCES.md, with its own random numbers. */
import { createRequire } from "node:module";
import { load, check, done } from "./core.mjs";

const { list } = createRequire(import.meta.url)("./households.cjs");
const { C, sampleState, blankState, model, within, clone, patched, missing, crash, moved, oddsAfter, badYear, withSteps, checklist, mark, spareItem, splitSpare, cashFlow, markAge, oddsPct, ask } = await load(`import "./core/engine.js"; export const C = window.Cairn; export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/fields.js"; export * from "./core/crash.js"; export * from "./core/heading.js"; export * from "./core/plan.js"; export { cashFlow, markAge } from "./core/extras.js"; export { splitSpare } from "./core/spare.js"; export { ask } from "./pebble/brain.js";`);
const near = (want, by) => (got) => Math.abs(got - want) <= by, all = list.map((h) => C.normalizeState(h === "__sample" ? sampleState() : clone(h))), ready = all.map((s, i) => [s, i]).filter(([s]) => !missing(s, "retirement").length && model(s).totals.totalInvestments > 0), sample = all[0];

/* 2008 by hand: US stocks -37%, international -43.6%, bonds +5.2%, with 30% of the stocks abroad. 50% in stocks at retirement, 20 less when conservative and 10 more for growth. */
for (const [risk, want] of [["moderate", -0.37 * 35 - 0.436 * 15 + 0.052 * 50], ["conservative", -0.37 * 21 - 0.436 * 9 + 0.052 * 70], ["growth", -0.37 * 42 - 0.436 * 18 + 0.052 * 40]]) check(`2008 on the ${risk} mix at retirement`, C.crashAt({ ...sample.profile, risk }, sample.profile.retireAge), near(want, 1e-9));

/* The year itself, by hand: what's there when they stop, less that year's withdrawal, times what's left of it. Every run gets the same year, so the middle and the poor markets each follow it exactly. */
{ const m = model(sample), g = m.goal, i = m.mc.ages.indexOf(58), hit = crash(sample, "stop"), after = hit.mc, by = 1 - 0.1689;
  check("nothing changes before the crash", [after.p10, after.p50, after.p90].map((a) => a.slice(0, i + 1)), [m.mc.p10, m.mc.p50, m.mc.p90].map((a) => a.slice(0, i + 1)));
  for (const k of ["p10", "p50", "p90"]) check(`the year of the crash, ${k}`, after[k][i + 1], near((m.mc[k][i] - g.drawForAge(58)) * by, 1)); }

/* The same plan in another simulation: lognormal years around the plan's return, swinging 4% a year for bonds up to 17% for stocks, on a mix that eases from 85% stocks to 50% at retirement and 45% after.
   The app's own 600 runs move by a point or two with the draw, so eight sets of them are compared with 12,000 here. */
const random = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function simulate(state, { fell = 0, adds } = {}) {
  const m = model(state), g = m.goal, p = m.p, next = random(20261231), end = C.planToAge(), shift = { conservative: -20, growth: 10 }[p.risk] || 0;
  const years = Array.from({ length: end - g.age }, (_, i) => { const left = p.retireAge - (g.age + i), w = Math.min(95, Math.max(20, Math.round(left >= 25 ? 85 : left >= 0 ? 50 + (35 * left) / 25 : 45) + shift)) / 100, r = 1 + g.realReturnPct / 100, spread = (0.04 + 0.13 * w) / r, v = Math.log((1 + Math.sqrt(1 + 4 * spread * spread)) / 2); return { mu: Math.log(r), sd: Math.sqrt(v) }; });
  let lasted = 0; const N = 12000, stop = g.retireAge - g.age, put = years.map((_, i) => (i < stop ? (adds || g.contribAt)(i + 1) : 0)), out = years.map((_, i) => (i < stop ? 0 : g.drawForAge(g.age + i))), at = [];
  for (let r = 0; r < N; r++) {
    let bal = m.totals.totalInvestments, cash = g.spareCash, ok = true;
    for (let i = 0; i < years.length && ok; i++) {
      const z = Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()), grow = i === stop && fell ? 1 + fell / 100 : Math.exp(years[i].mu + years[i].sd * z);
      if (i < stop) bal = bal * grow + put[i]; else if (bal + cash < out[i]) ok = false; else { cash -= Math.max(0, out[i] - bal); bal = Math.max(0, bal - out[i]) * grow; }
      if (i === stop - 1) at.push(bal + cash);
    }
    if (ok) lasted++;
  }
  return { odds: (lasted / N) * 100, middle: at.sort((a, b) => a - b)[Math.floor(at.length / 2)] };
}
const eight = (fn) => { let sum = 0; for (let k = 0; k < 8; k++) { C.ui.mcRunNonce = k; sum += fn(); } C.ui.mcRunNonce = 0; return sum / 8; };
for (const i of [0, 5, 7, 12, 23, 26]) {
  const s = all[i], stop = crash(s, "stop"), now = moved(s, badYear(model(s)).dollars), run = (x, c) => within(x, () => C.computeMonteCarlo(x.profile, model(x).totals, 600, { quiet: true, crash: c }).successRatePct), hit = { age: model(s).goal.retireAge, pct: stop.pct };
  check(`household ${i}, no crash`, eight(() => run(s)), near(within(s, () => simulate(s)).odds, 2));
  check(`household ${i}, a crash when they stop`, eight(() => run(s, hit)), near(within(s, () => simulate(s, { fell: stop.pct })).odds, 2));
  check(`household ${i}, a crash now`, eight(() => run(now)), near(within(now, () => simulate(now)).odds, 2));
}

/* A crash now takes the same share out of every account and nothing out of cash, debts or what was paid. The saved numbers don't move. */
for (const [s, i] of ready) {
  const m = model(s), was = JSON.stringify(s), y = badYear(m), n = model(moved(s, y.dollars)), hit = crash(s, "now"), stop = m.goal.years ? crash(s, "stop") : null, t = m.totals, u = n.totals, share = u.totalInvestments / t.totalInvestments;
  check(`household ${i}, what a crash now leaves`, u.totalInvestments, near(t.totalInvestments + y.dollars, 1));
  check(`household ${i}, the rest stays`, [u.cash, u.totalDebt, u.brokeragePaid, u.homeValue], [t.cash, t.totalDebt, t.brokeragePaid, t.homeValue]);
  check(`household ${i}, each account falls alike`, ["k401", "ira", "hsa", "brokerageVal"].every((k) => Math.abs(u[k] - t[k] * share) < 1), true);
  // Counting the fall against the total alone left the pre-tax money whole, so someone with a third of it in a Roth was taxed as if none of it was.
  check(`household ${i}, taking money out isn't taxed any harder`, n.goal.preTaxShare, (v) => v <= m.goal.preTaxShare + 0.11);
  check(`household ${i}, the odds alone match the chart's`, [hit.odds, stop && stop.odds], [hit.mc.successRatePct, stop && stop.mc.successRatePct]);
  check(`household ${i}, a crash never helps`, [hit, stop].filter(Boolean).every((x) => x.odds <= m.mc.successRatePct + 0.4 && x.safe <= m.safe.spend), true);
  for (const [name, x, on] of [["now", hit, "now"], ["stop", stop, "stop"]]) if (x && x.safe > 0) check(`household ${i}, what's safe to spend counts a crash ${name}`, [x.safe, x.safe + 1500].map((v) => crash(patched(s, { "profile.goalAnnualSpend": v }), on).odds >= 85), [true, false]);
  check(`household ${i}, the saved numbers stay`, JSON.stringify(s), was);
}

/* Overview's upper line is the open steps, followed over the years: spare money goes to cash, debts and goals first, then into accounts. On an average path it has to come to what the spare money step says of itself. */
for (const [s, i] of ready) {
  const m = model(s), steps = checklist(s).open.filter((x) => x.tries && x.patch), spare = steps.find((x) => x.split), w = withSteps(s); if (!w.mc) { check(`household ${i}, no line without a step`, !spare && !steps.some((x) => cashFlow(model(patched(s, x.patch))).free > -5), true); continue; }
  const k = m.mc.ages.indexOf(markAge(m)), gain = w.mc.p50[k] / m.mc.p50[k];
  if (spare && steps.every((x) => x === spare || x.id === "act_match")) check(`household ${i}, the graph and the spare money step agree`, gain, near(spare.split.projected.then / spare.split.projected.now, 0.06));
  if (!spare && w.left === "budget") check(`household ${i}, left out only what the budget can't cover`, steps.some((x) => { const f = cashFlow(model(patched(s, x.patch))); return f.home < 1 || f.free < Math.min(-5, cashFlow(m).free - 5); }), true);
  check(`household ${i}, steps never lower it`, gain >= 0.999 && w.mc.successRatePct >= m.mc.successRatePct - 0.4, true);
}
/* Doing the steps the way Plan does, one after another, never takes their gain off the graph: it was a promise. */
for (const [s, i] of ready) {
  const top = (x) => { const m = model(x), k = m.mc.ages.indexOf(markAge(m)), w = withSteps(x).mc; return Math.max(m.mc.p50[k], w ? w.p50[k] : 0); };
  let at = s; const was = [top(s)];
  for (let n = 0; n < 6 && model(at).goal.years; n++) { const step = checklist(at).open.find((x) => x.tries && x.patch && (x.split || cashFlow(model(patched(at, x.patch))).free > -5)); if (!step) break; const next = clone(patched(at, step.patch)); mark(next, step, "set"); at = C.normalizeState(next); was.push(top(at)); }
  check(`household ${i}, doing a step keeps what it adds`, was.every((v) => v >= was[0] * 0.995), true);
}
/* A household from blanks: only what's written here is known about it. */
const home = (p) => { const x = C.normalizeState({ ...blankState("light"), onboarded: true }), all = { filingStatus: "single", stateCode: "TX", planToAge: 95, feePct: 0.05, ...p }; return C.normalizeState({ ...x, profile: { ...x.profile, ...all }, answered: Object.fromEntries(Object.keys(all).map((k) => ["profile." + k, true])) }); };
/* Once it's set, spending more takes its toll on the line, close to what the same household would be told from the start. Money they chose to keep is left out, and not called every spare dollar. */
{ const at = (s) => { const w = withSteps(s); return { v: w.mc.p50[model(s).mc.ages.indexOf(58)], odds: w.mc.successRatePct, spare: w.spare }; }, use = (s, change) => { const x = clone(s), step = change(checklist(x).open.find((i) => i.split), x), next = clone(patched(x, step.patch)); mark(next, step, "set"); return C.normalizeState(next); }, more = (s, by) => patched(s, { "profile.totalMonthly": s.profile.totalMonthly + by });
  const set = use(sample, (i) => i);
  for (const by of [500, 1000]) { const late = at(more(set, by)), fresh = at(more(sample, by)); check(`spending $${by} more once it's set lowers the line`, late.v < at(set).v * (1 - by / 10000), true); check(`spending $${by} more once it's set, against asking fresh`, late.v / fresh.v, near(1, 0.06)); check(`spending $${by} more once it's set, the odds`, late.odds, near(fresh.odds, 5)); }
  const over = more(set, 1500), alone = { ...over, spare: { ...over.spare, debt: 0 } }; check("with nothing left over, nothing moves on once the debt is gone", at(over).v, near(at(alone).v, 1));
  const part = use(sample, (i, x) => ({ ...i, ...spareItem(splitSpare(x, { total: 600 })) })); check("every spare dollar, or part of it", [at(sample).spare, at(set).spare, at(part).spare], ["all", "all", "part"]); check("what they keep isn't in it", at(part).v < at(set).v * 0.95, true); }
/* Steps that cost money are only in it when there's money for them. Someone who hasn't said what they spend, and someone with no pay, whose take-home can't go under $0 to show the cost. */
{ const blank = home({ age: 35, retireAge: 62, income: 60000, planType: "401k", k401Balance: 60000, k401DeferralPct: 5, iraRothBalance: 10000, goalAnnualSpend: 50000 });
  check("spending left blank: that's what is missing", missing(blank, "cash").includes("totalMonthly"), true); check("spending left blank: the odds are ready", missing(blank, "retirement"), []);
  const w = withSteps(blank); check("spending left blank: no step that costs money is in it", [w.left, w.mc && within(blank, () => w.mc.p50[27] <= model(blank).mc.p50[27] * 1.001)], (x) => x[0] === "unknown" && x[1] !== false);
  const none = home({ age: 35, retireAge: 62, income: 0, iraBalance: 60000, cash: 60000, essentialMonthly: 3000, totalMonthly: 4000, hsaType: "individual", ssBenefitAt67: 1500, goalAnnualSpend: 40000 }), hsa = checklist(none).open.find((x) => x.id === "act_hsa");
  check("no pay: an HSA step is on the list and its cost doesn't show", hsa && cashFlow(model(patched(none, hsa.patch))).free >= cashFlow(model(none)).free - 5, true); check("no pay: it isn't in the graph", !withSteps(none).mc || withSteps(none).mc.p50[27] <= model(none).mc.p50[27] * 1.001, true); }
/* Bonds and cash gained in 2008. All in bonds, a year like it lifts what's there, and nothing says it fell. */
{ const bonds = home({ age: 67, retireAge: 67, income: 0, cash: 40000, iraBalance: 700000, acctMix: { ira: { kind: "mix", us: 0, intl: 0, bond: 100, cash: 0 } }, goalAnnualSpend: 55000, ssBenefitAt67: 2200, ssClaimAge: 67, totalMonthly: 4600, essentialMonthly: 3500 }), hit = crash(bonds, "now"), say = (q) => { C.state = bonds; return ask(q, { state: bonds }).map((x) => x.say).join(" "); };
  check("all in bonds, 2008 is a gain", hit.pct, near(5.2, 0.1)); check("all in bonds, the odds don't fall", hit.odds >= model(bonds).mc.successRatePct, true);
  for (const q of ["What if the market crashes?", "What if there's a crash when I retire?", "Should I sell when markets drop?"]) check(`all in bonds, Pebble on "${q}"`, say(q), (t) => !/-\d|-\$|down about/.test(t) && (/sell/.test(q) || /lift/.test(t))); }
/* Only cash: a crash has nothing to take from, now or later. */
{ const cash = home({ age: 60, retireAge: 63, income: 60000, cash: 400000, goalAnnualSpend: 40000, ssBenefitAt67: 2000, totalMonthly: 3000, essentialMonthly: 2500 }); check("only cash, nothing to take from", ["now", "stop"].map((w) => crash(cash, w).none), [true, true]); check("the sample has something to take from", ["now", "stop"].map((w) => crash(sample, w).none), [false, false]); }
/* The sample by hand: 401(k) to 6% from the start, then what the split sends to the HSA, the 401(k) and an IRA once the card, cash and the trip are done, at the lower fee. */
{ const m = model(sample), fees = patched(sample, { "profile.feePct": 0.05 }), split = checklist(sample).open.find((x) => x.split).split.stages, goals = split.map((x) => model(patched(fees, x.patch)).goal), monthly = (y) => { let sum = 0; for (let month = (y - 1) * 12; month < y * 12; month++) { const at = split.findIndex((x) => month >= x.from && month < x.to); sum += goals[at].contribAt(y) / 12; } return sum; }, last = patched(fees, split[split.length - 1].patch), mine = within(last, () => simulate(last, { adds: monthly })), w = withSteps(sample).mc;
  check("the sample's steps, the odds", w.successRatePct, near(mine.odds, 3)); check("the sample's steps, the middle at 58", w.p50[m.mc.ages.indexOf(58)] / mine.middle, near(1, 0.04)); }

/* Pebble says the same odds as Retirement. */
for (const i of [0, 7, 23]) { const s = all[i], hit = crash(s, "stop"), now = crash(s, "now"), y = badYear(model(s)), say = (q) => { C.state = s; return ask(q, { state: s }).map((x) => x.say).join(" "); }; check(`household ${i}, Pebble on a crash at retirement`, say("What if there's a crash when I retire?").includes(`last to ${hit.mc.endAge} in ${oddsPct(hit.odds)}`), true); check(`household ${i}, Pebble on a crash now`, say("What if the market crashes?").includes(oddsPct(now.odds)), true); check(`household ${i}, so does Investing`, oddsAfter(s, y.dollars), now.odds); }
done("crash");
