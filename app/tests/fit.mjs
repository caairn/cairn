/* Does what you hold fit your risk level? Worked by hand here: everything together, each account, cash inside an account,
   a brokerage window, and which target-date year. */
import { createRequire } from "node:module";
import { load, check, done } from "./core.mjs";
const M = await load(`export * from "./core/store.js"; export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/fit.js"; export * from "./pebble/brain.js";`), C = M.C;
const { list } = createRequire(import.meta.url)("./households.cjs");
const near = (want, by = 0.6) => (got) => Math.abs(got - want) <= by;
/* 34 now, stopping at 58 in 2050, balanced: 84% stocks. Only the accounts named here have money in them. */
const make = (profile, more = {}) => {
  const s = C.normalizeState(M.sampleState("light"));
  s.holdings = [];
  Object.assign(s.profile, { k401Balance: 0, iraRothBalance: 0, hsaBalance: 0, planWindow: "no", acctMix: {} }, profile);
  return C.normalizeState(Object.assign(s, more));
};
const fit = (p, more) => M.fitOf(make(p, more)), at = (f, key) => f.rows.find((x) => x.key === key), pick = (o, ...k) => k.map((x) => o[x]);
const half = { kind: "mix", us: 50, intl: 0, bond: 0, cash: 50 }, all = { kind: "mix", us: 100, intl: 0, bond: 0, cash: 0 }, none = { kind: "mix", us: 0, intl: 0, bond: 100, cash: 0 };

/* ---------- The parts and the whole ---------- */
for (const [i, h] of list.entries()) {
  const name = "household " + i, x = C.normalizeState(h === "__sample" ? M.sampleState("light") : JSON.parse(JSON.stringify(h))), f = M.fitOf(x), port = M.model(x).port, sum = f.rows.reduce((t, r) => t + r.worth, 0);
  check(name + ": accounts add up to what's invested", sum, near(f.worth, 0.01));
  if (sum > 0) check(name + ": accounts average out to the whole", f.rows.reduce((t, r) => t + (r.mix.us + r.mix.intl + (r.mix.crypto || 0)) * r.worth, 0) / sum * 100, near(port.riskPct, 1e-6));
  check(name + ": what to move adds up to nothing", port.deltas.us + port.deltas.intl + port.deltas.bond, near(port.crypto, 0.01));
  const moves = M.trades(port), big = Object.values(port.deltas).some((v) => Math.abs(v) > port.investedTotal * 0.02);
  check(name + ": and what's shown to trim adds up to what's shown to add, or nothing is", moves.length ? Math.abs(moves.reduce((t, [, v]) => t + v, 0)) < 4 : !big, true);
}

/* Half US stocks, half stable value. $71,000 of $142,000 is in stocks, and 84% would be $119,280. It used to read as all stocks. */
let f = fit({ k401Balance: 142000, acctMix: { k401: half } });
check("stable value counts as part of the mix", pick(f, "worth", "stocks", "target", "side"), [142000, 50, 84, "calmer"]);
check("and how much to move", f.move, "Moving about $48,300 from bonds or cash to stocks inside your 401(k) would bring everything to your target. Moves there aren't taxed.");
/* In 2008 US stocks lost 37% and cash earned 1.4%: 26,270 less 994. */
check("a year like 2008, on half in stocks", at(f, "k401").lost, near(25276, 1));

/* A bold brokerage beside a calm plan: 100,000 all in stocks and 100,000 with 70 in stocks come to 85, one point off 84. */
f = fit({ k401Balance: 100000, acctMix: { k401: { kind: "mix", us: 70, intl: 0, bond: 30, cash: 0 } } }, { holdings: [{ symbol: "VTI", shares: 400, avgCost: 200, price: 250 }] });
check("together they fit", pick(f, "stocks", "side", "move"), [85, "close", ""]);
check("though each is off on its own", f.rows.map((x) => [x.key, x.stocks, x.side]), [["k401", 70, "calmer"], ["brokerage", 100, "bolder"]]);
/* The edge: 5 points is off, 4 is close. */
check("4 points over is close", fit({ k401Balance: 100000, acctMix: { k401: { kind: "mix", us: 88, intl: 0, bond: 12, cash: 0 } } }).side, "close");
check("5 points over isn't", fit({ k401Balance: 100000, acctMix: { k401: { kind: "mix", us: 89, intl: 0, bond: 11, cash: 0 } } }).side, "bolder");

