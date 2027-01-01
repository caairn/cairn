/* Balances from a broker's file (src/core/positions.js). The two files in tests/files are made up, laid out the way Fidelity's and
   Schwab's downloads are. Today is Dec 21, 2026. */
import fs from "node:fs";
import { load, check, done } from "./core.mjs";

const M = await load(`export * from "./core/positions.js"; export * from "./core/store.js"; export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/checkin.js";`);
const file = (name) => fs.readFileSync(new URL(`./files/${name}-positions.csv`, import.meta.url), "utf8"), fid = M.readPositions(file("fidelity")), sch = M.readPositions(file("schwab"));
const cents = (v) => Math.round(v * 100) / 100, brief = (r) => r.accounts.map((a) => [a.name, cents(a.total), cents(a.cash), cents(a.odd), a.holds.filter((h) => !h.cash).map((h) => h.symbol).join(" ")]);
const day = (t) => new Date(t).toDateString(), DAY = 864e5, now = Date.now();

/* What's in each file. */
check("Fidelity's accounts", brief(fid), [["Individual - TOD", 32237.31, 819.18, 0, "VTI NVDA VXUS"], ["ROTH IRA", 38546.98, 24.1, 0, "FXAIX"], ["Health Savings Account", 14657.5, 0, 0, "FSKAX"], ["ACME CORP 401(K) PLAN", 145062.26, 0, 145062.26, ""]]);   // 133,092.26 and the BrokerageLink's 11,970, once
check("Schwab's accounts", brief(sch), [["Individual, ending 101", 13511.22, 310.22, 0, "SCHB BRK.B"], ["Roth Contributory IRA, ending 202", 38663.55, 0, 0, "SWTSX"], ["Designated Bene Plan/TOD, ending 303", 2010, 0, 0, "SGOV"], ["Inherited IRA, ending 404", 7550, 0, 0, "SWTSX"]]);
check("where they're from, and their day", [fid.from, day(fid.at), sch.from, day(sch.at), fid.problem + sch.problem], ["Fidelity", "Wed Dec 23 2026", "Schwab", "Wed Dec 23 2026", ""]);
for (const [name, r] of [["Fidelity", fid], ["Schwab", sch]]) check(`${name}: what's held adds up to each total`, r.accounts.filter((a) => !cents(a.odd) && Math.abs(a.total - a.cash - a.holds.filter((h) => !h.cash).reduce((x, h) => x + h.value, 0)) > 0.01), []);
check("no account number is passed on", /\d{5,}/.test(JSON.stringify([fid, sch].map((r) => r.accounts.map((a) => [a.id, a.name])))), false);
check("shares and prices", [fid.accounts[0].holds[0], sch.accounts[1].holds[0].shares], [{ symbol: "VTI", name: "VANGUARD INDEX FDS VANGUARD TOTAL STK MKT ETF", shares: 94.25, price: 250.1, value: 23571.93, cost: 19981, cash: false }, 2560.5]);

/* Other layouts: one Schwab account, its older headings, trades still settling, money owed, the same name twice, a file saved with tabs, another broker's. */
const one = (text) => M.readPositions(text), F = "Account Number,Account Name,Symbol,Description,Quantity,Last Price,Current Value\n";
check("one Schwab account, with the older headings", brief(one('"Positions for account Individual XXXX-1234 as of 04:01 PM ET, 11/30/2026"\n\n"Symbol","Description","Quantity","Price","Market Value","Security Type",\n"VTI","VANGUARD TOTAL","10","$300.00","$3,000.00","ETFs & Closed End Funds",\n"AAPL 01/15/2027 300.00 C","CALL APPLE","1","$12.40","$1,240.00","Option",\n"Cash & Cash Investments","--","--","--","-$250.00","Cash and Money Market",\n"Account Total","--","--","--","$3,990.00","--",\n')), [["Individual, ending 1234", 3990, -250, 1240, "VTI"]]);
check("money owed and trades still settling", brief(one(F + "Z1,Individual,SPAXX**,HELD IN MONEY MARKET,,,$500.00\nZ1,Individual,Pending Activity,,,,-$200.50\nZ1,Individual,-AAPL270115C300,AAPL CALL,-1,$12.00,($1200.00)\nZ1,Individual,912828XX1,UNITED STATES TREAS NTS,5000,99.5,$4975.00\n")), [["Individual", 4074.5, 299.5, 3775, ""]]);
check("two accounts with one name are told apart by their last digits", one(F + "223456789,ROTH IRA,FXAIX,FUND,1,$10.00,$10.00\n223450111,ROTH IRA,FXAIX,FUND,2,$10.00,$20.00\n").accounts.map((a) => a.name), ["ROTH IRA, ending 789", "ROTH IRA, ending 111"]);
check("tabs, and a mark at the start", brief(one("\uFEFF" + (F + "Z1,Individual,BRKB,BERKSHIRE,2,$500.00,$1000.00\n").replace(/,/g, "\t"))), [["Individual", 1000, 0, 0, "BRK.B"]]);
check("another broker's, with its trades below", brief(one("Account Number,Investment Name,Symbol,Shares,Share Price,Total Value,\n12345678,VANGUARD 500 INDEX ADMIRAL CL,VFIAX,10.5,600.00,6300.00,\n\nAccount Number,Trade Date,Transaction Type,Investment Name,Symbol,Shares,Share Price,Principal Amount,\n12345678,2026-12-01,Buy,VANGUARD 500 INDEX ADMIRAL CL,VFIAX,1,590.00,590.00,\n")), [["Account ending 678", 6300, 0, 0, "VFIAX"]]);
check("what can't be read says so", ["PK\u0003\u0004", "", "hello,there\n1,2", "Run Date,Action,Symbol,Description,Quantity,Price ($),Amount ($)\n12/01/2026,YOU BOUGHT,VTI,VANGUARD,1,330,-330"].map((t) => one(t).problem.split(".")[0]), ["That's a spreadsheet", "Cairn couldn't find any balances in that file", "Cairn couldn't find any balances in that file", "That looks like a list of transactions"]);

