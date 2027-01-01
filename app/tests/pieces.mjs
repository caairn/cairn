/* The bars on Overview and Accounts: one piece for each account and debt, adding up to what you own and owe, each with its name and value,
   a page to open, and room to press it. */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { load, check, done } from "./core.mjs";
const M = await load(`export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/pieces.js";`), C = M.C;
const { list } = createRequire(import.meta.url)("./households.cjs");
const sum = (all) => all.reduce((a, x) => a + x.value, 0), near = (want) => (got) => Math.abs(got - want) < 0.01;
const both = (s) => { const m = M.model(s); return [M.owned(s, m), M.owed(s), m.totals]; };

for (const [i, h] of list.entries()) {
  const name = "household " + i, s = C.normalizeState(h === "__sample" ? M.sampleState("light") : JSON.parse(JSON.stringify(h))), [own, owe, t] = both(s), all = [...own, ...owe];
  check(name + ": the accounts add up to what you own", sum(own), near(t.grossAssets)); check(name + ": the debts add up to what you owe", sum(owe), near(t.totalDebt));
  check(name + ": each says its own value once", all.filter((x) => x.says.split(M.money(x.value)).length !== 2 || /undefined|NaN|\?/.test(x.says)).map((x) => x.says), []);
  check(name + ": and no two are the same piece", new Set(all.map((x) => x.id)).size, all.length);
  /* From a small phone to a wide window: wide enough to press, true to scale but for a twentieth, and nothing left out. */
  for (const room of [276, 346, 520, 800, 1100]) for (const x of [own, owe]) {
    const whole = Math.max(t.grossAssets, t.totalDebt), out = M.laid(x, whole, room), extra = out.reduce((a, p) => a + p.width - p.value / whole * room, 0), at = `${name}, ${room} pixels`;
    check(at + ": every piece can be pressed", out.every((p) => p.width >= 24), true); check(at + ": none is lost", sum(out), near(sum(x)));
    check(at + ": they fit the bar", out.reduce((a, p) => a + p.width, 0) <= Math.max(room, 24 * out.length) + 0.01, true); check(at + ": it stays true to scale", extra <= Math.max(room / 20, 24), true); check(at + ": no more than one piece is shared", out.filter((p) => p.id === "small").length <= 1, true);
  }
}

/* The sample household, read off its own numbers. */
let [own, owe] = both(C.normalizeState(M.sampleState("light")));
check("the sample's accounts", own.map((x) => x.says), ["Your 401(k) has $142,000.", "Your Roth IRA has $38,000.", "Your HSA has $14,500.", "You have $36,000 in cash.", "Your brokerage account has $28,516.", "Your vehicles are worth $18,000."]);
check("its debts", owe.map((x) => x.says), ["You owe $4,800 on your rewards card.", "You owe $11,200 on your auto loan."]);
check("where they open", [...own, ...owe].map((x) => x.to.join(" ")), ["accounts your-plan", "accounts your-roth", "accounts your-hsa", "accounts cash", "accounts brokerage", "accounts vehicles", "accounts debt-d_card", "accounts debt-d_auto"]);

/* A couple with old accounts of every kind: whose each one is, and what it was called. */
const couple = { ...M.sampleState("light"), answered: null }; couple.profile = { ...couple.profile, filingStatus: "mfj", partnerAge: 36, partnerPlanType: "403b", partnerK401Balance: 50000, partnerIraRothBalance: 7000, partnerHsaBalance: 900, homeValue: 400000, k457Balance: 1000, iraBalance: 2000, collegeKids: [{ id: "k", name: "Ana", saved: 3000 }] };
couple.extraAccounts = [{ id: "a", label: "Acme", type: "k401", owner: "you", balance: 100 }, { id: "b", label: "Old 401(k)", type: "k401", owner: "partner", balance: 200 }, { id: "c", label: "", type: "roth_ira", owner: "you", balance: 300 }];
[own, owe] = both(C.normalizeState(couple));
check("whose each account is", own.map((x) => x.says).filter((x) => /partner|old|\$300|457|college|home/.test(x)), ["Your 457(b) has $1,000.", "Your partner's 403(b) has $50,000.", "Your old 401(k) from Acme has $100.", "Your partner's old 401(k) has $200.", "Your partner's Roth IRA has $7,000.", "Your Roth IRA has $300.", "Your partner's HSA has $900.", "Your home is worth $400,000.", "You have $3,000 saved for college."]);
const few = M.laid(own, 745016, 346), last = few[few.length - 1];
check("the smallest share a piece that names them", [last.id, /^\d+ smaller accounts come to \$[\d,]+: .+ and \d+ more\.$/.test(last.says)], ["small", true]);
check("and opens on every one of them, the biggest first", last.to, ["accounts", own.filter((x) => !few.some((y) => y.id === x.id)).sort((a, b) => b.value - a.value).map((x) => ({ brokerage: "brokerage-now", college: "college-now" })[x.id] || x.id).join(" ")]);
/* On one's own, a partner's accounts left over from before aren't counted anywhere. */
couple.profile.filingStatus = "single"; const alone = both(C.normalizeState(couple)); check("single: no partner's accounts", [alone[0].filter((x) => /partner/.test(x.says)).length, sum(alone[0])], [0, alone[2].grossAssets]);

/* Each place a piece opens at has to be on Accounts, or a press would land nowhere. */
const page = readFileSync(new URL("../src/views/Accounts.jsx", import.meta.url), "utf8");
check("every account has its place on Accounts", ["your-plan", "your-457", "their-plan", "your-roth", "your-ira", "their-roth", "their-ira", "your-hsa", "their-hsa", "cash", "brokerage-now", "home", "vehicles", "college-now"].filter((id) => !page.includes(`at("${id}")`)), []);
done("pieces");