/* ---------- Where to change it ---------- */
/* 200,000 all in stocks needs 32,000 moved. The IRA has room for it and the move isn't taxed. */
f = fit({ iraRothBalance: 50000, acctMix: { ira: all } }, { holdings: [{ symbol: "VTI", shares: 600, avgCost: 200, price: 250 }] });
check("not in the brokerage when the IRA has room", f.move, "Moving about $32,000 from stocks to bonds inside your IRA would bring everything to your target. Moves there aren't taxed.");
f = fit({ iraRothBalance: 20000, acctMix: { ira: all } }, { holdings: [{ symbol: "VTI", shares: 720, avgCost: 200, price: 250 }] });
check("part of the way when it hasn't", f.move, "Moving about $20,000 from stocks to bonds inside your IRA would get you part of the way. Moves there aren't taxed.");
check("only an HSA, taxed on moves in a few states", /inside your HSA would bring .* Moves there aren't federally taxed\.$/.test(fit({ hsaBalance: 10000, acctMix: { hsa: all } }).move), true);
check("only a brokerage", fit({}, { holdings: [{ symbol: "VTI", shares: 400, avgCost: 200, price: 250 }] }).move, "Selling in a brokerage account can be taxed, so put new money into bonds first.");
f = fit({ k401Balance: 100000, hsaBalance: 60000, acctMix: { k401: { kind: "mix", us: 60, intl: 0, bond: 40, cash: 0 }, hsa: { kind: "mix", us: 0, intl: 0, bond: 0, cash: 100 } } });
check("an HSA in cash is left for last", /inside your 401\(k\) would get you part of the way/.test(f.move), true);

/* ---------- Nothing is judged on a guess ---------- */
f = fit({ k401Balance: 100000, iraRothBalance: 50000, acctMix: { ira: all } });
check("one unsaid account holds back the whole", pick(f, "known", "move"), [false, ""]);
check("and only that one", f.rows.map((x) => [x.key, x.known, x.holds]), [["k401", false, ""], ["ira", true, "The mix you entered"]]);
check("no accounts, no answer", pick(fit({}), "worth", "known", "move"), [0, false, ""]);

/* ---------- A brokerage window ---------- */
/* 100,000 in the plan, 25,000 of it in a window all in stocks, the rest half and half: 37,500 + 25,000 is 62.5. */
f = fit({ k401Balance: 100000, planWindow: "yes", acctMix: { k401: { ...half, window: [{ symbol: "SCHB", value: 25000 }] } } });
check("the window and the plan's own funds, apart", at(f, "k401").parts.map((x) => [x.worth, x.stocks, x.known]), [[75000, 50, true], [25000, 100, true]]);
check("and together", at(f, "k401").stocks, 63);

/* ---------- Target-date years ---------- */
const van = (year) => ({ kind: "tdf", series: "vanguard", year }), S = (y, sid = "vanguard") => { const x = C.tdfFundMix(sid, y); return Math.round((x.us + x.intl) * 100); };
let y = at(fit({ k401Balance: 100000, acctMix: { k401: van(2055) } }), "k401").year;
check("2055 held, stopping in 2050, 84% wanted", [y.held.year, y.stop, y.meant.year, y.best.year], [2055, 2050, 2050, 2045]);
check("and in words", y.text, `This 2055 fund is ${S(2055)}% stocks against your target of 84%. You plan to retire around 2050, and the 2050 fund is ${S(2050)}% stocks. Many plans start people in the fund for the year they turn 65. The closest to your target today is the 2045 fund, with ${S(2045)}%. It will turn calmer sooner than the 2050 fund.`);
y = at(fit({ k401Balance: 100000, retireAge: 67, acctMix: { k401: van(2060) } }), "k401").year;
check("moving retirement to 67 moves the year", [y.stop, y.meant.year], [2059, 2060]);
/* Every family, age, stopping age and risk level: no year in the family is closer to the target than the one named, and the date is the nearest. */
let worse = 0, far = 0, odd = [], tried = 0;
for (const sid of Object.keys(C.TDF)) for (const age of [24, 41, 57]) for (const stop of [59, 65, 70]) for (const risk of ["conservative", "moderate", "growth"]) {
  const g = fit({ age, retireAge: stop, risk, k401Balance: 1000, acctMix: { k401: { kind: "tdf", series: sid, year: C.tdfPick(sid, 2045) } } }), v = at(g, "k401").year, years = C.tdfVintages(sid).map(([x]) => x); tried++;
  if (years.some((x) => Math.abs(S(x, sid) - g.target) < Math.abs(v.best.stocks - g.target))) worse++;
  if (years.some((x) => x !== "income" && v.meant.year !== "income" && Math.abs(x - v.stop) < Math.abs(v.meant.year - v.stop))) far++;
  if (/undefined|NaN|null|\ba 8/.test(v.text) || (v.text.match(/closest to your target|closer|fits/g) || []).length !== 1) odd.push([sid, age, stop, risk, v.text]);
  if ((g.side === "close") !== !g.move || /brokerage|undefined/.test(g.move) || (v.best.stocks === v.held.stocks) === /same family is closer/.test(g.move) && g.move) odd.push([sid, age, stop, risk, g.move]);
}
check(`${tried} funds: no closer year missed`, worse, 0);
check(`${tried} funds: no nearer date missed`, far, 0);
check(`${tried} funds: one verdict each`, odd.slice(0, 3), []);
check("a target-date fund by ticker in a brokerage", at(fit({}, { holdings: [{ symbol: "VFFVX", shares: 1000, avgCost: 40, price: 50 }] }), "brokerage").year.held.year, 2055);
check("a fund list that's mostly one", at(fit({ iraRothBalance: 1000, acctMix: { ira: { kind: "funds", funds: [{ name: "T", type: "tdf:vanguard", year: 2045, pct: 90 }, { name: "B", type: "bond", pct: 10 }] } } }), "ira").year.held.year, 2045);
check("and one that isn't", at(fit({ iraRothBalance: 1000, acctMix: { ira: { kind: "funds", funds: [{ name: "T", type: "tdf:vanguard", year: 2045, pct: 50 }, { name: "B", type: "bond", pct: 50 }] } } }), "ira").year, null);
check("another family is sent to its fact sheet", /^You plan to retire around 2050, and this fund is dated 2060\. Its fact sheet/.test(at(fit({ k401Balance: 1000, acctMix: { k401: { kind: "tdf", series: "other", year: 2060 } } }), "k401").year.text), true);
y = at(fit({ filingStatus: "mfj", partnerAge: 50, partnerRetireAge: 60, partnerPlanType: "401k", partnerK401Balance: 1000, acctMix: { pk401: van(2040) } }), "pk401");
check("a partner's fund goes by their dates", y && [y.year.stop, y.year.meant.year, /Your partner plans to retire around 2036/.test(y.year.text)], [2036, 2035, true]);
y = at(fit({ age: 70, retireAge: 62, iraRothBalance: 1000, acctMix: { ira: van(2020) } }), "ira").year;
check("already retired: the mix, with no date", [y.stop, y.meant, /retire around/.test(y.text)], [0, null, false]);

/* ---------- Pebble says the same ---------- */
const ask = (q, s) => { const r = M.ask(q, { state: s, staged: null, last: null }); return r[r.length - 1]; };
let s = make({ k401Balance: 142000, iraRothBalance: 38000, acctMix: { k401: van(2055), ira: none } });
check("Pebble on one account", ask("is my IRA too conservative", s).say, "Your IRA is 0% stocks against a target of 84%, so it runs calmer than your risk level. Everything together is at 72%, calmer than your target too.");
check("Pebble on all of them", ask("which of my accounts is too risky", s).rows.map((r) => [r.label, r.value]), [["401(k)", "91% stocks"], ["IRA", "0% stocks"]]);
check("Pebble on the year", ask("is my target date fund right for me", s).say, at(M.fitOf(s), "k401").year.text);
s = make({ k401Balance: 142000 });
check("Pebble doesn't guess", /^You haven't said what's in your 401\(k\), so I can't tell/.test(ask("is my 401k too risky", s).say), true);
done("fit");
