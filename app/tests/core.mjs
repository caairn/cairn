/* Core checks: state, plan reading, CSV, search. Runs the source through esbuild in Node (no browser). */
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Limits, ages, due dates and fund glide paths depend on today, so for the tests today is always the day math-expected.json was made.
const Real = Date;
export const setToday = (iso) => { const at = Real.parse(iso); globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }; };

export async function load(entry) {
  setToday("2026-12-21T17:00:00Z");
  const store = {};
  globalThis.window = globalThis;
  globalThis.location ??= { protocol: "file:", hostname: "", hash: "" };
  globalThis.addEventListener ??= () => {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const out = await build({ stdin: { contents: entry, resolveDir: new URL("../src", import.meta.url).pathname, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", loader: { ".md": "text" }, jsx: "automatic", banner: { js: "import{createRequire as r}from'module';const require=r(import.meta.url);" } });
  const file = join(mkdtempSync(join(tmpdir(), "cairn-")), "m.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file));
}
let bad = 0, n = 0;
export const check = (name, got, want) => {
  n++;
  const ok = typeof want === "function" ? want(got) : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { bad++; console.log("FAIL " + name + "\n  got  " + JSON.stringify(got) + (typeof want === "function" ? "" : "\n  want " + JSON.stringify(want))); }
};
export const done = (label) => { console.log(`${label}: ${n - bad}/${n} pass`); process.exitCode = bad ? 1 : 0; };

if (process.argv[1].endsWith("core.mjs")) {
  const M = await load(`export * from "./core/store.js"; export * from "./core/engine.js"; export * from "./plans/match.js"; export * from "./plans/csv.js"; export * from "./plans/directory.js"; export * from "./core/import-v3.js"; export * from "./core/plan.js"; export * from "./core/checks.js"; export * from "./core/samples.js"; export * from "./core/paycheck.js"; export * from "./core/trying.js"; export { cashFlow } from "./core/extras.js"; export * from "./core/taxyear.js"; export * from "./core/changes.js";`);
  const csv = readFileSync(new URL("../data/employer-matches.csv", import.meta.url), "utf8");

  // HR text
  const P = (t) => { const r = M.parsePlanText(t); return r && [r.tiers, r.max || 0, r.auto || 0]; };
  check("two tiers", P("We match 100% of the first 3% of pay and 50% of the next 2%."), [[[100, 3], [50, 2]], 0, 0]);
  check("three tiers", P("100% on the first 2%, 50% on the next 2% and 25% on the next 4%"), [[[100, 2], [50, 2], [25, 4]], 0, 0]);
  check("contributions up to", P("The company matches 50% of your contributions up to 6% of eligible pay."), [[[50, 6]], 0, 0]);
  check("dollar for dollar", P("Dollar-for-dollar match up to 5% of salary"), [[[100, 5]], 0, 0]);
  check("cents", P("50 cents on the dollar up to 6%"), [[[50, 6]], 0, 0]);
  check("cents 2", P("$0.50 for every dollar you contribute, up to 8% of pay"), [[[50, 8]], 0, 0]);
  check("IRS limit", P("50% match up to the IRS limit"), [[[50, 100]], 0, 0]);
  check("dollar cap", P("100% match up to $5,000 per year"), [[[100, 100]], 5000, 0]);
  check("match with cap", P("Acme matches 100% of the first 6% up to a maximum of $7,500."), [[[100, 6]], 7500, 0]);
  check("lone percent", P("4% 401(k) match"), [[[100, 4]], 0, 0]);
  check("lone percent 2", P("We match up to 6% of your salary"), [[[100, 6]], 0, 0]);
  check("range", P("100% of the first 3%, then 50% of contributions between 3% and 5%"), [[[100, 3], [50, 2]], 0, 0]);
  check("auto only", P("The company makes an automatic 3% contribution whether or not you contribute."), [[], 0, 3]);
  check("auto plus match", P("Safe harbor match of 100% up to 4% plus a 2% profit sharing contribution. Vesting 20% per year over 5 years."), [[[100, 4]], 0, 2]);
  check("vesting", M.parsePlanText("100% of the first 4%. Company money has a 3-year cliff vesting schedule.").vesting, "3-year cliff");
  check("window", M.parsePlanText("Match 50% of first 6%. A Personal Choice Retirement Account (PCRA) is available.").windowProvider, "Schwab PCRA");
  check("vest pct is not a match", P("You vest 25% each year."), null);
  const D = M.parsePlanText("We match 100% of the first $6,000 you contribute and 50% of the next $11,000.");
  check("steps in dollars", [D.tiers, D.inDollars], [[[100, 6000], [50, 11000]], true]);
  check("dollar for dollar to a cap", [M.parsePlanText("Dollar for dollar match up to $2,000 a year.").tiers, M.parsePlanText("Dollar for dollar match up to $2,000 a year.").max], [[[100, 100]], 2000]);
  check("nonsense", M.parsePlanText("Lunch is served at noon."), null);

  // CSV
  const all = M.plansFromCsv(csv, "reported");
  check("built-in employers read", [all.plans.length, all.problems], [119, []]);
  check("a checked match links its source", all.plans.filter((p) => p.checked && !/^https:/.test(p.link)).map((p) => p.name), []);
  check("a row without a source claims no match", all.plans.filter((p) => !p.checked && (p.tiers.length || p.max || p.auto)).map((p) => p.name), []);
  const row = (n) => all.plans.find((p) => p.name === n);
  check("corrected matches", ["IBM", "Chevron", "Costco", "UPS"].map((n) => M.matchLabel(row(n))), ["No match", "400% of the first 2% of pay", "50% of what you put in, up to $500 a year, plus 4% of pay on top", "50% of the first 6% of pay, plus 3% of pay on top"]);
  const back = M.plansFromCsv(M.plansToCsv(all.plans), "reported");
  check("round trip", back.plans.map((p) => p.tiers), all.plans.map((p) => p.tiers));
  check("round trip keeps dollar steps", back.plans.filter((p) => p.inDollars).map((p) => p.name), ["Nvidia", "Qualcomm", "Block"]);
  const t = M.plansFromCsv(M.TEMPLATE);
  check("template reads", [t.plans.length, t.problems, t.plans[1].tiers, t.plans[1].max, t.plans[0].windowProvider], [2, [], [[50, 6]], 5000, "Schwab PCRA"]);
  check("own headings", M.plansFromCsv("Company,Match,Cap\n\"Smith, Jones & Co\",50% up to 6%,\"$2,000\"").plans.map((p) => [p.name, p.tiers, p.max]), [["Smith, Jones & Co", [[50, 6]], 2000]]);
  check("bad file", M.plansFromCsv("a,b\n1,2").problems.length, 1);

  // Search
  M.reportedPlans(csv);
  const top = (q, mine) => (M.searchPlans(q, mine)[0] || {}).name;
  check("search name", top("microsoft"), "Microsoft");
  check("search alias", top("alphabet"), "Google (Alphabet)");
  check("search ticker", top("jpm"), (x) => /JPMorgan/.test(x));
  check("search slip", top("mircosoft"), "Microsoft");
  check("search mine first", top("microsoft", [{ ...M.blankPlan(), id: "my-ms", name: "Microsoft Ireland" }]), (x) => /Microsoft/.test(x));
  check("search none", top("zzqx"), undefined);

  // Labor Department filings
  const list = M.readFilings(gunzipSync(readFileSync(new URL("../data/plan-directory.tsv.gz", import.meta.url))).toString());
  check("filings read", [list.length > 50000, list.every((f) => f.key && +f.c[4] >= 100)], [true, true]);
  const ids = M.searchPlans("a", [], { limit: 1e5 }).map((p) => p.id); check("every plan has its own id", ids.length - new Set(ids).size, 0);
  const lost = all.plans.length - M.reportedPlans().filter((p) => p.filed).length;
  check("large employers get their filing's facts", lost, 3);   // the two federal rows and Deloitte
  check("window flags agree with the filings", M.reportedPlans().filter((p) => p.filed && p.filed.window && p.window !== "yes").map((p) => p.name), []);
  const w = M.searchPlans("wegmans")[0];
  check("search finds a filing", [w.source, /Wegmans/.test(w.name), w.filed.each > 0, M.matchLabel(w)], ["dol", true, true, "Match formula not in its filing"]);
  check("large employers still come first", [top("google"), top("microsoft"), top("pwc")], ["Google (Alphabet)", "Microsoft", "PwC"]);
  check("window filter", M.searchPlans("bank", [], { window: true }).every((p) => p.window === "yes"), true);
  const t0 = performance.now(); for (const q of ["a", "un", "univ", "hosp", "first nat"]) M.searchPlans(q); check("a search is quick", (performance.now() - t0) / 5, (ms) => ms < 120);
  check("a name in a sentence", ["wegmans", "zebra nonsense", "night"].map((q) => (M.findPlan(q) || {}).source || null), ["dol", null, null]);

  // State: set, undo, sample, blank
  M.startBlank();
  check("blank has no answers", Object.keys(M.getState().answered).length, 0);
  check("blank net worth", M.model().totals.netWorth, 0);
  M.set("profile.income", 100000);
  check("set marks answered", M.known(M.getState(), "income"), true);
  const before = M.getState();
  M.apply({ "profile.age": 40, "profile.retireAge": 65 }, "Ages");
  check("undo restores", (M.undo(), M.getState().profile === before.profile), true);
  M.set("profile.age", 41); M.set("livePrices", true, null); check("undo leaves the price switch alone", (M.undo(), M.getState().livePrices), true); M.set("livePrices", false, null);
  M.openSample();
  const s = M.getState(), v = M.planValue({ type: "401k", tiers: [[100, 3], [50, 3]], auto: 3 }, s.profile);
  check("sample match", [v.now, v.full, v.auto, v.fullPct], [4480, 5760, 3840, 6]);
  const use = (plan) => M.apply(M.planPatch(plan, M.getState()), "Plan"), at = (pay, put) => { const x = M.model(M.patched(M.getState(), { "profile.income": pay, "profile.k401DeferralPct": put })).tax; return [x.k401EmployerMatch, x.k401MaxMatch, x.k401FullMatchPct].map((v) => Math.round(v * 10) / 10); };
  use(row("Nvidia")); check("dollar steps: $10,000 of $200,000 gets 6,000 + 2,000", at(200000, 5), [8000, 11500, 8.5]);
  check("dollar steps read right", M.C.matchText(M.getState().profile), "100% of the first $6,000 you put in, then 50% of the next $11,000");
  check("dollar steps on low pay", at(30000, 10), [3000, 11500, 56.7]);
  check("dollar steps past the pay limit", at(500000, 3.4), [11500, 11500, 3.4]);
  check("audit agrees with dollar steps", M.sums(M.getState()).filter((x) => /match/i.test(JSON.stringify(x))).map((x) => x.ok), [true]);
  // Pay above the $360,000 a plan can count: the match goes by the dollars put in, as in the IRS example.
  { const high = (put, more) => { const s = M.patched(M.getState(), { "profile.planType": "401k", "profile.income": 420000, "profile.k401DeferralPct": put, "profile.k401MatchInDollars": 0, "profile.k401MatchRatePct": 50, "profile.k401MatchCapPct": 5, "profile.k401Match2RatePct": 0, "profile.k401MatchMaxDollars": 0, ...more }), x = M.model(s).tax; return [x.k401EmployerMatch, x.k401MaxMatch, x.partnerMatch, x.k401FullMatchPct, M.sums(s).every((v) => v.ok)].map((v) => typeof v === "number" ? Math.round(v * 10) / 10 : v); };
    check("match above the pay limit", [high(3), high(4.3), high(3, { "profile.filingStatus": "mfj", "profile.partnerPlanType": "401k", "profile.partnerIncome": 420000, "profile.partnerDeferralPct": 3, "profile.partnerMatchRatePct": 50, "profile.partnerMatchCapPct": 5 })[2]], [[6300, 9000, 0, 5, true], [9000, 9000, 0, 5, true], 6300]); }
  /* The match on each paycheck, and catch-up money the plan doesn't match, against a year of paychecks added up one at a time. */
  { const year = (pay, put, tiers, counts, own) => { const n = 20000, each = pay / n; let paid = 0, mine = 0, match = 0;
      for (let i = 0; i < n; i++) { const mineNow = Math.min(each * put / 100, own - mine), base = Math.min(each, Math.max(0, counts - paid)); let left = base > 0 ? mineNow : 0; for (const [rate, of] of tiers) { const x = Math.min(left, base * of / 100); match += x * rate / 100; left -= x; } paid += each; mine += mineNow; } return match; };
    const wrong = [], short = [], tax = (pay, put, tiers, age, late) => M.C.computeTaxProfile({ ...M.getState().profile, planType: "401k", filingStatus: "single", income: pay, age, k401DeferralPct: put, k401MatchCatchUp: late, k401MatchInDollars: 0, k401MatchMaxDollars: 0, profitSharingPct: 0, k401MatchRatePct: tiers[0][0], k401MatchCapPct: tiers[0][1], k401Match2RatePct: tiers[1] ? tiers[1][0] : 0, k401Match2CapPct: tiers[1] ? tiers[1][1] : 0, k401Match3RatePct: 0, k401Match3CapPct: 0 });
    for (const pay of [60000, 180000, 330000, 480000, 900000]) for (const put of [2, 5, 6, 8, 15, 30]) for (const tiers of [[[50, 8]], [[100, 3], [50, 2]], [[50, 100]]]) for (const [age, late, own] of [[40, "unknown", 24500], [52, "yes", 32500], [52, "no", 24500], [61, "yes", 35750]]) {
      const x = tax(pay, put, tiers, age, late), by = year(pay, put, tiers, 360000, own); if (Math.abs(x.k401MatchByPaycheck - by) > 5) wrong.push([pay, put, JSON.stringify(tiers), age, late, Math.round(x.k401MatchByPaycheck), Math.round(by)].join(" "));
      const top = tax(pay, x.k401FullMatchPct, tiers, age, late); if (top.matchGap > 1 || top.k401MaxMatch - top.k401MatchByPaycheck > top.k401MaxMatch / 100) short.push([pay, JSON.stringify(tiers), age, late, x.k401FullMatchPct].join(" "));
    }
    check("match on each paycheck, against a year added up", wrong, []); check("the full match percent works either way it's counted", short, []);
    // 50% of the first 8%: a plan counts $360,000 of pay, 8% of that is $28,800, and half is $14,400. Without catch-up money, half of $24,500.
    check("catch-up money that isn't matched", ["yes", "no"].map((late) => { const x = tax(480000, 6, [[50, 8]], 55, late); return [x.k401EmployeeAnnual, x.k401MaxMatch, x.k401EmployerMatch, x.k401FullMatchPct, Math.round(x.k401MatchByPaycheck)]; }), [[28800, 14400, 14400, 8, 10800], [28800, 12250, 12250, 6.9, 10800]]); }
  // Numbers saved before Cairn knew the plan's rule get it, along with the marks behind "What changed". A match you typed doesn't.
  { const mine = (more) => ({ ...M.getState(), planId: "delta-air-lines", profile: { ...M.getState().profile, planType: "401k", k401MatchRatePct: 100, k401MatchCapPct: 6, k401Match2RatePct: 0, k401Match2CapPct: 0, k401Match3RatePct: 0, k401Match3CapPct: 0, k401MatchInDollars: 0, k401MatchMaxDollars: 0, profitSharingPct: 3, k401MatchCatchUp: "unknown", ...more } }), rule = (s) => M.withPlanRules(s).profile.k401MatchCatchUp;
    check("a saved plan picks up its catch-up rule", [rule(mine()), rule(mine({ k401MatchCatchUp: "yes" })), rule(mine({ k401MatchRatePct: 50 })), M.withPlanRules({ ...mine(), marks: [{ at: 1, profile: mine().profile }] }).marks[0].profile.k401MatchCatchUp], ["no", "yes", "unknown", "no"]);
    const text = (x) => (M.parsePlanText(x) || {}).catchUp; check("catch-up rule in HR text", [text("We match 50% of the first 6% of pay. Catch-up contributions are not eligible for the match."), text("We match 50% of the first 6% of pay, including catch-up contributions."), text("We match 50% of the first 6% of pay. You can make catch-up contributions at 50.")], ["no", "yes", undefined]); }
  use(all.plans[0]);
  check("google match", [M.model().tax.k401MaxMatch, M.C.matchText(M.getState().profile)], [12250, "50% of what you put in"]);
  const doubts = () => M.checklist(M.getState()).open.filter((i) => i.match).map((i) => i.title);
  check("a match from a filing adds no step", doubts(), []);
  use(w); check("a filing without the formula clears the old match and asks", [M.getState().profile.k401MatchRatePct, doubts()], [0, ["Add Wegmans Food Markets' match"]]);
  M.set("profile.k401MatchRatePct", 50); check("the step stays put while you type", doubts(), ["Check Wegmans Food Markets' match"]);
  { const step = M.checklist(M.getState()).open.find((i) => i.match); M.edit((d) => M.mark(d, step, "done"), "Tick"); } check("ticking it settles it", doubts(), []); M.undo();
  use(row("AT&T")); check("a listed employer without a formula asks too", doubts(), ["Add AT&T's match"]);
  use(row("Chevron")); check("back to a known match", doubts(), []);
  M.set("profile.k401MatchRatePct", 50); check("differing from a checked one does", doubts(), ["Check Chevron's match"]);
  use(row("Google (Alphabet)"));
  check("scenario leaves live state", (M.model(M.patched(M.getState(), { "profile.retireAge": 50 })).mc.successRatePct, M.getState().profile.retireAge), 58);

  // v3 save
  const v3 = { mode: "app", household: { filingStatus: "single", age: 34, state: "VA", salary: 128000, dependents: 0 }, employer401k: { name: "Capital One", tiers: [{ matchPct: 100, upToPct: 3 }, { matchPct: 50, upToPct: 3 }], nonElectivePct: 3 }, employerContribPct: 4,
    accounts: [{ name: "Employer 401(k)", type: "401k", balance: 142000, annualContrib: 5120 }, { name: "Roth IRA", type: "roth_ira", balance: 38000, annualContrib: 4000 }, { name: "Taxable Brokerage", type: "brokerage", balance: 28500, annualContrib: 3600 }, { name: "High-Yield Savings", type: "cash", balance: 22000 }],
    debts: [{ id: "d", name: "Card", balance: 4800, apr: 21.9, minPayment: 140 }], retirement: { retireAge: 62, annualSpending: 64000, stockAllocation: 80 }, goals: [{ id: "g", name: "Home", target: 85000, current: 100, targetYear: 2031 }], estate: { will: true } };
  M.restore(JSON.stringify(v3));
  const m = M.model();
  check("v3 save", [m.totals.netWorth, m.tax.k401EmployerMatch, m.p.planMonthlyContrib, m.state.goals[0].due, m.state.completedActions.act_estate_will], [142000 + 38000 + 28500 + 22000 - 4800, 4480, 300, "2031-12", true]);
  const old = JSON.parse(readFileSync(new URL("saves/v3-save.json", import.meta.url), "utf8")).data;
  M.restore(JSON.stringify(old));
  const o = M.model(), worth = old.accounts.reduce((t, a) => t + a.balance, 0) - 9000;
  check("v3 save keeps every dollar", o.totals.netWorth, worth);
  check("v3 save keeps the old 401(k) by name", o.state.extraAccounts.map((a) => [a.label, a.balance]), [["Old job 401(k)", 36000]]);
  check("v3 save keeps a hand-added employer", o.state.plans.map((x) => [x.name, x.tiers, x.auto, x.vesting]), [["Acme Tools", [[100, 3], [50, 2]], 1, "3-year cliff"]]);
  check("v3 save keeps finished steps", Object.keys(o.state.completedActions).sort(), ["act_estate_will", "act_match"]);
  let threw = false; try { M.restore('{"x":1}'); } catch { threw = true; }
  M.restore(JSON.stringify(v3)); check("a v3 match that agrees adds no step", doubts(), []);
  v3.employer401k = { name: "Lowe's", tiers: [{ matchPct: 100, upToPct: 3 }, { matchPct: 50, upToPct: 2 }] }; M.restore(JSON.stringify(v3)); check("a v3 match that differs from the filing asks", doubts(), ["Check Lowe's match"]);
  v3.employer401k = { name: "Airbnb", tiers: [{ matchPct: 50, upToPct: 6 }] }; M.restore(JSON.stringify(v3)); check("a v3 match nobody can confirm asks", doubts(), ["Check Airbnb's match"]);
  check("wrong file refused", threw, true);

  /* The paycheck helper, against sums done by hand. The sample earns $128,000 in Virginia, paid every two weeks:
     22% federal and 5.75% state on the next dollar, so $100 more into the plan costs $72.25 of take-home pay. */
  const sample = (patch) => (M.C.state = M.patched(M.C.normalizeState(M.sampleState("light")), patch || {})), put = (pct) => ({ "profile.k401DeferralPct": pct }), r2 = (v) => Math.round(v * 100) / 100;
  const slip = (patch, change, rest) => { const c = M.paycheck(sample(patch), change, rest); return [c.enter, c.whole || 0, r2(c.from), c.to, c.match.map(r2), r2(c.home)]; };
  check("full match", slip({}, put(6)), [6, 0, 196.92, 295.39, [172.31, 221.54], r2(-128000 * 0.02 * 0.7225 / 26)]);
  check("a half percent rounds up to keep the match", slip({ "profile.k401Match2CapPct": 2.5 }, put(5.5)).slice(0, 2), [5.5, 6]);
  check("to the limit, whole percents round down", slip({ "profile.payPeriods": "24" }, put(19.2)).slice(0, 4), [19.2, 19, r2(5120 / 24), 1020.83]);
  check("rest of the year", slip({}, put(19.2), { soFar: 10000, left: 10 }).slice(0, 4), [29.5, 29, 196.92, 1450]);
  check("too late to reach the limit", M.paycheck(sample(), put(19.2), { soFar: 0, left: 2 }).short, true);
  check("Roth money comes out in full", slip({ "profile.k401ContribRothPct": 100 }, put(6))[5], r2(-2560 / 26));
  check("HSA skips payroll tax too", slip({}, { "profile.hsaAnnualContrib": 4400 }), [169.23, 0, 92.31, 169.23, [0, 0], r2(-(169.23 - 2400 / 26) * (1 - 0.22 - 0.0575 - 0.0765))]);
  check("no per-check amounts until the schedule is known", M.paycheck(sample({ "profile.payPeriods": "" }), put(6)).to, undefined);
  check("an IRA isn't payroll", M.paycheck(sample(), { "profile.iraAnnualContrib": 7500 }), null);
  const over = sample({ "profile.age": 52, "profile.income": 200000 }), late = M.paycheck(over, put(16.3)); check("catch-up at high pay goes in as Roth", [late.limit, late.rothCatchUp], [32500, 8000]);
  const pair = sample({ "profile.filingStatus": "mfj", "profile.partnerIncome": 90000, "profile.partnerAge": 35, "profile.partnerPlanType": "401k", "profile.partnerDeferralPct": 2, "profile.partnerMatchRatePct": 100, "profile.partnerMatchCapPct": 3, "profile.partnerMatch2RatePct": 50, "profile.partnerMatch2CapPct": 2, "profile.partnerPayPeriods": "12" });
  const theirs = M.checklist(pair).open.find((i) => i.id === "act_partner_match").patch, x = M.paycheck(pair, theirs); check("a partner's two-step match", [theirs, x.enter, x.from, x.to, x.match], [{ "profile.partnerDeferralPct": 5 }, 5, 150, 375, [150, 300]]);
  const day = (d) => [52, 26, 24, 12].map((n) => M.checksLeft(n, new Date(d + "T12:00:00"))); check("paychecks left", [day("2026-12-22"), day("2026-12-01"), day("2026-07-10")], [[1, 0, 1, 1], [4, 2, 2, 1], [24, 12, 12, 6]]);

  /* Trying steps: they add up, the newer change to an input wins, and saved numbers don't move. */
  check("steps that can be tried", M.checklist(sample()).open.filter((i) => i.tries).map((i) => i.id), ["act_match", "act_spare", "act_fees"]);
  const base = (M.C.state = { ...sample(), planSkip: { act_spare: true } }), steps = M.checklist(base).open.filter((i) => i.tries), by = (id) => steps.find((i) => i.id === id);
  check("and with the spare money step skipped", steps.map((i) => i.id), ["act_match", "act_hsa", "act_ira", "act_retire_gap", "act_fees"]);
  check("every one moves a result", steps.filter((i) => !M.effect(base, i.patch).length).length, 0);
  M.tryStep(by("act_match")); M.tryStep(by("act_ira")); check("two at once", M.tryingPatch(base), { "profile.k401DeferralPct": 6, "profile.iraAnnualContrib": 7500 });
  check("saved numbers stay", [base.profile.k401DeferralPct, M.getState() === base], [4, true]);
  M.tryChanges(put(10)); check("a newer change to the same input wins", [M.tryingPatch(base)["profile.k401DeferralPct"], M.isTrying(base, "act_match"), M.isTrying(base, "act_ira")], [10, false, true]);
  M.tryStep(by("act_match")); check("and so does a newer step", M.tryingPatch(base)["profile.k401DeferralPct"], 6);
  check("a step follows the numbers under it", M.tryingPatch(M.patched(base, { "profile.k401Match2CapPct": 5 }))["profile.k401DeferralPct"], 8);
  M.tryStep(by("act_ira")); M.tryStep(by("act_match")); check("switched off", M.tryingPatch(base), null);
  M.tryChanges({ debts: [] }); check("a changed list drops its try", [M.tryingPatch(base), M.tryingPatch(M.patched(base, { debts: base.debts.slice(1) }))], [{ debts: [] }, null]);
  check("a try stays with its household", M.tryingPatch({ ...base, isDemo: false }), null); M.stopTrying();

  /* Take-home pay adds up everywhere, with a state payroll tax and with a deductible IRA. */
  const adds = (patch) => { const s = sample(patch), f = M.cashFlow(M.model(s)); return M.sums(s).every((x) => x.ok) && Math.abs(f.gross - f.taxes - f.pre - f.home) < 0.01; };
  check("take-home adds up in every state", M.C.STATE_OPTIONS.filter(([code]) => !adds({ "profile.stateCode": code })).map(([c]) => c), []);
  check("and with a deductible IRA", [adds({ "profile.income": 80000, "profile.iraContribType": "traditional" }), M.cashFlow(M.model(M.C.state)).after.some(([k]) => k === "IRA")], [true, false]);

  /* The tax year moves on by itself in January, once. */
  {
    const yr = (s) => [s.profile.taxYear, s.yearNote && [s.yearNote.from, s.yearNote.to, s.yearNote.again]], dec = new Date("2026-12-31T23:59:00"), jan = new Date("2027-01-01T00:01:00"), mineNow = (patch) => ({ ...sample(patch), isDemo: false });
    check("nothing moves in December", M.onYear(base, dec) === base, true);
    check("January moves it, with a note", yr(M.onYear(mineNow(), jan)), [2027, [2026, 2027, 0]]);
    check("the sample and a setup not finished move without one", [yr(M.onYear(base, jan)), yr(M.onYear({ ...mineNow(), onboarded: false }, jan))], [[2027, null], [2027, null]]);
    { const sold = M.onYear(mineNow({ "profile.longGains": 9000, "profile.shortGains": -400, "profile.interestIncome": 700 }), jan); check("last year's gains stay in last year, and interest carries on", [sold.profile.longGains, sold.profile.shortGains, sold.profile.interestIncome], [0, 0, 700]); }
    const moved = M.onYear(mineNow(), jan), back = M.clone(moved); M.pickYear(back, 2026, jan); check("going back to 2026 sticks", [M.onYear(moved, jan) === moved, M.onYear(back, new Date("2027-11-30T12:00:00")) === back, yr(back)], [true, true, [2026, null]]);
    const early = mineNow(); M.pickYear(early, 2027, dec); check("a year picked ahead of time stays, without a note", [M.onYear(early, jan) === early, yr(early)], [true, [2027, null]]);
    const kept = mineNow(); M.pickYear(kept, 2026, dec); check("2026 picked in December still moves", yr(M.onYear(kept, jan)), [2027, [2026, 2027, 0]]);
    check("a year without tables yet uses the newest there is, and isn't tried twice", [yr(M.onYear(mineNow(), new Date("2029-03-01T12:00:00"))), M.onYear(moved, new Date("2029-03-01T12:00:00")) === moved], [[2027, [2026, 2027, 0]], true]);
    const full = { "profile.k401DeferralPct": 19.14, "profile.hsaAnnualContrib": 4400, "profile.iraAnnualContrib": 7500 }, ticked = { ...mineNow(full), completedActions: { act_hsa: true, act_ira: true, act_401k_max: true, act_estate_benef: true }, planDone: { act_hsa: "HSA", act_ira: "IRA", act_401k_max: "401(k)" }, planSteps: { act_hsa: { a: true } } }, fresh = M.onYear(ticked, jan);
    check("finished steps open again where the new limit leaves room", [Object.keys(fresh.completedActions), Object.keys(fresh.planDone), Object.keys(fresh.planSteps), fresh.yearNote.again], [["act_ira", "act_estate_benef"], ["act_ira"], [], 1]);
    check("and the save it came from is untouched", [ticked.profile.taxYear, Object.keys(ticked.completedActions).length], [2026, 4]);
    // The same through the store: opening, undo and an old backup.
    M.putState(mineNow()); M.set("profile.cash", 23000, "Cash"); const old = M.backupText();
    setToday("2027-01-02T15:00:00Z"); M.markVisit(); check("the first visit in January", [yr(M.getState()), M.getState().marks.at(-1).profile.taxYear], [[2027, [2026, 2027, 0]], 2026]);
    M.undo(); check("undo takes back the edit, not the year", [M.getState().profile.cash, M.getState().profile.taxYear], [36000, 2027]);
    M.restore(old); check("a backup from last year moves too", [M.getState().profile.cash, ...yr(M.getState())], [23000, 2027, [2026, 2027, 0]]);
    const parts = M.changesSince(M.getState(), { ...M.getState(), at: 1, profile: { ...M.getState().profile, taxYear: 2026 } }).find((x) => x.key === "takehome"); check("What changed names it", [parts.parts.map((p) => [p.title, p.detail]), parts.by > 0], [[["Tax year", "2026 to 2027"]], true]);
    M.eraseAll(); check("a new save starts on this year's", yr(M.getState()), [2027, null]);
  }
  done("core");
}
