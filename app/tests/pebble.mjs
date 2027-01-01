/* Pebble phrase checks: what people type, and what should come back. Runs without a browser.
   node tests/pebble.mjs            checks
   node tests/pebble.mjs "a phrase" shows the reply on the sample household
   node tests/pebble.mjs --update   rewrites pebble-phrases.txt with today's outcomes; read the diff before keeping it */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { load, check, done } from "./core.mjs";
const M = await load(`export * from "./core/store.js"; export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/plan.js"; export { STEPS, stepFor } from "./core/setup.js"; export { FIELDS } from "./core/fields.js"; export * from "./pebble/brain.js"; export { reportedPlans, readFilings } from "./plans/directory.js"; export { TOPICS } from "./pebble/answers.js"; export { statesIn, asking, tidy } from "./pebble/language.js"; export { FACES } from "./ui/Mascot.jsx";`);
M.reportedPlans(readFileSync(new URL("../data/employer-matches.csv", import.meta.url), "utf8"));
M.readFilings(gunzipSync(readFileSync(new URL("../data/plan-directory.tsv.gz", import.meta.url))).toString());
const start = () => { M.C.state = M.C.normalizeState(M.sampleState("light")); return M.C.state; };
/* Sends lines one after another, the way the chat does, and returns the last reply. */
const talk = (lines, opts = {}) => {
  let staged = null, last = null, out = [], state = opts.state || start();
  for (const l of [].concat(lines)) {
    out = M.ask(l, { state, staged, last, tab: opts.tab });
    for (const r of out) {
      if (r.patch) staged = { ...staged, ...r.patch };
      for (const a of r.run || []) { if (a.apply) state = M.patched(state, a.apply); if (a.applyStaged) state = M.patched(state, staged); if (a.clear || a.applyStaged) staged = null; }
      last = M.remember(r, last);
    }
  }
  return Object.assign(out[out.length - 1], { all: out, staged, state });
};
/* What a phrase came to, in one word: what it saves, what it tries, which answer it reached, "chat" for small talk, "lost" for a shrug. */
const outcome = (out) => {
  const saved = Object.assign({}, ...out.flatMap((r) => r.run || []).map((a) => a.apply || {})), tried = Object.assign({}, ...out.map((r) => r.patch || {}));
  const list = (o) => Object.keys(o).filter((k) => !/Id$/.test(k)).map((k) => k.replace("profile.", "") + (typeof o[k] === "object" ? "" : "=" + o[k])).join(", ");
  return out.some((r) => r.lost) ? "lost" : Object.keys(saved).length ? "saves " + list(saved) : Object.keys(tried).length ? "tries " + list(tried) : out[out.length - 1].topic || "chat";
};
const LIST = new URL("pebble-phrases.txt", import.meta.url), phrases = readFileSync(LIST, "utf8").split("\n").filter((l) => l && l[0] !== "#").map((l) => l.split(" => "));
const said = (l, s = M.sampleState("light")) => M.ask(l, { state: (M.C.state = M.C.normalizeState(s)), staged: null, last: null, tab: "overview" });
if (process.argv[2] === "--update") { const now = new Map(phrases.map(([l]) => [l, outcome(said(l))])); writeFileSync(LIST, readFileSync(LIST, "utf8").split("\n").map((l) => !l || l[0] === "#" ? l : `${l.split(" => ")[0]} => ${now.get(l.split(" => ")[0])}`).join("\n")); process.exit(0); }
if (process.argv[2]) { for (const { all, state, ...r } of [talk(process.argv.slice(2))]) for (const x of all) { const { all: _, state: __, ...y } = x; console.log(JSON.stringify(y, null, 1)); } process.exit(0); }