/* Which kind each name is. */
const kinds = { taxable: ["Individual - TOD", "JOINT WROS - TOD", "Individual", "Designated Bene Plan/TOD", "Designated Beneficiary Plan", "Brokerage Account", "Joint Tenant"], roth: ["ROTH IRA", "Roth Contributory IRA", "Roth Conversion IRA"], trad: ["Traditional IRA", "Rollover IRA", "Contributory IRA", "SEP-IRA", "SIMPLE IRA"], hsa: ["Health Savings Account", "HSA"], p457: ["CITY OF X 457(B)", "457 Deferred Comp"], plan: ["ACME 401(K) PLAN", "ACME 401K SAVINGS", "STATE UNIV 403(B)", "BrokerageLink", "Schwab Personal Choice Retirement Account", "PCRA", "ACME RETIREMENT SAVINGS PLAN", "BOEING VIP SAVINGS PLAN"],
  "": ["Inherited IRA", "Roth IRA BDA", "UTMA", "Custodial Account", "Education 529", "Cash Management (Individual)", "Family Trust", "Youth Account", "Investor Checking", "Something Else", "STOCK PLAN SERVICES"] };
for (const [k, names] of Object.entries(kinds)) check(`names that mean ${k || "ask"}`, names.filter((n) => M.kindOf(n) !== k), []);

/* Where they go. */
const base = { age: 40, retireAge: 65, income: 90000, essentialMonthly: 2500, totalMonthly: 4000, cash: 9000, planType: "401k", k401Balance: 60000, k401DeferralPct: 5, k401MatchRatePct: 0, goalAnnualSpend: 48000, filingStatus: "single", stateCode: "OH", hsaType: "none" };
const person = (more, rest = {}) => { const profile = { ...base, ...more }; return M.C.normalizeState({ onboarded: true, _updatedAt: now, answered: Object.fromEntries(Object.keys(profile).map((k) => ["profile." + k, 1])), profile, holdings: [], debts: [], ...rest }); };
const match = (s, r, chosen) => { const to = M.matchUp(s, r.accounts, M.placesFor(s, M.rowsFor(s)), chosen); return r.accounts.map((a) => to[a.id]); }, acct = (name, total, holds = []) => ({ id: "F: " + name, name, total, cash: 0, odd: 0, holds }), all = (...accounts) => ({ accounts });
const sample = M.C.normalizeState(M.sampleState("light"));
check("the sample's accounts find their places", match(sample, fid), ["brokerage", "p|iraRothBalance", "p|hsaBalance", "p|k401Balance"]);
check("one it can't place is left to the person", match(sample, sch), ["brokerage", "p|iraRothBalance", "brokerage", undefined]);
check("what was picked before wins, leaving out too", match({ ...sample, fileAccounts: { "Schwab: Inherited IRA, ending 404": "", "Schwab: Individual, ending 101": "p|k401Balance", "Schwab: Roth Contributory IRA, ending 202": "x|gone" } }, sch), ["p|k401Balance", "p|iraRothBalance", "brokerage", ""]);
const couple = person({ filingStatus: "mfj", iraRothBalance: 40000, partnerIraRothBalance: 21000, partnerK401Balance: 80000, k401Balance: 150000, partnerPlanType: "401k", partnerDeferralPct: 5 });
check("a couple's go by their last balances", match(couple, all(acct("ROTH IRA, ending 1", 21500), acct("ROTH IRA, ending 2", 41000), acct("A 401(K)", 153000), acct("B 401(K)", 82000))), ["p|partnerIraRothBalance", "p|iraRothBalance", "p|k401Balance", "p|partnerK401Balance"]);
check("and aren't guessed when neither is close", match(couple, all(acct("ROTH IRA", 90000))), [undefined]);
check("an account Cairn doesn't have yet can start", match(person({ k401Balance: 5000 }), all(acct("Rollover IRA", 8000), acct("Individual", 700))), ["p|iraBalance", "brokerage"]);
check("a brokerage account added by value takes the total", match(person({}, { holdings: [{ symbol: "US STOCKS", label: "US stocks", cls: "us", shares: 1, price: 900 }] }), all(acct("Individual", 700))), ["v|US stocks"]);
check("cash is never a choice", M.placesFor(sample, M.rowsFor(sample)).some((p) => p.to === "p|cash"), false);

