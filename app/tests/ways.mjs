/* Pebble's other explanations (pebble/ways.js). Asked about a step or a figure, it never says what the page already says,
   never says the same thing twice in a row, and always leaves somewhere to go. Runs without a browser. */
import { createRequire } from "node:module";
import { load, check, done } from "./core.mjs";
const M = await load(`export * from "./core/engine.js"; export * from "./core/samples.js"; export * from "./core/plan.js"; export { spareWhy } from "./core/spare.js"; export { explainFigure } from "./core/explain.js"; export { FACES } from "./ui/Mascot.jsx"; export { cashFlow } from "./core/extras.js"; export { missing, noPay } from "./core/fields.js"; export { TERMS } from "./pebble/glossary.js"; export * from "./pebble/brain.js"; export * from "./pebble/ways.js"; export { TOPICS } from "./pebble/answers.js"; export { YOURS } from "./pebble/yours.js"; export { MONEY } from "./pebble/money.js"; export { EVERYDAY } from "./pebble/everyday.js";`);
const homes = createRequire(import.meta.url)("./households.cjs").list.map((s) => M.C.normalizeState(s === "__sample" ? M.sampleState("light") : s)), sample = homes[0];
const BROKEN = /NaN|undefined|Infinity|\[object|\bnull\b|  | \.(?!\d)|\.\.|,,|\$-|−\$/, words = (t) => String(t).toLowerCase().replace(/\$?\d[\d,.]*[km%]?/g, "#").replace(/[^a-z#' ]/g, " ").split(/\s+/).filter(Boolean);
/* The longest run of words two texts share. */
const RUN = 7, runs = (t) => { const w = words(t); return new Set(w.slice(0, Math.max(0, w.length - RUN + 1)).map((_, i) => w.slice(i, i + RUN).join(" "))); };
const shares = (a, b) => { const other = runs(b); return [...runs(a)].find((x) => other.has(x)); };
/* Whether a second explanation is mostly the first one's words. Seven in a row is only the plainest way to repeat. */
const SMALL = new Set("the and but for from with its are was were been that this these those you your yours our they them their there here what when where which who how than then not yes does did don't doesn't can can't could would will won't may might has have had more most less least much many some any all each every one two about over out off just only still even too very also into after before until while same other another".split(" "));
const bag = (t) => new Set(t.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !SMALL.has(w)).map((w) => w.replace(/'\w+$/, "").replace(/(ing|ers|er|ed|es|s|ly)$/, "").slice(0, 6)));
const echoes = (first, next) => { const a = bag(first), b = [...bag(next)], n = b.filter((w) => a.has(w)); return n.length >= 4 && n.length / b.length >= 0.4 ? n.join(" ") : ""; };
const say = (raw, state, last, more) => M.ask(raw, { state, staged: null, last, tab: "plan", ...more })[0];

/* Asks once, then for another way until there's nothing left to tell. */
function through(raw, state, page, said, more, name, faults, need) {
  M.C.state = state;
  let last = null, r = say(raw, state, null, more), told = [];
  for (let i = 0; i < 9; i++) {
    const all = page.join(" "), again = shares(r.say, all) || told.map((t) => shares(r.say, t)).find(Boolean);
    if (r.lost || BROKEN.test(r.say) || !M.FACES.includes(r.face)) faults.push(`${name}: ${r.say}`);
    if (again) faults.push(`${name} repeats "${again}"`);
    const mostly = r.face !== "numbers" && said.map((t) => echoes(t, r.say)).find(Boolean); if (mostly) faults.push(`${name.replace(/^\d+ /, "")} is mostly the page (${mostly}): ${r.say}`);
    if (r.chips.length < 2) faults.push(`${name} leaves nowhere to go`);
    if (more && more.at && (r.steps || r.acts.length || r.rows.length)) faults.push(`${name} lists what's already open`);
    told.push(r.say); last = M.remember(r, last);
    if (!r.chips.includes(M.ANOTHER)) break;
    r = say(M.ANOTHER, state, last, { ...more, figure: "" });
  }
  if (told.length < need) faults.push(`${name} has ${told.length} ways`);
}

/* Every step on every household's Plan, asked from the step itself and from the list. */
{ const faults = []; let n = 0;
  homes.forEach((s, h) => { M.C.state = s; const list = M.checklist(s);
    for (const i of [...list.now, ...list.next, ...list.under, ...list.paper].filter((x) => x.kind !== "mine")) { const { say: why, more } = M.reasons(s, i), page = [i.title, why, ...more, i.impact, i.detail, ...i.steps.map(([, t]) => t), ...(i.math || []).flat()].filter(Boolean).map(String); n++;
      through(i.kind === "info" ? "Tell me about: " + i.title : M.whyAsk(i), s, page, [why, ...more], i.kind === "info" ? null : { at: "step-" + i.id }, `${h} ${i.id}`, faults, 2); } });
  check(`no step is explained in the page's own words (${n} steps)`, [n > 150, [...new Set(faults)].slice(0, 12)], [true, []]); }
/* Every figure that opens, the same way. */
{ const faults = []; let n = 0;
  homes.forEach((s, h) => { M.C.state = s; for (const name of [...Object.keys(M.ofFigure), "move"]) { let x; try { x = M.explainFigure(name, s); } catch { continue; } if (name === "move" && !M.nextMove(s).item) continue; n++;
    through("Tell me about: " + x.title.toLowerCase(), s, [x.title, ...x.rows.flatMap((r) => [r.label, r.sub || ""]), ...x.notes], x.notes, { figure: name }, `${h} ${name}`, faults, 2); } });
  check(`nor any figure (${n} figures)`, [n > 300, [...new Set(faults)].slice(0, 12)], [true, []]); }
/* A step reached from Pebble still has how to do it, and ways to act on it. */
{ const r = say("Tell me about: " + M.checklist(sample).now[0].title, sample); check("from the list, how to do it comes along", [!!r.steps, r.acts.length > 1], [true, true]); }

/* Every subject, for every household: nothing broken, no two ways alike, and every question it leads to has an answer. */
{ const faults = [], asked = new Set(), some = {};
  homes.forEach((s, h) => { M.C.state = s; const c = { s, m: M.model(s), t: "", raw: "", a: [] };
    for (const [id, x] of Object.entries(M.SUBJECTS)) { x.next.forEach((q) => asked.add(q)); let said = []; for (const [k, f] of Object.entries(x.ways)) { try { const t = f(c); if (!t) continue; if (BROKEN.test(t) || !/[.?]$/.test(t)) faults.push(`${h} ${id} ${k}: ${t}`); if (said.some((o) => shares(t, o))) faults.push(`${id} ${k} says what another way does`); said.push(t); (some[id] ||= new Set()).add(k); if (t.split(" ").length > 62) faults.push(`${id} ${k} is long`); } catch (e) { faults.push(`${h} ${id} ${k}: ${e.message}`); } } } });
  for (const id of Object.keys(M.SUBJECTS)) if (!some[id] || some[id].size < 2) faults.push(`${id} has ${some[id] ? some[id].size : 0}`);
  check("every way holds up in every household", [...new Set(faults)].slice(0, 12), []);
  check("every question it leads to is answered", [...asked].filter((q) => { const r = say(q, sample); return r.lost; }), []); }
/* A new question has to say whether there's another way to put its answer. */
const every = [...M.TOPICS, ...M.YOURS, ...M.MONEY, ...M.EVERYDAY].map((x) => x.id);
check("every question is on one list", every.filter((id) => !!M.ofTopic[id] === M.SAYS_ITSELF.has(id)), []);
check("and each list only has real ones", Object.values(M.ofTopic).filter((id) => !M.SUBJECTS[id]).concat(Object.values(M.ofFigure).filter((id) => !M.SUBJECTS[id])), []);

/* Asked again: another way, never the same words, and what people type for it. */
{ const faults = [];
  for (const x of [...M.TOPICS, ...M.YOURS, ...M.MONEY, ...M.EVERYDAY]) { const id = M.ofTopic[x.id]; if (!id) continue; const a = say(x.ask, sample); if (!a.about) continue;
    const last = M.remember(a, null), b = say(M.ANOTHER, sample, last), again = say(x.ask, sample, last);
    if (!a.chips.some((q) => q === M.ANOTHER || Object.values(M.KINDS).includes(q))) faults.push(`${x.id} offers no other way`);
    if (!a.chips.includes(M.ANOTHER)) continue; if (b.lost || shares(b.say, a.say) || b.say === a.say) faults.push(`${x.id}: "${shares(b.say, a.say)}"`); if (again.say === a.say) faults.push(`${x.id} said twice`); }
  check("every answer can be put another way", faults.slice(0, 12), []); }
{ const from = M.remember(say("Why is an emergency fund important?", sample), null), all = ["why?", "I don't get it", "explain it differently", "can you say that in plain English", "tell me more", "eli5", "I'm confused", "for example?", "give me an example", "simpler", "what do you mean?"];
  check("typed any way, it's put another way", all.filter((q) => { const r = say(q, sample, from); return r.lost || r.about !== from.about || r.say === from.say; }), []);
  check("with nothing said yet, it asks what about", say(M.ANOTHER, sample, null).lost, undefined);
  const step = M.checklist(sample).now[0], one = M.remember(say(M.whyAsk(step), sample, null), null); check("what if I don't", say("What if I don't?", sample, one).say, (t) => !BROKEN.test(t) && t !== one.say); }
/* Asking about something else starts afresh, and "say that again" says it again. */
{ const a = say("What are my odds?", sample), b = say("say that again", sample, M.remember(a, null)); check("asked to repeat, it repeats", b.say, a.say); }

/* A question with words like "another way" in it is a question of its own, whatever was said last. */
{ const from = M.remember(say("What are my odds?", sample), null), faults = [];
  for (const q of ["Is there another way to lower my taxes?", "Is there a different way to pay off my card?", "What is another way to save for college?", "Any other way to retire earlier?", "What is an HSA in plain English?", "Can you explain 401(k) limits in simple terms?", "Is there a better way to say no to my family?", ...[...M.TOPICS, ...M.YOURS, ...M.MONEY, ...M.EVERYDAY].map((x) => x.ask)]) {
    const a = say(q, sample), b = say(q, sample, from); if (b.about === "odds" && a.about !== "odds") faults.push(`${q}: ${b.say}`); }
  check("a new question isn't taken for the last one again", faults, []);
  check("and these are all about the last one", ["another way?", "Is there another way to look at it?", "can you put that another way", "explain that again", "say it in other words", "in plain English please", "Could you explain it differently?", "what does that mean in simple terms?"].filter((q) => say(q, sample, from).about !== "odds"), []); }

/* What's said as a fact has to be one. These households are where it wasn't: with nothing entered, behind each month, past work, or close to it. */
const base = { onboarded: true, isDemo: false, answered: null, holdings: [], debts: [], goals: [], extraAccounts: [] }, who = (profile, rest) => M.C.normalizeState({ ...base, ...rest, profile: { filingStatus: "single", stateCode: "TX", ...profile } });
const EMPTY = M.C.normalizeState({ ...base, answered: {}, profile: {} });
const OUT = who({ age: 72, retireAge: 65, income: 0, planType: "none", iraBalance: 380000, cash: 40000, essentialMonthly: 2600, totalMonthly: 3600, goalAnnualSpend: 43000, ssBenefitAt67: 2100, ssClaimAge: 67 });
const PAIR = who({ filingStatus: "mfj", age: 68, partnerAge: 66, retireAge: 65, income: 0, planType: "none", iraBalance: 500000, cash: 15000, essentialMonthly: 5000, totalMonthly: 7500, goalAnnualSpend: 90000, ssBenefitAt67: 2300, partnerSsAt67: 1200, ssClaimAge: 67, partnerSsClaimAge: 67 });
const SHORT = who({ age: 31, retireAge: 67, income: 48000, planType: "401k", k401Balance: 4000, k401DeferralPct: 2, k401MatchRatePct: 50, k401MatchCapPct: 6, cash: 300, essentialMonthly: 2600, totalMonthly: 3500, goalAnnualSpend: 40000, stateCode: "OH" }, { debts: [{ id: "a", name: "Credit card", balance: 14000, apr: 27.99, minPayment: 420 }, { id: "b", name: "Student loan", balance: 38000, apr: 5.5, minPayment: 400 }] });
const LATE = who({ age: 63, retireAge: 65, income: 90000, planType: "401k", k401Balance: 700000, k401DeferralPct: 2, k401MatchRatePct: 100, k401MatchCapPct: 6, cash: 30000, essentialMonthly: 3000, totalMonthly: 4500, goalAnnualSpend: 60000 });
const ways = (s, id) => { M.C.state = s; const c = { s, m: M.model(s), t: "", raw: "", a: [] }; return Object.fromEntries(Object.keys(M.KINDS).map((k) => [k, M.said(c, id, k)])); };
const next = (q, s, how = M.ANOTHER, more) => say(how, s, M.remember(say(q, s, null, more), null)).say;
{ const all = [sample, ...homes, EMPTY, OUT, PAIR, SHORT, LATE], wrong = (test) => all.flatMap((s, i) => { M.C.state = s; const m = M.model(s), x = test(s, m); return x ? [`${i}: ${x}`] : []; });
  check("goals only want too much when they do", wrong((s, m) => { const w = Object.values(ways(s, "goals")).join(" "); return m.goals.monthlyTotal <= Math.max(0, m.totals.monthlySurplus) && /more than there is|pizza|run a little late/.test(w) && w; }), []);
  check("below zero, net worth is what's still owed", wrong((s, m) => m.totals.netWorth < 0 && /you'd be holding/.test(ways(s, "networth").why) && "holding"), []);
  check("short each month, nothing is spare", wrong((s, m) => !M.missing(s, "cash").length && [["leftover", "left"], ["free", "free"]].map(([id, k]) => { const v = M.cashFlow(m)[k], w = ways(s, id), all = Object.values(w).join(" ") + (M.noPay(s) ? "" : "No."); return v < 0 === /move somewhere else tomorrow|still holding/.test(all) || (v >= 0 && w.good && !w.good.includes(`${Math.round((v / M.cashFlow(m).home) * 100)}%`)) ? `${id} ${v}: ${all}` : ""; }).find(Boolean)), []);
  check("$100 a month less, against the engine", wrong((s, m) => { const t = ways(s, "enough").moves; if (!t) return ""; const off = m.goal.targetNestEgg - M.model({ ...s, profile: { ...s.profile, goalAnnualSpend: s.profile.goalAnnualSpend - 1200 } }).goal.targetNestEgg, said = Number(t.match(/about \$([\d,]+)/)[1].replace(/,/g, "")); return Math.abs(said - off) > 500 && `${said} for ${off}`; }), []);
  check("pay ahead is only the most when it is", wrong((s, m) => { const p = m.p, pay = ((p.income || 0) + (p.seIncome || 0)) * Math.max(0, p.retireAge - p.age); return /more than everything you own/.test(ways(s, "disability").why) && pay <= m.totals.grossAssets && `${pay}`; }), []);
  check("very low odds aren't called a small fix", wrong((s, m) => m.mc.successRatePct < 30 && !/small change won't do it/.test(ways(s, "odds").good) && !!ways(s, "odds").good && ways(s, "odds").good), []);
  check("cash that lasts days is counted in days", ways(SHORT, "disability").skip, (t) => /about 4 days/.test(t));
  // Pay goes by who has it now, not by the date they plan to stop: stopped before that date, between jobs, at home while a partner earns, and still paid after claiming.
  const NOW = { "stopped at 62, plan says 65": who({ age: 62, retireAge: 65, income: 0, planType: "none", iraBalance: 600000, cash: 60000, essentialMonthly: 3000, totalMonthly: 4300, goalAnnualSpend: 50000, ssBenefitAt67: 2300, ssClaimAge: 67 }), "between jobs": who({ age: 40, retireAge: 65, income: 0, planType: "none", iraBalance: 40000, cash: 12000, essentialMonthly: 2500, totalMonthly: 3300, goalAnnualSpend: 50000 }), "at home, partner earns": who({ filingStatus: "mfj", age: 40, partnerAge: 41, retireAge: 65, income: 0, partnerIncome: 90000, planType: "none", cash: 12000, essentialMonthly: 3500, totalMonthly: 5000, goalAnnualSpend: 60000 }) };
  const CLAIMED = { "69, part-time": who({ age: 69, retireAge: 71, income: 18000, planType: "none", iraBalance: 500000, cash: 30000, essentialMonthly: 2500, totalMonthly: 3600, goalAnnualSpend: 48000, ssBenefitAt67: 2300, ssClaimAge: 67 }), "74 and working": who({ age: 74, retireAge: 76, income: 60000, planType: "401k", k401Balance: 500000, k401DeferralPct: 5, cash: 30000, essentialMonthly: 2500, totalMonthly: 3600, goalAnnualSpend: 48000, ssBenefitAt67: 2300, ssClaimAge: 70 }) };
  const every = (of, bad) => Object.entries(of).flatMap(([name, s]) => Object.keys(M.SUBJECTS).flatMap((id) => Object.entries(ways(s, id)).filter(([, t]) => bad.test(t)).map(([k, t]) => `${name}, ${id} ${k}: ${t}`)));
  check("nobody without pay is told what happens if it stops", every(NOW, /\b(if|when) your (own )?(pay|paycheck|job)\b (stop|jump|is |end)|years? of pay ahead of you|part of your pay\b|your paychecks\b/i), []);
  check("their cash is about the pay there is", Object.values(NOW).map((s) => Object.values(ways(s, "cushion")).join(" ")), ([a, b, c]) => ![a, b].some((t) => /stopped tomorrow|layoff|\bjob\b|search for work|second paycheck/.test(t)) && [a, b].every((t) => /There's no paycheck to fill it back up/.test(t)) && /If your partner's pay stopped tomorrow/.test(c) && !/your job/.test(c));
  check("nobody who has claimed is told to claim later", every(CLAIMED, /claim\w* Social Security later|later start for Social Security|when Social Security starts|the longer you leave it alone/), []);
  check("nor that disability checks would come instead", Object.values(CLAIMED).map((s) => ways(s, "disability").skip).filter((t) => /if you qualified/.test(t)), []);
  check("asked the way it came up", next("How much can I spend in retirement?", CLAIMED["69, part-time"], M.KINDS.moves), (t) => /Stopping later raises it/.test(t) && !/Social Security/.test(t));
  check("someone with their own business isn't told to find a job", ways(who({ age: 45, retireAge: 65, income: 0, seIncome: 85000, planType: "none", cash: 12000, essentialMonthly: 3000, totalMonthly: 4300, goalAnnualSpend: 50000 }), "cushion").why, (t) => /slow stretch/.test(t) && !/right job/.test(t));
  check("a match passed up is counted to the day they stop", ways(LATE, "match").skip, (t) => /Over the 2 years until you stop, that's \$7,200/.test(t) && !/Ten years/.test(t)); }
{ const empty = Object.keys(M.SUBJECTS).flatMap((id) => Object.entries(ways(EMPTY, id)).filter(([k, t]) => ["why", "skip", "good", "moves"].includes(k) && /\byou(r|'re|'d|'ve)?\b/i.test(t) && /\$\d|\d%/.test(t)).map(([k, t]) => `${id} ${k}: ${t}`));
  check("with nothing entered, no figure is called theirs", empty, []); }
/* Someone who has stopped has no job to lose, no boss, and no more years to work. */
{ const faults = [], WORK = /\byour (pay|paycheck|job|boss|employer|salary|company)\b|\blayoff|\bright job\b|\bjob offer|year of work|years of work|\bwork one more|stopping later|before you stop|part-time job|\bat work\b|going in/i, LATER = /claim\w* Social Security later|later start for Social Security|when Social Security starts|the longer you leave it alone/;
  for (const [s, name, waiting] of [[OUT, "72", false], [PAIR, "68 and 66", true]]) { M.C.state = s;
    for (const x of [...M.TOPICS, ...M.YOURS, ...M.MONEY, ...M.EVERYDAY]) { let r = say(x.ask, s), last = null; for (let i = 0; i < 5 && r.about; i++) { last = M.remember(r, last); const chip = r.chips.find((q) => q === M.ANOTHER || Object.values(M.KINDS).includes(q)); if (!chip) break; r = say(chip, s, last); if (WORK.test(r.say) || (!waiting && LATER.test(r.say))) faults.push(`${name}, ${x.ask}: ${r.say}`); } }
    for (const name of Object.keys(M.ofFigure)) for (const k of ["why", "plain", "example", "good", "moves"]) { const t = ways(s, M.ofFigure[name])[k]; if (WORK.test(t) || (!waiting && LATER.test(t))) faults.push(`${name}: ${t}`); } }
  check("past work, nobody is told about a job", [...new Set(faults)].slice(0, 12), []); }

/* Another way to put it is another way to put that, and not something nearby. */
const TO = { "What is an emergency fund?": "cushion", "What is a sinking fund?": "goals", "What is a hedge fund?": "", "What is net investment income tax?": "", "Can I trust you?": "", "Do I need a trust?": "livingtrust", "What is a pension?": "", "What is a deductible?": "", "When will my car be paid off?": "", "Do I need disability insurance?": "disability", "Do I need life insurance?": "life", "Is my money safe?": "", "How much should I spend on rent?": "", "Should I rent or buy?": "house", "What is a payday loan?": "", "What is vesting?": "", "Can I stop saving now?": "", "Avalanche or snowball?": "payoff", "What should I do with my old 401(k)?": "rollover" };
check("each question goes with its own subject", Object.entries(TO).map(([q, to]) => [q, say(q, sample).about || "", to]).filter(([, a, b]) => a !== b), []);
check("and with none, there's no button for it", Object.entries(TO).filter(([q, to]) => !to && say(q, sample).chips.some((x) => x === M.ANOTHER || Object.values(M.KINDS).includes(x))).map(([q]) => q), []);
check("every glossary word it knows is in the glossary", M.wordsHeld.filter((w) => !M.TERMS.some(([list]) => list.split("|")[0] === w)), []);
/* And it isn't the first answer in other words. */
{ const faults = [];
  for (const s of [sample, EMPTY, OUT, PAIR, SHORT, LATE]) { M.C.state = s; for (const q of [...[...M.TOPICS, ...M.YOURS, ...M.MONEY, ...M.EVERYDAY].map((x) => x.ask), ...M.TERMS.map(([w]) => `What is ${w.split("|")[0]}?`)]) { const a = say(q, s); if (!a.chips.includes(M.ANOTHER)) continue; const b = say(M.ANOTHER, s, M.remember(a, null)); if (b.face !== "numbers" && echoes(a.say, b.say)) faults.push(`${q} (${echoes(a.say, b.say)}): ${b.say}`); } }
  check("the second explanation isn't the first one over", [...new Set(faults)].slice(0, 10), []);
  check("which would have caught this one", !!echoes("It's part of your pay, and you only get it by putting money in. It helps them keep people.", "It's part of your pay that only turns up when you put money in first. About $107 a month of it isn't reaching you."), true);
  check("college isn't about borrowing twice, or the date about another year", [next("How do I save for college?", sample), next("Does it matter when I retire?", sample)], ([a, b]) => !/borrow/.test(a) && !/year of growth/.test(b)); }

/* The round-number examples, worked out here month by month. */
{ const grow = (each, years, rate = 5) => { let v = 0; for (let i = 0; i < years * 12; i++) v = v * (1 + rate / 1200) + each; return v; }, owe = (v, apr, pay) => { let n = 0, paid = 0; while (v > 0.005) { const i = v * apr / 1200, p = Math.min(pay, v + i); v += i - p; paid += p; n++; } return [n, paid]; };
  const near = (a, b, by) => Math.abs(a - b) <= by, level = (v, apr, n) => { let lo = 0, hi = v; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; let left = v; for (let k = 0; k < n; k++) left = left * (1 + apr / 1200) - mid; if (left > 0) lo = mid; else hi = mid; } return hi; };
  check("money put away", [[200, 30], [300, 20], [500, 25], [200, 18]].map(([e, y]) => near(M.SUMS.saved(e, y), grow(e, y), 1)), [true, true, true, true]);
  check("a loan paid down", [[5000, 22, 150], [5000, 22, 250]].map(([v, r, p]) => near(M.SUMS.payoff(v, r, p), owe(v, r, p)[0], 1)), [true, true]);
  check("a loan's payment", [[900, 24, 12], [315000, 6.5, 360], [30000, 7, 72], [30000, 7, 48]].map(([v, r, n]) => near(M.SUMS.payment(v, r, n), level(v, r, n), 0.01)), [true, true, true, true]);
  M.C.state = sample; const c = { s: sample, m: M.model(sample) }, home = { ...c, m: { totals: { mortgageBalance: 1 } } }, t = (id, k) => M.SUBJECTS[id].ways[k](id === "mortgage" ? home : c), dollars = (x) => [...x.matchAll(/\$([\d,]+)/g)].map((y) => Number(y[1].replace(/,/g, "")));
  check("an extra $200 on a mortgage", (() => { const pay = level(250000, 6, 360), a = owe(250000, 6, pay), b = owe(250000, 6, pay + 200), x = t("mortgage", "example"), d = dollars(x); return [near((a[0] - b[0]) / 12, Number(x.match(/about (\d+) years early/)[1]), 0.5), near(a[1] - b[1], d[2], 600)]; })(), [true, true]);
  check("two car loans", (() => { const d = dollars(t("car", "example")), a = level(30000, 7, 72), b = level(30000, 7, 48); return [near(d[1], a, 1), near(d[2], a * 72 - 30000, 60), near(d[3], b, 1), near(d[4], b * 48 - 30000, 60)]; })(), [true, true, true, true]);
  check("starting ten years later", near(dollars(t("gap", "example"))[2], (() => { const goal = grow(200, 30); return 200 * goal / grow(200, 20); })(), 3), true);
  check("two fees", dollars(t("fees", "example")).slice(1), (d) => near(d[0], 1e5 * 1.0495 ** 25, 1000) && near(d[1], 1e5 * 1.0425 ** 25, 1000));
  check("a smaller budget lasts longer", [30000, 25000].map((out) => { let v = 5e5, n = 0; while (v >= out) { v = (v - out) * 1.03; n++; } return n; }), (n) => near(n[0], 23, 1) && near(n[1], 30, 1)); }
done("Ways");