/* Every suggested question has to lead somewhere: each topic's own example, and every chip an answer offers. */
const extra = [...M.YOURS, ...M.EVERYDAY, ...M.MONEY], asks = [...M.TOPICS, ...extra].map((x) => x.ask);
const seen = new Set(), queue = [...asks];
for (const x of M.TOPICS) { const r = talk(x.ask); check(`"${x.ask}" reaches ${x.id}`, r.lost ? "lost" : r.topic, (g) => g === x.id || (["fees", "next", "window"].includes(x.id) && g !== "lost")); }
for (const tab of ["overview", "plan", "accounts", "finder", "taxes", "investing", "retirement", "goals"]) queue.push(...M.suggest(start(), tab));
while (queue.length) { const q = queue.pop(); if (seen.has(q)) continue; seen.add(q); const r = talk(q); check(`chip "${q}"`, !!r.lost, false); queue.push(...(r.chips || [])); for (const [, a] of r.acts || []) if (a.ask) queue.push(a.ask); if (seen.size > 900) break; }
check("every chip was followed", queue.length, 0);
const known = talk("I work at Chevron"), filed = talk("I work at Wegmans"), told = talk(["I work at Wegmans", "50% of the first 6% of pay"]);
check("a new employer is saved with its match", [!!known.staged, known.state.planId, known.state.profile.k401MatchRatePct], [false, "chevron", 400]);
check("one without a formula asks for it", [filed.state.planName, filed.state.profile.k401MatchRatePct, /doesn't say how the match works/.test(filed.say)], ["Wegmans Food Markets", 0, true]);
check("and takes the answer", told.state.profile.k401MatchRatePct + "@" + told.state.profile.k401MatchCapPct, "50@6");
check("asking about a filing", talk("What does Wegmans match?").say, (x) => /doesn't say how the match works/.test(x) && /a person/.test(x));
check("an employer with an & in it", talk("What does AT&T match?").say, (x) => /^AT&T's public filing/.test(x));
check("dollar steps in words", talk("What does Nvidia match?").say, (x) => /first \$6,000 you put in, then 50% of the next \$11,000/.test(x));
check("everyday words aren't employers", ["I work at night", "my company is great", "which plan is cheapest?", "is my plan any good?"].map((q) => (talk(q).state.planId || "").startsWith("dol-")), [false, false, false, false]);
check("compare with a filing", talk("Compare Google and Wegmans").say, (x) => /can't compare/.test(x));
check("no match says so", talk("Does IBM match?").say, (x) => /doesn't match/.test(x) && /January 2024/.test(x));
for (const q of ["Should I open a brokerage window?", "What does a window cost?"]) check(`a flat fee is told in dollars: ${q}`, talk(q).rows.map((r) => [r.value, r.sub || ""]), (x) => x[0][0] === "$639 this year" && x[1][0] === "$171 this year" && /^A flat \$100 a year, which I assume/.test(x[1][1]) && x[2][0] === "$37,099" && !/%/.test(x[1][0]));
{ const s = M.sampleState("light"), out = (p) => ({ ...s, holdings: [], extraAccounts: [], profile: { ...s.profile, age: 62, retireAge: 62, income: 0, seIncome: 0, ssBenefitAt67: M.model(M.C.normalizeState(s)).ss.info.youPia, k401Balance: 1e6, iraBalance: 0, iraRothBalance: 0, hsaBalance: 0, k457Balance: 0, ...p } });
  check("retiring now with a sum lives on it from this year", said("Can I retire at 62 with $1 million?")[0].rows[0].value, M.model(M.C.normalizeState(out())).safe.spend.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })); }
check("window from a filing", talk("does UPS have a brokerage window?").say, (x) => /^Yes/.test(x) && /Schwab/.test(x));

/* The phrase list: things people type, each with what it should come to. */
const replies = []; for (const [l, want] of phrases) { const out = said(l); check(`"${l}"`, outcome(out), want); replies.push(...out.map((r) => [l, r])); }
for (const l of seen) replies.push(...said(l).map((r) => [l, r]));
/* Pebble only says it works without the internet to someone who asks, never shows a box to tick, and every Edit or Add it offers
   leads to the one place that number is typed. */
{ const words = ([l, r]) => JSON.stringify([r.say, r.more, r.rows]), asked = /internet|offline|wi-?fi/i;
  check("being offline isn't brought up", replies.filter((x) => /offline|without the internet|need the internet/i.test(words(x)) && !asked.test(x[0])).map(([l]) => l), []);
  check("but a straight question gets a straight answer", [talk("Do you work offline?").say, talk("Is my data private?").say], ([a, b]) => /work without the internet/.test(a) && /stays/.test(b) && !/internet/.test(b));
  check("nothing is ticked off", replies.filter((x) => /\btick(ed|s)?\b(?! the)|checkbox|save to my numbers/i.test(words(x))).map(([l]) => l), []);
  const field = (k) => !!M.stepFor(k) || M.STEPS.some(([id]) => id === k), lost = replies.flatMap(([l, r]) => (r.acts || []).filter(([, a]) => a.go && a.go[0].startsWith("setup:") && !field(a.go[0].slice(6))).map(([name]) => l + ": " + name)); check("every Edit opens the form somewhere", lost, []);
  check("and no reply sends someone to a page to change what the form holds", replies.flatMap(([l, r]) => (r.acts || []).filter(([name, a]) => a.go && a.go[0] === "accounts" && !a.go[1]).map(([name]) => l + ": " + name)), []); }
/* A step's buttons are the ones it has on Plan. */
{ const s = start(), names = (id) => { const i = M.checklist(s).items.find((x) => x.id === id); return i && talk("Tell me about: " + i.title).acts.map(([n]) => n); };
  { let d = s; for (let i; (i = M.checklist(d).open.find((x) => x.kind !== "mine" && !x.rate));) { const e = M.clone(d); M.mark(e, i, M.ending(d, i) === "start" ? "start" : "done"); d = M.C.normalizeState(e); } check("nobody is told they're caught up while a step is under way", [M.checklist(d).under.length > 0, /^Keep going/.test(talk("What should I do next?", { state: d }).say)], [true, true]); start(); }
  check("a step that's a number is tried first", names("act_match")[0], "Try it in my numbers"); check("a long one is started, not marked done", names("act_high_apr"), (x) => x.includes("I've started this") && !x.includes("Mark done")); }
check("a question never saves anything", phrases.map(([l]) => l).concat(asks).filter((l) => M.asking(M.tidy(l)) && said(l).some((r) => (r.run || []).some((a) => a.apply))), []);

/* A partner's numbers go to the partner's boxes, and never over your own. */
const couple = () => { const s = M.sampleState("light"); Object.assign(s.profile, { filingStatus: "mfj", partnerAge: 36, partnerIncome: 60000 }); return s; };
for (const [l, want] of Object.entries({
  "my wife has 80k in her 401k": "saves partnerK401Balance=80000", "my husband has 30k in his roth ira": "saves partnerIraRothBalance=30000", "my husband wants to retire at 60": "saves partnerRetireAge=60", "what if my wife retires at 60": "tries partnerRetireAge=60",
  "my wife's employer matches 50% of the first 6%": "saves partnerMatchRatePct=50, partnerMatchCapPct=6, partnerProfitSharingPct=0", "my husband gets 1500 a month in social security": "saves partnerSsAt67=1500", "my wife makes 70k and has 80k in her 401k": "saves partnerIncome=70000, partnerK401Balance=80000",
  "my husband is 40 and makes 90k": "saves partnerAge=40, partnerIncome=90000", "she has 80k in her 401k": "saves partnerK401Balance=80000", "my wife has 10k in savings": "chat", "my wife's employer puts in 4%": "chat", "my wife spends 500 a month": "chat", "my wife works at Chevron": "theirjob", "my wife just turned 40": "saves partnerAge=40",
  "I make 100k and my wife makes 80k": "saves income=100000, partnerIncome=80000", "my husband and I want to retire at 60": "tries retireAge=60", "how much does my wife make": "chat", "my mom has 200k in her 401k": "chat",
})) check(`couple: "${l}"`, outcome(said(l, couple())), want);
check("a partner's car loan doesn't replace yours", said("my husband owes 20k on his car", couple())[0].run[0].apply.debts.map((d) => d.balance), [4800, 11200, 20000]);

/* Other people's numbers: no pay, retired, in debt, nothing entered. Each household gets a third of the questions. */
const BROKEN = /NaN|undefined|Infinity|\[object|\bnull\b|  | \.(?!\d)|\.\.|,,/, homes = [M.blankState("light"), ...createRequire(import.meta.url)("./households.cjs").list.map((s) => s === "__sample" ? M.sampleState("light") : s)], faults = [];
homes.forEach((home, i) => asks.forEach((q, j) => {
  if (j % 3 !== i % 3) return;
  try {
    for (const r of said(q, home)) {
      const words = [r.say, ...r.more, ...r.chips, ...r.acts.map((a) => a[0]), ...r.rows.flatMap((x) => [x.label, x.sub, x.value, x.from, x.to].filter((v) => v !== undefined)), ...(r.table ? [...r.table.head, ...r.table.rows.flat()] : [])].map(String), bad = words.find((x) => BROKEN.test(x));
      if (bad || !r.say || r.lost || !M.FACES.includes(r.face) || (r.fields || []).some((f) => !M.FIELDS[f])) faults.push(`${i} ${q}: ${bad || r.face + " " + r.say}`);
    }
  } catch (e) { faults.push(`${i} ${q}: ${e.message}`); }
}));
check("no broken answers for other households", faults, []);
/* The match, one question after another: every one lands on the match, nothing is staged, and the figures are worked out by hand.
   Pay of $480,000 and 6% of it is $28,800. A plan counts $360,000 of pay, so 8% of that is $28,800 too, and 6% on each paycheck is $21,600. */
{ const chat = (lines, more, name = "Acme") => { const s = M.C.normalizeState(M.clone(M.sampleState("light"))); Object.assign(s.profile, { filingStatus: "single", planType: "401k", income: 480000, age: 55, retireAge: 65, k401DeferralPct: 6, k401MatchRatePct: 50, k401MatchCapPct: 8, k401Match2RatePct: 0, k401Match2CapPct: 0, k401Match3RatePct: 0, k401Match3CapPct: 0, k401MatchMaxDollars: 0, k401MatchInDollars: 0, profitSharingPct: 0, k401MatchCatchUp: "no" }, more); Object.assign(s, { planName: name, planId: "" }); M.C.state = s;
    let last = null, staged = null; return lines.map((l) => { const [r] = M.ask(l, { state: s, staged, last, tab: "overview" }); if (r.patch) staged = { ...staged, ...r.patch }; last = M.remember(r, last); return r; }); };
  const lines = ["Explain the 401k match to me", "Am I getting my full match?", "Why is it 6", "What is Delta Air Lines' 401k", "Wouldn't the full match be at 8%?", "So I'm not getting the full amount of money", "why?", "why not 8%?", "So there's a limit to the 401(k) match based on salary, so it can cap out before the percentage is matched by the employee?"], text = (r) => [r.say, ...r.rows.map((x) => x.value)].join(" ");
  const has = (r, ...xs) => xs.every((x) => text(r).includes(x)), a = chat(lines), b = chat(lines, { k401MatchCatchUp: "unknown" });
  check("the match chat stays on the match", [a, b].flat().filter((r) => r.lost || r.patch || r.topic !== "match" && !/^Delta/.test(r.say)).map((r) => r.say), []);
  check("catch-up money not matched", [has(a[0], "$12,250"), has(a[1], "$12,250", "$10,800", "6.9%", "$24,500"), has(a[2], "$28,800", "$24,500", "6.9%"), has(a[3], "$21,600", "6%"), /^Yes, 8% gets all \$12,250/.test(a[4].say), /^You may be missing some/.test(a[5].say), has(a[6], "6.8%"), /^8% gets/.test(a[7].say), has(a[8], "$360,000", "$24,500", "$12,250")], Array(9).fill(true));
  check("pay above what a plan can count", [has(b[1], "$14,400", "$10,800", "8%"), has(b[2], "$28,800", "$360,000"), /^Yes, 8% gets all \$14,400/.test(b[4].say), has(b[8], "$360,000", "$28,800", "$14,400")], Array(4).fill(true));
  // Trying a match never makes it the employer's own rule.
  const [tried, , after] = chat(["What if my match was 100% of the first 8%?", "Am I getting my full match?", "wouldn't the full match be at 8%?"], { income: 90000, age: 35 }); const mid = chat(["What if my match was 100% of the first 8%?", "Am I getting my full match?"], { income: 90000, age: 35 })[1];
  check("a match being tried isn't told as the employer's", [tried, mid, after].map((r) => [/Acme/.test(r.say), /100% of the first 8%|\$7,200/.test(r.say)]), Array(3).fill([false, true]));
  check("a tried match still names the saved one", mid.more.some((x) => /saved is 50% of the first 8%/.test(x)), true);
  // Ordinary pay, too little, too much, no match, a cap in dollars, steps, dollar steps: whole sentences every time.
  const odd = []; for (const more of [{ income: 90000, age: 34, k401DeferralPct: 4 }, { income: 90000, age: 34, k401DeferralPct: 0 }, { income: 200000, age: 35, k401DeferralPct: 15, k401MatchCapPct: 6 }, { income: 200000, k401MatchCapPct: 100, k401MatchCatchUp: "unknown" }, { income: 90000, k401MatchRatePct: 0 }, { income: 150000, k401MatchMaxDollars: 2000 }, { income: 700000, k401MatchRatePct: 100, k401MatchCapPct: 3, k401Match2RatePct: 50, k401Match2CapPct: 2 }, { income: 120000, k401MatchInDollars: 1, k401MatchCapPct: 6000, k401MatchRatePct: 100 }, { income: 150000, planType: "simple", k401MatchRatePct: 100, k401MatchCapPct: 3 }, { income: 0 }])
    chat([...lines, "is there a limit on the match?", "do I lose match if I max out early?", "does my employer match catch-up contributions?", "if I put in 10% do I get the full match?", "isn't the full match 4%?", "am I leaving money on the table?"], more).forEach((r, i) => { const words = [r.say, ...r.more, ...r.chips, ...r.acts.map((x) => x[0]), ...r.rows.flatMap((x) => [x.label, x.value, x.from, x.to].filter((v) => v !== undefined))].map(String), x = words.find((w) => BROKEN.test(w)); if (x || r.patch || (r.lost && more.income !== 0 && more.k401MatchRatePct !== 0)) odd.push(`${JSON.stringify(more)} ${i}: ${x || r.say}`); });
  check("match answers in other households", odd, []); }
/* Winning the lottery: the odds count the money, and match the ones the pages show once the same sum is typed in as a brokerage account. */
{ const home = (o) => { const s = M.sampleState("light"); Object.assign(s.profile, o); return s; }, off = [], pcts = (r) => (r.say.match(/\d+%\+?/g) || []), won = (s, sum, patch = {}) => { const x = M.patched(M.C.normalizeState(s), patch); x.holdings = [...x.holdings, { id: "won", symbol: "WON", shares: sum, avgCost: 1, price: 1, assetClass: "us" }]; x.profile.brokeragePaid += sum; return M.oddsPct(M.model(x).mc.successRatePct); };
  const working = [home({}), home({ filingStatus: "single", age: 55, retireAge: 64, income: 90000, goalAnnualSpend: 60000 }), home({ filingStatus: "mfj", age: 45, partnerAge: 43, partnerIncome: 70000, partnerRetireAge: 62, retireAge: 62, goalAnnualSpend: 90000 })];
  for (const [i, s] of working.entries()) for (const [q, sum] of [["What if I win the lottery?", 1e6], ["I won the powerball for 3 million", 3e6], ["What if I win 5 million in the lottery?", 5e6], ["what if we won half a million dollars", 5e5]]) {
    const r = said(q, s)[0], want = [won(s, sum, { "profile.retireAge": s.profile.age + 1 }), won(s, sum), M.oddsPct(M.model(M.C.normalizeState(s)).mc.successRatePct)];
    if (String(pcts(r)) !== String(want) || !r.say.includes(`retire at ${s.profile.retireAge}`) || r.run || r.patch) off.push(`${i} ${q}: ${r.say} (want ${want})`);
  }
  check("winnings count while you're working", off, []);
  // Stopping next year is already the plan, or it's what the plan has to use for someone working past the age they typed.
  const soon = [home({ age: 61, retireAge: 62, goalAnnualSpend: 70000 }), home({ age: 68, retireAge: 65, income: 60000, goalAnnualSpend: 70000 })].map((s) => [said("What if I win the lottery?", s)[0], won(s, 1e6)]);
  check("winnings when you stop next year anyway", soon.map(([r, want]) => [/already has you stopping next year/.test(r.say), pcts(r)[0] === want, /retire at/.test(r.say)]), [[true, true, false], [true, true, false]]);
  // Single on $90,000 with nothing pre-tax, less the $16,100 standard deduction: $10,970 of federal tax in 2026, and $353,300 with $1 million more.
  { const r = said("What if I win a million dollars?", home({ filingStatus: "single", taxYear: 2026, income: 90000, k401DeferralPct: 0, hsaAnnualContrib: 0, iraAnnualContrib: 0, kids: 0 }))[0]; check("what federal tax takes from a prize", r.more.find((x) => /before tax/.test(x)), (x) => /about \$342k of it this year and leaves about \$658k/.test(x)); }
  // An age they name is used in place of next year.
  { const r = said("What if I win 2 million in the lottery and retire at 60?", working[1])[0], x = M.patched(M.C.normalizeState(working[1]), { "profile.retireAge": 60 }); check("an age to stop at", [/Retire at 60 and/.test(r.say), pcts(r)[0]], [true, won(x, 2e6)]); }
  check("under $100,000 it says where the money goes", ["What if I win $20,000 in the lottery?", "I won $500 on a scratch ticket"].map((q) => said(q, working[1])[0].topic), ["windfall", "windfall"]);
  check("more winnings never lower the odds", ["150k", "300k", "1 million", "3 million"].map((v) => parseInt(pcts(said(`I won the lottery for ${v}`, working[1])[0])[0])), (x) => x.every((v, i) => !i || v >= x[i - 1]) && x[0] < x[3]); }
/* Someone who has stopped working is never talked to as if they hadn't: no date to retire, no "you're heading for", no more to invest.
   70 and past the age they typed, 66 with a partner still working, and 62 before Social Security and Medicare. */
{ const out = (o) => { const p = { filingStatus: "single", stateCode: "FL", age: 70, retireAge: 65, income: 0, planType: "none", k401Balance: 0, iraBalance: 500000, cash: 12500, essentialMonthly: 2500, totalMonthly: 3500, planMonthlyContrib: 0, ssClaimAge: 67, ssBenefitAt67: 2100, goalAnnualSpend: 55000, hsaType: "none", ...o }; return { onboarded: true, _updatedAt: 1, answered: Object.fromEntries(Object.keys(p).map((k) => ["profile." + k, 1])), profile: p, holdings: [], debts: [] }; };
  const one = out(), pair = out({ age: 66, filingStatus: "mfj", partnerAge: 60, partnerIncome: 80000, partnerRetireAge: 65, iraBalance: 400000, goalAnnualSpend: 80000 }), early = out({ age: 62, retireAge: 60, iraBalance: 700000, goalAnnualSpend: 48000, feePct: 0.7 });
  const AHEAD = /\bretiring at\b|\bheading for\b|\byou retire\b|\bRetire at\b|\bby 6[05]\b(?! and)|^About \$[\d,]+ a year from|\b(before|after) your plan\b|\bwork until\b|\bstop adding\b|\bstop saving\b|\bretire at \d|When (can|could) I retire|What if I (invest|save) \$/;
  const typed = ["Can I retire?", "What if I retire at 60?", "Can I retire at 65?", "What would it take to retire at 72?", "Compare retiring at 67 and 72", "What if I invest $250 more a month?", "What if I spend 45000 a year?", "Do I have enough?", "am I saving enough?", "when will I hit 1 million", "What if I win the lottery?", "What if I spend $300 less a month?"], wrong = [];
  [one, pair, early].forEach((home, i) => [...asks, ...typed].forEach((q) => {
    for (const r of said(q, home)) {
      const words = [r.say, ...r.more, ...r.chips, ...r.acts.map((a) => a[0]), ...r.rows.flatMap((x) => [x.label, x.sub, x.value, x.from, x.to])].filter((v) => v !== undefined).map(String), bad = words.find((x) => (AHEAD.test(x) && !/^A common guide/.test(x)) || BROKEN.test(x));
      if (bad || (r.levers || []).some((k) => /retireAge|planMonthlyContrib/.test(k)) || r.acts.some(([, a]) => a.stage && "profile.retireAge" in a.stage)) wrong.push(`${i} ${q}: ${bad || "offers a later date"}`);
    }
  }));
  check("someone retired isn't told when to retire", wrong, []);
  check("nor in the questions Pebble suggests", ["overview", "retirement", "plan"].flatMap((tab) => M.suggest(M.C.normalizeState(one), tab)).filter((x) => AHEAD.test(x)), []);

  // The figures behind those answers.
  const s = M.C.normalizeState(one), m = (M.C.state = s, M.model(s)), odds = (patch) => Math.round(M.model(M.patched(s, patch)).mc.successRatePct), enough = said("Do I have enough?", one)[0], when = said("When could I retire?", one)[0], later = said("What if I retire at 72?", one)[0], none = said("Can I retire at 65?", one)[0], less = said("What if I invest $250 more a month?", one)[0];
  check("what's short is said the same way twice", [enough.say.includes("$382k short"), enough.rows.find((x) => x.label === "Short by").value, Math.round((m.goal.targetNestEgg - 500000) / 1000)], [true, "$382k", 382]);
  check("and nothing is short when nothing is", said("Do I have enough?", out({ iraBalance: 1500000 }))[0].rows.find((x) => x.label === "Short by").value, "Nothing");
  const spend = when.acts[0][1].stage["profile.goalAnnualSpend"];
  check("a budget it offers holds up", [/^You already have/.test(when.say), when.say.includes(`$${spend.toLocaleString("en-US")}`), odds({ "profile.goalAnnualSpend": spend }) >= 85, odds({ "profile.goalAnnualSpend": spend + 1000 }) < 85], [true, true, true, true]);
  check("a later date is going back to work", [/going back to work/.test(later.say), later.say.includes(`${odds({ "profile.retireAge": 72 })}%`), later.patch], [true, true, { "profile.retireAge": 72 }]);
  check("a date in the past changes nothing", [/already stopped/.test(none.say), none.patch], [true, undefined]);
  check("new investing becomes spending less", [less.patch, less.acts[0][1].stage, less.say.includes(`${odds({ "profile.goalAnnualSpend": 52000 })}%`)], [undefined, { "profile.goalAnnualSpend": 52000 }, true]);
  check("years are counted from now", [said("what if I work two more years", one)[0].patch, said("how much will I have at 80?", one)[0].say.includes("10 years of living on it")], [{ "profile.retireAge": 72 }, true]);
  check("saying when you stopped is saved as you said it", outcome(said("I retired in 2020", out({ age: 70, retireAge: 62 }))), `saves retireAge=${70 - (new Date().getFullYear() - 2020)}`);
  // Still working past the age you typed: this year is worked through, so the figures are for next year.
  const late = said("What are my odds?", out({ age: 68, income: 60000 }))[0]; check("working past the age you typed", [/retiring at 69/.test(late.say), late.rows[0].label, late.rows[1].value !== "$0"], [true, "Middle result at 69", true]);
}
/* A mortgage next to the day someone stops: gone by then, still running and not said, or said either way. */
{ const home = (p) => said("Will my mortgage be gone when I retire?", { ...M.blankState(), onboarded: true, answered: Object.fromEntries(["age", "retireAge", "income", "goalAnnualSpend", "k401Balance", "cash", "essentialMonthly", "totalMonthly", "planType", "k401DeferralPct"].map((k) => ["profile." + k, 1])), debts: [{ id: "m", name: "Mortgage", balance: 250000, apr: 6, minPayment: 1600 }],
    profile: { ...M.blankState().profile, age: 40, retireAge: 60, income: 90000, goalAnnualSpend: 50000, k401Balance: 300000, cash: 20000, essentialMonthly: 2500, totalMonthly: 4000, planType: "401k", k401DeferralPct: 10, stateCode: "OH", mortgageDebtId: "m", ...p } })[0];
  const gone = home({ retireAge: 67 }), ask = home({}), yes = home({ spendHasMortgage: "yes" }), no = home({ spendHasMortgage: "no" });
  check("a mortgage that's done by then", [gone.topic, /^Yes\. It's on course to be paid off when you're about 65/.test(gone.say)], ["houseretire", true]);
  check("one that isn't gets the question", [/^Not yet\. .*about 65, after you stop at 60/.test(ask.say), ask.fields], [true, ["spendHasMortgage"]]);
  check("and an answer that fits what was said", [/count on spending less once it ends/.test(yes.say), /add the payments, \$19,200 a year/.test(no.say), yes.fields, no.fields], [true, true, [], []]); }
/* A couple, one of them left: what the page shows, and nothing worked out for someone single. */
{ const two = (p) => said("What if one of us dies first?", (() => { const s = M.sampleState("light"); Object.assign(s.profile, { filingStatus: "mfj", partnerAge: 33, partnerIncome: 50000, partnerRetireAge: 58 }, p); return s; })())[0], a = two({}), x = M.model(M.C.state).alone;
  check("one of a couple left, both ways round", [a.topic, a.say.includes(`At 80, your partner's money would last in ${Math.round(x.partner.odds)}%`), a.say.includes(`yours in ${Math.round(x.you.odds)}%`), a.rows[1].value], ["alone", true, true, "$" + Math.round(x.you.ss).toLocaleString("en-US")]);
  check("not a question for one person", said("What if my wife dies?")[0].fields, ["filingStatus"]); }
{ const t = said("Should I itemize?", (() => { const s = M.sampleState("light"); Object.assign(s.profile, { propertyTax: 16000, charityYearly: 3000 }); return s; })())[0]; check("itemizing once the list is longer", [/^Yes\. Yours come to \$[\d,]+, against the standard deduction of \$16,100/.test(t.say), /already counting it/.test(t.say)], [true, true]); }
done("Pebble");
