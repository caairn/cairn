/* The math, held to known results. 27 households (tests/households.cjs) go through taxes, balances, the mix, the
   simulated odds and the Plan ranking, and every figure must match tests/math-expected.json to the dollar.
   v22.8's engine, which was checked against an independent calculation, gives the same file, except that it didn't
   count the prices typed for the sample household (household 0).
   After a change that is meant to move a figure: node tests/math.mjs --update, then read the diff before committing. */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { load, check, done } from "./core.mjs";

const { list } = createRequire(import.meta.url)("./households.cjs"), file = new URL("./math-expected.json", import.meta.url);
const engine = process.env.ENGINE;   // a folder with another copy of the engine, to compare two versions
const { C, sampleState } = await load(`import "./core/engine.js"; ${engine ? ["data", "tdf", "states", "engine", "life"].map((f) => `import "${engine}/${f}.ts";`).join("") : ""} export const C = window.Cairn; export * from "./core/samples.js";`);
const r = Math.round, one = (v) => r(v * 10) / 10;

const figures = (h) => {
  C.state = C.normalizeState(h === "__sample" ? sampleState() : JSON.parse(JSON.stringify(h)));
  const p = C.state.profile, x = C.computeTaxProfile(p), t = C.computeTotals(), m = C.computePortfolioBreakdown(), g = C.computeRetirementGoal(p, t);
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, typeof o[k] === "number" ? r(o[k]) : o[k]]));
  return {
    tax: pick(x, ["agi", "taxableIncome", "fedTax", "stateTax", "ficaTax", "totalTax", "k401EmployeeAnnual", "k401EmployerMatch", "matchGap", "rothStatus"].filter((k) => k in x)), rate: one(x.marginalPct ?? x.fedMarginalPct ?? 0),
    totals: pick(t, ["netWorth", "totalInvestments", "totalDebt", "cash", "monthlySurplus"]), mix: [m.us, m.intl, m.bond, m.cashEq, m.crypto].map(r),
    goal: Object.fromEntries(Object.entries(g).filter(([, v]) => typeof v === "number").map(([k, v]) => [k, Math.abs(v) < 100 ? one(v) : r(v)])),
    odds: one(C.computeMonteCarlo(p, t, 600, {}).successRatePct), safe: r((C.computeSafeSpend(p, t, 85) || {}).spend || 0), ss: Object.values(C.computeSocialSecurityComparison(p)).filter((v) => typeof v === "number").map(r),
    plan: C.buildSixPagePlan().actions.map((a) => a.id + " " + String(a.impact ?? "")),
  };
};
const got = list.map(figures);
if (process.argv.includes("--update")) { writeFileSync(file, "[\n" + got.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n"); console.log(`Wrote ${got.length} households.`); process.exit(); }
JSON.parse(readFileSync(file, "utf8")).forEach((want, i) => { for (const k of Object.keys(want)) check(`household ${i} ${k}`, JSON.parse(JSON.stringify(got[i][k])), want[k]); });
done("math");