/* The numbers it fills in. */
const fill = (s, r, chosen) => { const to = M.matchUp(s, r.accounts, M.placesFor(s, M.rowsFor(s)), chosen); return [M.fillFrom(s, r.accounts, to, M.rowsFor(s, Object.values(to))), to]; };
{ const [x] = fill(sample, fid); check("the sample's boxes", x.typed, { "p|iraRothBalance": 38547, "p|hsaBalance": 14658, "p|k401Balance": 145062, "h|0|shares": 94.25, "h|0|price": 250.1, "h|1|shares": 38, "h|1|price": 152.4 }); check("what's new, and cash that isn't counted", [x.adds.map((h) => [h.symbol, h.shares]), x.gone, x.cash, x.odd], [[["VXUS", 30]], [], 819, 0]); }
{ const [x] = fill(sample, sch); check("holdings the file doesn't have are pointed out", [x.gone, x.adds.map((h) => h.symbol), x.typed], [["h|0|shares", "h|1|shares"], ["SCHB", "BRK.B", "SGOV"], { "p|iraRothBalance": 38664 }]); }
{ const s = person({}, { holdings: [{ symbol: "BRK-B", shares: 3, price: 480 }, { symbol: "SPAXX", shares: 800, price: 1 }] }), r = one(F + "Z1,Individual,BRKB,BERKSHIRE,4,$500.00,$2000.00\nZ1,Individual,SPAXX**,HELD IN MONEY MARKET,900,$1.00,$900.00\nZ2,Joint,BRK/B,BERKSHIRE,1,$500.00,$500.00\n"), [x] = fill(s, r);
  check("one ticker in two accounts adds up, however it's written, and a money fund already listed isn't called uncounted", [x.typed, x.adds, x.cash], [{ "h|0|shares": 5, "h|0|price": 500, "h|1|shares": 900, "h|1|price": 1 }, [], 0]); }
{ const s = person({ filingStatus: "mfj" }), a = acct("ROTH IRA", 5000.6), [x, to] = fill(s, all(a), { [a.id]: "p|partnerIraRothBalance" }), rows = M.rowsFor(s, Object.values(to)); check("one that's new gets a row", [x.typed, rows.some((r) => r.id === "partnerIraRothBalance")], [{ "p|partnerIraRothBalance": 5001 }, true]); }

/* The check-in after it: new holdings were mostly there all along, so they aren't growth. */
const month = (s) => ({ ...s, checkins: [{ ...M.checkedIn({ ...s, checkins: [] }, {}, now)[0], at: now - 30 * DAY }] }), last = (s) => s.checkins[s.checkins.length - 1];
const visit = (s, typed, adds, went = { said: "yes" }, at = now) => { const next = M.withBalances(s, typed); M.settle(next, adds); next.checkins = M.checkedIn(next, went, at, s); return next; };
{ const s = month(person({}, { holdings: [{ symbol: "VTI", shares: 10, price: 250 }] })), add = [{ symbol: "SCHB", name: "SCHWAB US BROAD MARKET ETF", shares: 400, price: 25 }], x = visit(s, {}, add), o = M.outcome(x);
  check("found holdings go on the plan's line too", [last(x).added, last(x).found, o.market, o.gap === o.market - o.hoped, o.rows.some((r) => r.label === "Holdings Cairn didn't have before" && r.v === 10000)], [10000, 10000, -last(x).due, true, true]);
  check("they're added as Accounts would add them", [x.holdings.length, x.holdings[1].symbol, x.holdings[1].shares, x.symbolMeta.SCHB.name, x.profile.activeAccounts.brokerage], [2, "SCHB", 400, "Schwab US Broad Market ETF", true]);
  const fixed = visit(x, { "p|k401Balance": 60100 }, [], { said: "yes" }, now + DAY); check("correcting it later keeps them", [fixed.checkins.length, last(fixed).added], [2, 10000]);
  const less = visit(x, { "h|1|shares": 100 }, [], { said: "yes" }, now + DAY); check("and follows a change to them", last(less).added, 2500);
  const swap = visit(s, { "h|0|shares": 0 }, [{ symbol: "SCHB", name: "", shares: 101, price: 25 }]); check("sold to buy something else isn't new, and what's sold is gone", [last(swap).added, swap.holdings.map((h) => h.symbol)], [0, ["SCHB"]]);
  const bought = visit(s, {}, add, { said: "more", by: 10000 }); check("money said to have gone in isn't counted twice", [last(bought).added, M.outcome(bought).put], [0, last(bought).due + 10000]);
  const small = visit(s, {}, [{ symbol: "SCHB", name: "", shares: 10, price: 25 }]); check("a new fund bought with the month's savings isn't either", last(small).added, 0);
  const first = visit(month(person({})), {}, add); check("a first brokerage account counts once", last(first).added, 10000); }

/* What was paid, for the tax on selling. The made-up Fidelity file says 19,981 + 3,648 + 2,000 = 25,629. */
{ const paid = (s, r, chosen) => { const [x, to] = fill(s, r, chosen), d = M.withBalances(s, x.typed); M.settle(d, x.adds); return M.basisFrom(d, r.accounts, to); };
  check("the cost basis of every holding", paid(sample, fid), 25629);
  check("none when a holding isn't in the file, or has no cost listed", [paid(sample, sch), paid(person({}), one(F + "Z1,Individual,VTI,VANGUARD,4,$250.00,$1000.00\n"))], [null, null]);
  check("an account added by value takes its whole cost, cash included", M.basisFrom({ holdings: [{ symbol: "US STOCKS", label: "US stocks", cls: "us", shares: 1, price: 900 }] }, [{ id: "a", total: 900, cash: 100, cost: 700, holds: [] }], { a: "v|US stocks" }), 700);
  const had = person({ brokeragePaid: 6000 }, { holdings: [{ symbol: "VTI", shares: 40, price: 250 }] }), after = (shares, price = 250) => M.basisAfter(had, M.withBalances(had, { "h|0|shares": shares, "h|0|price": price }));
  check("without a file: a new price changes nothing, shares bought add their price, shares sold take their part", [after(40, 300), after(44, 300), after(30)], [6000, 7200, 4500]);
  check("and nothing until it's been said", M.basisAfter(person({}, { holdings: had.holdings }), had), 0); }

/* What a file has that wasn't listed comes out of "Everything else", by that much only. */
{ const base = M.C.normalizeState({ ...sample, holdings: [{ id: "a", symbol: "VTI", shares: 100, price: 250, avgCost: 200 }, { id: "b", symbol: "US STOCKS", label: "US stocks", cls: "us", shares: 1, price: 10000, avgCost: 10000 }, { id: "h_all", symbol: "BROKERAGE", label: "Everything else", cls: "us", shares: 1, price: 5000, avgCost: 0 }] });
  const left = (typed, adds = [], bought = 0, told = 0) => (M.extraIn(base, typed, adds, bought, told) || { left: null }).left;
  check("nothing more in the file takes nothing, and the market isn't more", [left({ "h|0|shares": 100, "h|0|price": 300 }), left({ "h|1|price": 10800 }), left({})], [null, null, null]);
  check("more shares and new holdings take what they're worth, never past 0", [left({ "h|0|shares": 112, "h|0|price": 250 }), left({}, [{ value: 900 }]), left({ "h|0|shares": 200, "h|0|price": 250 })], [2000, 4100, 0]);
  check("what was sold to buy something new counts", [left({ "h|0|shares": 60, "h|0|price": 250 }, [{ value: 10005 }]), left({ "h|0|shares": 0 }, [{ value: 24000 }])], [4995, null]);
  check("and what they meant to buy since isn't taken from it", [left({ "h|0|shares": 102, "h|0|price": 250 }, [], 500), left({ "h|0|shares": 104, "h|0|price": 250 }, [], 500)], [null, 4500]);
  check("nor is new money they say went in, on top of that", [0, 300, 500, 9000].map((told) => left({ "h|0|shares": 104, "h|0|price": 250 }, [], 500, told)), [4500, 4800, 5000, 5000]); }

/* Saving it. */
{ const back = M.C.normalizeState({ ...sample, fileAccounts: { a: "brokerage", b: "", c: 4, d: null } }); check("the choices are kept, damaged ones dropped", [back.fileAccounts, M.C.normalizeState({ ...sample, fileAccounts: "x" }).fileAccounts], [{ a: "brokerage", b: "" }, {}]); }
done("Positions");
