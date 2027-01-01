/* Pebble: reads a message, works out what it's after, and returns what to say and do. No network and no language
   model, so numbers never leave the page. The steps, in order: commands, small talk (talk.js), news and sums (life.js, sums.js),
   everyday questions (everyday.js, money.js, yours.js), things to change (language.js), then the topics tied to a page (answers.js).
   A question only ever tries a change. Only a plain statement saves one.
   ask(text, { state, staged, last, tab, at, figure }) gives a list of replies; see answers.js for their shape.
   Two extra keys: run (actions to carry out now) and patch (changes to try, not saved until applied). */
import { model, patched, num, money, pct, oddsPct, months } from "../core/engine.js";
import { FIELDS, fullLabel, missing, optionLabel } from "../core/fields.js";
import { begun } from "../core/extras.js";
import { nextMove } from "../core/plan.js";
import { riskName } from "../core/fit.js";
import { tidy, amounts, statesIn, stateName, fieldIn, readChanges, explain, asking, OTHERS, HERS, whoseIs } from "./language.js";
import { findTerm, TERMS } from "./glossary.js";
import { talk, plain } from "./talk.js";
import { life, react } from "./life.js";
import { sums } from "./sums.js";
import { MONEY, moneyTopic } from "./money.js";
import { EVERYDAY, everydayTopic } from "./everyday.js";
import { matchTalk } from "./match.js";
import { YOURS, yourTopic, followUp, isWorthFollow } from "./yours.js";
import { rephrase, aboutFigure, alsoAnother, ofWord } from "./ways.js";
import { TOPIC, TOPICS, whatIf, sideBySide, findStep, aboutStep, employerIn, aboutEmployer, compareEmployers, suggest, fitting, already, lower, LEVER } from "./answers.js";

export { suggest, LEVER };
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const say = (text, more) => Object.assign({ say: text }, more);
const run = (...actions) => ({ run: actions });

/* ---------- Commands ---------- */
const PAGES = [["overview", /overview|home( page)?|dashboard/, "your main numbers and next steps"], ["plan", /plan|checklist|to-?dos?|next steps/, "your steps, in order, with how to do each one"], ["accounts", /accounts?|balances/, "what you own and what goes in"], ["finder", /(401k )?finder|employers?|plan (search|lookup)/, "employer plans to search, compare and add"], ["taxes", /taxes|tax/, "this year's taxes and what's left to use"], ["investing", /invest(ing|ments?)|portfolio|holdings/, "your mix, fees and the brokerage window"], ["retirement", /retirement|odds|forecast/, "how long your money lasts, and what helps"], ["goals", /goals?( and debts?)?|debts?|cash/, "cash, debts, goals and protection"]];
const YES = /^(apply|save|keep|use|yes|yep|yeah|sure|ok(ay)?|do it|go ahead|sounds good|please do|make (it|the change|those changes))\b[ ,.!]*((apply|save|keep|use|do|please|it|that|this|them|those|these|changes?|to|my|plan|the|go|ahead)[ ,.!]*)*$/;

function command(c) {
  const { t, staged, last } = c, has = !!staged && Object.keys(staged).length > 0;
  let m;
  if (/\b(suicid|kill myself|killing myself|end my life|end it all|want to die|don'?t want to (live|be here)|self.?harm|hurt(ing)? myself|better off (dead|without me)|no (reason|point) (to|in) (live|living|going on)|can'?t go on( like this| any ?more|[ .!]*$))/.test(t)) return say("I'm really glad you said that. Please talk to someone now: in the US you can call or text 988 at any hour, and it's free. If you're in danger right now, call 911. Money problems can be worked through, and none of this has to be sorted out today.", { face: "kind", serious: true });
  if (/^(undo|undo (that|it|this)|take (that|it) back|revert|go back|put it back)\b|^(delete|remove|erase) (that|it|this)( one| change)?[ .!]*$/.test(t)) return has ? say("Cleared what you were trying. Your saved numbers didn't change.", run({ clear: true })) : say("Undone.", run({ undo: true }));
  if (YES.test(t)) {
    if (has) return say("Saved to your numbers.", { rows: explain(staged, c.live), run: [{ applyStaged: true }], chips: ["Undo", "How am I doing?"], face: "happy" });
    const offer = last && last.offer;
    if (offer) return offer.ask ? { again: offer.ask } : say("Done.", run(offer));
    if (/^(ok|okay|sure|sounds good)[ .!,]*$/.test(t)) return null;
    return say("There's nothing waiting to be saved. Try a change first, like \"what if I retire at 60?\"", { chips: suggest(c.s, c.tab) });
  }
  if (/^(no|nope|nah|not now|cancel|discard|never ?mind|nvm|(let'?s )?start over|clear|clear (it|that|them|changes)|reset|start over|forget (it|that))[ .!]*$/.test(t)) return say(has ? "Cleared. Your saved numbers didn't change." : "No problem.", { ...run({ clear: true }), chips: suggest(c.s, c.tab) });
  if (!(last && last.topic === "match" && /^(why|how come|how so)/.test(t)) && (m = rephrase(c))) return m;
  if (/^(why|how come|how so|explain|explain (that|it|more)|show (me )?the math|how did you get that|more|tell me more|more detail|details?|go on|like what|what do you mean|what does (that|this|it) mean|explain (it|that) like i'?m (5|five)|eli5)[ ?.!]*$/.test(t)) {
    if (last && last.topic === "match" && /^(why|how come|how so)/.test(t) && !missing(c.s, "taxes").length) return null;   // match.js says why
    if (last && last.more && last.more.length) return say(last.more.join(" "), { chips: last.chips });
    return last && last.topic ? say(`It comes from your numbers and the ${c.m.tax.year} tax rules. Which part would you like to dig into?`, { chips: ["How is this worked out?", ...suggest(c.s, c.tab).slice(0, 2)] }) : say("Ask me about something first and I'll explain it.", { chips: suggest(c.s, c.tab) });
  }
  if ((m = t.match(/\b(dark|light) (mode|theme|colou?rs?)\b/))) return say(cap(m[1]) + " colors on.", run({ theme: m[1] }));
  if (/^(please )?(print|export|save) (me )?(my |the |a )?(plan|report|checklist|summary)( as (a )?pdf)?\b/.test(t)) return say("Opening the print window. Choose Save as PDF there if you'd like a file.", run({ print: true }));
  if (/\bback ?up\b|\bsave a copy\b|export my (data|numbers)|\brestore\b/.test(t)) return say("Here's Backup and restore.", run({ modal: "backup" }));
  if (/^(erase|delete|wipe|clear|reset) (all|everything|my (data|numbers|info)|all my)/.test(t)) return say("I won't erase things from chat. It's under Settings, and it's worth saving a backup first.", { acts: [["Open Settings", { modal: "settings" }], ["Save a backup", { modal: "backup" }]] });
  if (/\bpass ?(word|code)\b|\b(lock|encrypt)\b/.test(t)) return say("You can lock Cairn with a password. Your numbers are then encrypted here, and nobody can recover a lost password, me included.", run({ modal: "lock" }));
  if (/^(open |show (me )?)?(the )?settings\b/.test(t)) return say("Here are your settings.", run({ modal: "settings" }));
  if (/\b(watch|play|show me|start|run)\b.{0,10}\b(demo|tour)\b|^demo$/.test(t)) return say("The demo uses a made-up household and puts your numbers back after.", run({ modal: "demo" }));
  if (/\b(redo|edit|open|start|run) (the |my )?(setup|set up|onboarding)/.test(t)) return say("Opening setup.", run({ modal: "setup" }));
  if ((m = t.match(/^(?:please )?(?:go to|open|take me to|switch to|bring up|show(?: me)?|jump to)(?: up)? (?:the |my )?(.+?)(?: page| tab| screen| section)?[ .!]*$/)) || (m = t.match(/^where (?:(?:can|do) i (?:see|find|look at|check|view)|is|are) (?:the |my )?(.+?)(?: page| tab| screen| section)?[ ?.!]*$/))) {
    const hit = PAGES.find(([, re]) => new RegExp("^(" + re.source + ")$").test(m[1]));
    if (hit) return say(`Here's ${hit[0] === "finder" ? "the 401(k) finder" : hit[0] === "goals" ? "Goals and debts" : cap(hit[0])}: ${hit[2]}.`, { ...run({ go: [hit[0]] }), chips: suggest(c.s, hit[0]) });
  }
  if (/(what('?s| is)( on| in)?|explain|tell me about) (this|the) (page|tab|screen)|what am i looking at|where am i/.test(t)) return say(`This page has ${(PAGES.find(([id]) => id === c.tab) || PAGES[0])[2]}.`, { chips: suggest(c.s, c.tab) });
  if (/what (have i|did i|did you|has|am i) (staged?|tried|trying)|pending changes/.test(t) || (has && /what (have i|did i|did you|has) changed?|^what changed/.test(t))) return has ? say("You're trying these. Nothing is saved yet.", { rows: explain(staged, c.live), acts: [["Keep this", { applyStaged: true }], ["Clear", { clear: true }]] }) : say("Nothing is being tried right now.");
  return null;
}

/* ---------- Things to add ---------- */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function dueDate(t, now = new Date()) {
  const key = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`, plus = (n) => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1); return key(d.getFullYear(), d.getMonth()); };
  let m = t.match(/\bin (\d+(?:\.\d+)?|a|an) (month|year)/);
  if (m) return plus(Math.round((num(m[1]) || 1) * (m[2] === "year" ? 12 : 1)));
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? ?(20\d\d)?/);
  if (m && (m[2] || /\b(by|in|before)\b/.test(t))) { const i = MONTHS.indexOf(m[1]); return key(num(m[2]) || now.getFullYear() + (i <= now.getMonth() ? 1 : 0), i); }
  m = t.match(/\b(?:by|in|before)(?: the end of)? (20\d\d)\b/);
  if (m) return key(num(m[1]), /end of/.test(t) ? 11 : 0);
  return /next year/.test(t) ? plus(12) : /next summer/.test(t) ? key(now.getFullYear() + (now.getMonth() >= 5 ? 1 : 0), 5) : "";
}
const UNTIL = "(?= by\\b| in \\d| in a\\b| of\\b| before\\b| next\\b| for\\b| \\$?\\d|[,.?!]|$)", NAME = "([a-z][a-z' -]{1,40}?)";
const GOAL = [new RegExp("\\b(?:sav(?:e|ing)(?: up)?|goal|need|want|set aside|put away)\\b.*?\\bfor (?:a |an |the |my |our )?(?:new )?" + NAME + UNTIL), new RegExp("\\badd (?:a )?goal:? (?:of |for )?(?:a |an |my )?" + NAME + UNTIL)];
function addGoal(c) {
  const m = c.t.match(GOAL[0]) || c.t.match(GOAL[1]), n = c.a.find((x) => !x.pct && x.v >= 100 && !(x.v >= 2020 && x.v <= 2099 && !x.money));
  if (!m || !n || /^(retirement|emergenc|tax|debt)/.test(m[1])) return null;
  const label = cap(m[1].trim()), due = dueDate(c.t), goal = { id: "g_" + Math.random().toString(36).slice(2, 8), label, amount: Math.round(n.v), saved: 0, due }, patch = { goals: c.s.goals.concat(goal) };
  const next = model(patched(c.s, patch)), g = next.goals.list.find((x) => x.id === goal.id), left = next.totals.monthlySurplus, total = next.goals.goalsMonthly;
  const fits = missing(c.s, "cash").length ? "" : total > left ? ` All your goals together need ${money(total)} a month, and you have ${money(left)} left over, so something has to give.` : ` That fits in the ${money(left)} you have left over.`;
  const text = due && g ? `${label}: ${money(goal.amount)} takes ${money(g.monthly)} a month for ${months(g.months)}.${fits}` : `${label}: ${money(goal.amount)}. Give me a date, like "by June ${new Date().getFullYear() + 2}", and I'll work out the monthly amount.`;
  return /\?|^(can|could|should|what if)/.test(c.t) ? say(text, { patch, key: "goals", face: "numbers" }) : say("Added. " + text, { ...run({ apply: patch, label: "Add a goal" }), acts: [["Open Goals", { go: ["goals"] }]], chips: ["Undo", "How are my goals going?"], face: "happy" });
}
function addTodo({ raw }) {
  const m = raw.match(/^\s*(?:please )?(?:remind me to|add (?:a |another )?(?:to-?do|task|reminder|note)(?: to| for me to)?:?|put (?=.* on my (?:list|plan))|add (?=.* to my (?:list|plan|to-?dos?|checklist)))\s*(.+?)(?: (?:on|to) my (?:list|plan|to-?dos?|checklist))?[.!]?\s*$/i);
  return m ? say(`Added "${cap(m[1].trim())}" to your own to-dos on Plan.`, { ...run({ todo: cap(m[1].trim()) }), acts: [["Open Plan", { go: ["plan"] }]] }) : null;
}
function markStep(c) {
  const { t } = c, skip = /^(skip|hide|ignore|dismiss|remove|not interested in|i don'?t (want|need)( to)?)\b/.test(t);
  const did = /\bmark\b.*\b(done|complete|finished)|\bcheck off\b|^(i('ve| have)? )?(already |just |finally )*(did|done|finished|completed|opened|set up|raised|signed|wrote|named|switched|maxed|filled|funded)\b|\bis done$/.test(t);
  if ((!skip && !did) || c.a.length || /\?/.test(c.raw)) return null;
  const i = findStep(c.s, t);
  if (!i || i.kind === "info") return null;
  if (i.done && did) return say(`"${i.title}" is already done.`);
  return say(skip ? `Moved "${i.title}" to Not for me. You can bring it back on Plan.` : `Nice. "${i.title}" is done.`, { ...run({ step: [i.id, skip ? "skip" : "done"] }), acts: !skip && i.patch ? [["Update my numbers to match", { apply: i.patch, label: i.title }]] : [], chips: ["What should I do next?"], face: skip ? "calm" : "stack" });
}

/* ---------- Questions that need care ---------- */
function picks({ t, raw, m }) {
  const named = /\b(bitcoin|crypto|ethereum|dogecoin|tesla|nvidia|apple|amazon|google|microsoft|gold|gamestop|meme)\b/.test(t) || /\b(?!HSA|IRA|TSP|RMD|APR|ETF|SSA|USA|PCRA)[A-Z]{3,5}\b/.test(raw);
  const asks = /\b(which|what|best|recommend|good|top|hot|pick)\b.{0,24}\b(stocks?|etfs?|funds?|crypto|coins?|tickers?|shares)\b.{0,24}\b(buy|pick|invest|get|now|own|today)\b|\b(best|top|hot) (stocks?|funds?|etfs?|crypto|investments?)\b|stock (tips?|picks?)|what (should i|to) (invest in|buy)\b/.test(t);
  if (!asks && !(named && /\b(buy|sell|invest|own|worth it|good (idea|time)|thoughts|put .* in(to)?)\b/.test(t) && !/match|401k|plan|work|afford/.test(t))) return null;
  const x = m.port;
  return say(`I don't pick investments, and nobody can reliably call the next winner. What I can help with is the mix, which matters more: your risk level calls for about ${x.target.stocks}% stocks and ${x.target.bonds}% bonds${x.investedTotal > 0 ? `, and you hold ${pct(x.riskPct)} ${riskName(x)}` : ""}.`, { more: ["Broad, low-cost index funds are how most people fill each part. Under 0.10% a year is a fair fee.", "If you want a single stock or a sector, keep it to money you could watch fall by half."], chips: ["Is my mix right?", "Should I open a brokerage window?", "What is an index fund?"] });
}
function purchase(c) {
  const n = c.a.find((x) => !x.pct && x.v >= 200);
  if (!n || !/\bafford\b(?! to retire)|\b(buy|buying|splurge)\b|\bspend\b.* on (a|an|my|the)\b/.test(c.t) || /retire|a (month|year)|house|home/.test(c.t)) return null;
  if (missing(c.s, "cash").length) return say("Add your cash and spending and I'll check.", { fields: missing(c.s, "cash"), again: c.raw });
  const { liq, totals: t } = c.m, spare = Math.max(0, liq.cash - liq.targetCash), short = Math.max(0, n.v - spare), wait = t.monthlySurplus > 0 ? short / t.monthlySurplus : Infinity;
  return say(short <= 0 ? `Yes. You have ${money(spare)} beyond your emergency goal, so ${money(n.v)} fits without touching it.` : t.monthlySurplus <= 0 ? `Not without dipping into your emergency money. You have ${money(spare)} to spare and nothing left over each month.` : `Not from spare cash today: you have ${money(spare)} beyond your emergency goal. Saving the rest from what's left over takes about ${months(Math.ceil(wait))}.`,
    { more: [`Paying for it today would leave cash for ${months(Math.max(0, liq.cash - n.v) / liq.essUsed)} of essentials.`], key: "cash", face: "numbers" });
}
function compare(c) {
  const { t, raw, s, last } = c;
  if (!/\bcompare\b|\bvs\.?\b|\bversus\b|\bor\b|\bbetter\b|difference between/.test(t)) return null;
  if (/claim|social security/.test(t)) return TOPIC.ss.run(c);
  const states = statesIn(raw), ages = c.a.filter((x) => !x.pct && !x.money && x.v >= 40 && x.v <= 80).map((x) => x.v), here = s.profile.stateCode;
  if (states.length === 1 && here && states[0] !== here && /compare|vs|versus|better/.test(t)) states.unshift(here);
  if (states.length > 1) {
    const key = /retir/.test(t) ? "retireStateCode" : "stateCode";
    return sideBySide(c, states.slice(0, 3).map((code) => [stateName(code), { ["profile." + key]: code, ...(key === "stateCode" ? { "profile.localTaxPct": code === here ? s.profile.localTaxPct : 0 } : {}) }]), (r) => {
      if (key !== "stateCode") return "Here's how retiring in each one looks, on income tax alone.";
      const o = r.slice().sort((a, b) => b[1].tax.estTakeHomeMonthly - a[1].tax.estTakeHomeMonthly);
      return `${o[0][0]} leaves you ${money(o[0][1].tax.estTakeHomeMonthly - o[o.length - 1][1].tax.estTakeHomeMonthly)} more a month than ${o[o.length - 1][0]} after income tax. Housing and other taxes can easily change that.`;
    });
  }
  if (ages.length > 1 && (/retir|work/.test(t) || (last && last.key === "retireAge"))) return begun(c.m) ? already(c, "You've already stopped, going by your numbers.") : sideBySide(c, ages.slice(0, 3).map((a) => ["Retire at " + a, { "profile.retireAge": a }]), (r) => { const x = r[0][1].mc.successRatePct, y = r[r.length - 1][1].mc.successRatePct; return Math.abs(y - x) < 1 ? `Your odds are about the same, ${oddsPct(x)} either way.` : `Your odds go from ${oddsPct(x)} to ${oddsPct(y)}.`; });
  const risks = [["conservative", /conservative|safer/], ["moderate", /balanced|moderate/], ["growth", /\bgrowth|aggressive/]].filter(([, re]) => re.test(t));
  if (risks.length > 1) return sideBySide(c, risks.map(([k]) => [optionLabel("risk", k), { "profile.risk": k }]), (r) => `More stocks means more growth on average and deeper drops. ${r.map(([n, m]) => `${n} holds ${m.port.target.stocks}%`).join(", ")}.`);
  const sums = c.a.filter((x) => !x.pct && x.v >= 1000);
  if (sums.length > 1 && /spend|live on/.test(t)) return sideBySide(c, sums.slice(0, 3).map((x) => [money(x.v), { "profile.goalAnnualSpend": x.v }]), () => "Here's what each budget does.");
  const names = t.replace(/^.*?\b(compare|between|better,?|is|does|do)\b/, "").split(/\s+(?:and|vs\.?|versus|or|against|with|to)\s+|,\s*/).map((x) => employerIn(x, s)).filter(Boolean);
  return names.length > 1 && names[0].id !== names[1].id ? compareEmployers(c, names.slice(0, 2)) : null;
}
const shown = (f, p) => (f.kind === "money" ? money(p[f.key]) : f.kind === "pct" ? pct(p[f.key], 2) : f.kind === "choice" ? optionLabel(f.key, p[f.key]) || "not set" : String(p[f.key] || "not set"));
/* "What's my salary?" exact: only when the whole question is one input's name. */
function lookUp(c, exact) {
  const m = c.t.match(/^(?:what'?s|what is|what are|how much is|show(?: me)?|tell me|what do i have in|how much do i have in) (?:my|our) (.+?)[ ?.!]*$/);
  let f = fieldIn(exact ? (m ? m[1] : "") : c.t);
  if (!f && !exact && !c.a.length && whoseIs(c.t) === "partner" && asking(c.t)) f = FIELDS[/\b(makes?|earns?|paid|pay|salary)\b/.test(c.t) ? "partnerIncome" : /\bretir/.test(c.t) ? "partnerRetireAge" : /\b(old|age)\b/.test(c.t) ? "partnerAge" : ""];
  if (!f || (exact && !(m && (f.words || "").split("|").includes(m[1])))) return null;
  if (f.key === "k401Balance" && /put in|contribut|percent/.test(c.t)) f = FIELDS.k401DeferralPct;
  if (whoseIs(c.t) === "partner" && HERS[f.key]) f = FIELDS[HERS[f.key]];
  const blank = c.s.answered && !c.s.answered["profile." + f.key];
  return say(blank || (f.kind === "money" && !num(c.m.p[f.key]) && !f.zeroed) ? "You haven't entered that yet." : `${fullLabel(f.key, c.m.p)}: ${shown(f, c.m.p)}.`, { fields: [f.key], key: f.key });
}

/* ---------- Putting it together ---------- */
/* Said about the past, about people in general, or with a "not" in it: ask before it goes in. */
const LOOSE = /\b(used to|last (year|month|week|summer|winter|fall|spring|time)|(years?|months?|weeks?) ago|back (then|when)|when (i|we) (was|were|bought|started|got)|(old|previous|former|last) (salary|job|pay|rent|employer)|(i|we) (almost |nearly )?had|almost|nearly|should have|average|typical(ly)?|(most )?people|everyone|says?|said|told|thinks?|not|never|no longer|any ?more|(do|does|did|is|are|was|were|have|has|had|ca|wo|could|would|should)n'?t|maybe|probably|was|were)\b/;
const TRYING = /\bwhat (if|happens|would)\b|\bif (i|we)\b|\bsuppose\b|\b(can|could|should|would|may) (i|we)\b|\btry\b|\bhow (would|much|does|do|about)\b|\bwhat about\b|\b(want|like|hope|plan|thinking|considering|might|going|need|trying) (to|of|about|my)\b|\b(i|we) (need|wish|hope|might)\b|\b(i|we)'?ll (make|earn|be making|be earning)\b|\bnext year\b|\b(i|we) want \$?\d|\b(i'?m|we'?re|i am|we are) (moving|getting|retiring|having|expecting|about)\b|\?/;
/* "My brother makes 90k" is somebody else's number. */
const FOLLOW = /^(what about|how about|and|or|try|instead|make it|\$?[\d.]+)/;
const BEFORE = ["windowCons", "coast", "future", "spare", "invest", "rent", "reach", "debtinvest", "strategy", "windfall", "offer", "house", "rothpre", "panic"];                // read before looking for changes
const WITH = ["paycheck", "spend", "enough", "tax", "limits", "match", "ss", "mix", "saving", "when", "rmd", "convert", "window"];    // can be answered on top of a change
const topicFor = (t, ids) => TOPICS.find((x) => (!ids || ids.includes(x.id)) && x.re.test(t));
export { MONEY, YOURS, EVERYDAY };
const about = (topic, c) => { const r = topic.run(c); return Object.assign(r, { topic: r.topic || topic.id }); };
const changing = (c) => { const x = readChanges(c.raw, c.s, c.last); return !!(x && Object.keys(x.patch).length) && /\d|\bwork|\bjob|\bif\b/.test(c.t); };

function answer(c) {
  const { t, raw, last } = c;
  let r, m;
  const told = /^Tell me about: /.test(raw);
  if (c.figure && (r = aboutFigure(c, c.figure, nextMove(c.s).item))) return r;
  if (!told && (r = addTodo(c) || markStep(c) || addGoal(c) || (!isWorthFollow(t, last) && followUp(c)) || matchTalk(c) || life(c) || sums(c, dueDate) || yourTopic(isWorthFollow(t, last) ? { ...c, t: "how do i compare to other people" } : c) || everydayTopic(c) || moneyTopic(c))) return r;
  if ((m = raw.match(/^Tell me about: (.+)$/)) || (m = raw.match(/^(?:why should i|how do i|how can i|help me|walk me through|show me how to|how to) (.+?)\??$/i))) {
    const i = findStep(c.s, /^open it$/i.test(m[1]) && last && last.topic === "window" ? "brokerage window" : told ? m[1].toLowerCase() : tidy(m[1]));
    if (i && (/^Tell/.test(raw) || !topicFor(t, ["reach", "tax", "saving", "strategy", "house", "college"]))) return aboutStep(c, i);
  }
  if (TOPIC.worry.re.test(t) && !/\d/.test(t)) return about(TOPIC.worry, c);
  if ((r = picks(c) || compare(c) || lookUp(c, true))) return r;
  if ((r = difference(c))) return r;
  const early = topicFor(t, BEFORE);
  if (early) return about(early, c);
  // "What is vesting?", but not "what is my match?"
  if (/^(what('?s| is| are| does)|define|explain|meaning of|how (does|do)|tell me about|why (is|are|do|does))\b/.test(t) && !/\b(my|our|i|we|you|this)\b/.test(t) && !/\blimits?\b/.test(t)) { const e = findTerm(t); if (e && (/^tsp/.test(e.word) || !employerIn(t, c.s))) return define(c, e); }
  if (/match|401k|\bplan\b|pcra|vest|brokerage/.test(t) && !changing(c)) { const h = employerIn(t, c.s); if (h && (!/\b(my|our|i|am|should)\b/.test(t) || t.includes(h.name.toLowerCase()))) return aboutEmployer(c, h); }
  if (/\bdebt.?free\b|(pay|paid|clear).{0,20}\b(debts?|loans?|cards?)\b.{0,12}\b(in|by) /.test(t)) return about(TOPIC.debt, c);
  if ((r = purchase(c))) return r;

  const ch = readChanges(raw, c.s, last);
  if (ch && Object.keys(ch.patch).length) {
    const asked = /\b(can|could) (i|we)\b/.test(t) ? "can" : /\bshould (i|we)\b/.test(t) ? "should" : "", topic = topicFor(t, WITH), hope = TRYING.test(t) || asking(t) || !!(last && last.trying && FOLLOW.test(t));
    if (hope && topic && /\b(if|with|when|at)\b/.test(t) && /^(how much|what (are|is|'?s|would)|when|do i|would)/.test(t) && !(topic.id === "ss" && ch.key === "ssClaimAge")) {
      const s = patched(c.s, ch.patch);
      return Object.assign(about(topic, { ...c, s, m: model(s) }), { key: ch.key, patch: ch.patch, trying: true });
    }
    const res = whatIf({ ...c, notes: ch.notes, trying: hope && !ch.patch.planName, planName: ch.patch.planName || c.s.planName }, ch.patch, ch.key, asked);
    if (hope) { Object.assign(res, { trying: true }); return /\b(i'?m|we'?re|i am|we are) getting married\b/.test(t) && !asking(t) ? react(c, res) : res; }
    if (Object.entries(ch.patch).every(([k, v]) => k.startsWith("profile.") && (!c.live.answered || c.live.answered[k]) && JSON.stringify(c.live.profile[k.slice(8)]) === JSON.stringify(v))) return say("That's what I have already, so nothing changed.", { key: ch.key, chips: suggest(c.s, c.tab).slice(0, 2) });
    if (OTHERS.test(t) && !/\b(me|us|i|we)\b/.test(t) && !("profile.kids" in ch.patch)) return say("I left your numbers alone, since that's about someone else. If it changes yours, tell me how.", { chips: suggest(c.s, c.tab).slice(0, 2) });
    const far = Object.entries(ch.patch).find(([k, v]) => { const key = k.slice(8), f = FIELDS[key], cur = num(c.live.profile[key]); return k.startsWith("profile.") && f && f.kind === "money" && cur >= 1000 && num(v) > 0 && (v < cur / 5 || v > cur * 5); });
    if (((LOOSE.test(t) && !("profile.kids" in ch.patch)) || far) && !ch.patch.debts) {
      if (ch.patch.planName) return say("I left your employer as it is. Where do you work now?", { chips: ["What should I do with my old 401(k)?"] });
      const rows = explain(ch.patch, c.live), [x] = rows;
      if (x) return say(far ? `That's a long way from the ${money(num(c.live.profile[far[0].slice(8)]))} I have, so I haven't saved it. Is it right?` : "That didn't sound like today's number, so I haven't saved it.", { acts: [[rows.length > 1 ? "Save it anyway" : `Set ${lower(x.label)} to ${x.to}`, { apply: ch.patch, label: x.label }]], chips: suggest(c.s, c.tab).slice(0, 2), key: ch.key });
    }
    const age = num(ch.patch["profile.age"]), stop = num(c.live.profile.retireAge);
    if (age && stop && stop <= age && num(c.live.profile.income) > 0 && !missing(c.s, "retirement").length) Object.assign(res, { say: `Your age is ${age}. I still have you stopping at ${stop}, so tell me when you plan to stop now.`, fields: ["retireAge"], rows: [], levers: [], face: "calm" });
    const what = (explain(ch.patch, c.live)[0] || { label: "a change" }).label;
    return react(c, { ...res, say: "Saved. " + res.say, patch: undefined, levers: [], run: [{ apply: ch.patch, label: what }], chips: ["Undo", ...(res.chips || []).slice(0, 2)] });
  }
  if (ch && ch.notes.length) return say(ch.notes.join(" "), { chips: suggest(c.s, c.tab), acts: ch.acts });
  if ((r = topicFor(t))) return about(r, c);
  // A bare "my 401k balance" gets the figure. A longer question that only happens to name an input doesn't.
  if (!/\b(should|why|or|can|could|would|don'?t|doesn'?t|not)\b|^(how )?(do|does|can|should|long)\b/.test(t) && (r = lookUp(c))) return r;
  const e = findTerm(t);
  if (e) return define(c, e);
  // A bare company name. A small one has to look like a name, or every odd word would be somebody's employer.
  const h = t.split(" ").length < 5 && !/\b(i|i'm|me|my|you|your|it|its|this|that|is|am|are|was|what|how|why|when|who|do|does|can|the)\b/.test(t) && employerIn(t, c.s);
  if (h && (h.source !== "dol" || /\b[A-Z]/.test(raw))) return aboutEmployer(c, h);
  const [place] = statesIn(raw);
  return place ? Object.assign(whatIf(c, { "profile.stateCode": place, "profile.localTaxPct": 0 }, "stateCode", ""), { trying: true }) : null;
}
/* "What's the difference between an HSA and an FSA?" from the two meanings, side by side. */
function difference(c) {
  if (!/\bdifference\b|\bvs\b|\bversus\b|\bor\b|\bbetter\b/.test(c.t) || c.a.length || (!/difference/.test(c.t) && ["rothpre", "strategy"].some((id) => TOPIC[id].re.test(c.t)))) return null;
  const parts = c.t.replace(/^.*?\b(between|better,?|which is|is)\b/, "").split(/\s+(?:and|vs\.?|versus|or|than)\s+/).slice(0, 2).map((x) => [x.replace(/^\s*(a|an|the)\s+|[?.!]+$/g, "").trim(), findTerm(x)]);
  if (parts.length < 2 || !parts.every(([, e]) => e) || parts[0][1].text === parts[1][1].text) return null;
  const name = (w) => ({ "401k": "401(k)", "403b": "403(b)", "457b": "457(b)" }[w] || (w.length <= 4 ? w.toUpperCase() : cap(w)));
  return say("Here they are side by side.", { rows: parts.map(([, e]) => ({ label: name(e.word), sub: e.text, value: "" })), chips: suggest(c.s, c.tab).slice(0, 2), topic: "difference" });
}
function define(c, e) {
  let mine = "";
  try { mine = (e.mine && !missing(c.s, "taxes").length && !missing(c.s, "retirement").length && e.mine(c.m)) || ""; } catch { /* no number to add */ }
  const next = /match|vest/.test(e.word) ? ["Am I getting my full match?"] : /window|pcra|link|etf|index/.test(e.word) ? ["Should I open a brokerage window?"] : /roth|convers/.test(e.word) ? ["Roth or pre-tax?"] : /odds|monte|4%|withdraw/.test(e.word) ? ["What are my odds?"] : suggest(c.s, c.tab);
  return say(e.text + (mine ? " " + mine : ""), { ...ofWord(e.first), chips: next.slice(0, 3), ...(/match/.test(e.word) ? { topic: "match" } : {}) });
}

/* One slip per word, tried only when nothing else matched: "retirment" finds "retirement". */
const ALL = [...EVERYDAY, ...MONEY, ...YOURS, ...TOPICS];
const VOCAB = [...new Set([...ALL.flatMap((x) => (x.ask + " " + x.re.source.replace(/\\[a-z]|[^a-z]+/g, " ")).toLowerCase().match(/[a-z]{4,}/g) || []), ...Object.values(FIELDS).flatMap((f) => (f.words || "").split(/[| ]/)), ...TERMS.flatMap(([w]) => w.split(/[| ]/)), "retirement", "retire", "salary", "match", "taxes", "invest", "budget"])].filter((w) => w.length > 3);
function slip(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}
const unslip = (raw) => raw.replace(/[A-Za-z]{5,}/g, (w) => { const l = w.toLowerCase(); return VOCAB.includes(l) ? w : VOCAB.find((v) => v.length > 4 && v[0] === l[0] && slip(l, v)) || w; });

/* The closest questions to one that got away. Words count for more the fewer answers they point to, and each answer is known by
   its example question and the words its pattern listens for. */
const DULL = new Set("a an the i im me my we our you your it its is are am was be been do does did can could should would will have has had how what whats when where which who why to of in on at for from with and or not no if so too much many more most this that these those there get got go going want need make take tell show give ever really just thing things best good bad way about".split(" "));
const stem = (w) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(ing|ed|es|s)$/, "") : w), keys = (t) => [...new Set(t.toLowerCase().replace(/'/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !DULL.has(w)).map(stem))];
let index = null;
function nearest(t) {
  if (!index) {
    index = ALL.map((x) => { const ask = keys(x.ask); return { ask: x.ask, first: new Set(ask), all: new Set([...ask, ...keys(x.re.source.replace(/\\[a-zA-Z]/g, " ").replace(/\(\?[:=!<]+/g, " "))]) }; });
    index.count = {}; for (const x of index) for (const w of x.all) index.count[w] = (index.count[w] || 0) + 1;
  }
  const words = keys(t), worth = (w) => Math.log(index.length / index.count[w]);
  return index.map((x) => [words.reduce((n, w) => n + (x.all.has(w) ? worth(w) * (x.first.has(w) ? 1.5 : 1) : 0), 0) / (1 + x.all.size / 60), x.ask]).filter(([n]) => n > 2).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, a]) => a);
}
function lost(c) {
  const near = nearest(c.t);
  return say(near.length ? "I'm not sure I got that. Did you mean one of these?" : "I didn't catch that. I'm good with questions about your numbers, changes to try, and what to do next.", { chips: near.length ? near : [...suggest(c.s, c.tab).slice(0, 3), "What can you do?"], face: "huh", lost: true });
}

/* Two questions in one message get two answers. */
const SPLIT = /(?<=\?)\s+(?=\S)|(?<=[.!])\s+(?=(?:how|what|when|should|can|could|is|am|do|does|will|where|why)\b)|,? and (?=(?:how|what|when|should|can|could|is|am|do|does|will|where) )/i;
export function ask(raw, ctx) {
  const text = plain(String(raw || "").trim().slice(0, 1500));
  if (!text) return [];
  const bits = text.split(SPLIT).filter((x) => x && x.trim().length > 3);
  if (bits.length < 2 || bits.length > 4) return one(text, ctx);
  let staged = ctx.staged || null, last = ctx.last;
  const out = [];
  for (const b of bits) {
    const [r] = one(b, { ...ctx, staged, last });
    if (r.lost) return one(text, ctx);
    if (r.patch) staged = { ...staged, ...r.patch };
    last = remember(r, last);
    out.push(r);
  }
  return out;
}
function one(raw, ctx) {
  const live = ctx.state, s = ctx.staged && Object.keys(ctx.staged).length ? patched(live, ctx.staged) : live;
  let t = tidy(raw);
  if (ctx.last && /^window/.test(ctx.last.topic || "")) t = t.replace(/\b(open|in|hold in|use|get|have|do) (it|one|there)\b/, "$1 a brokerage window");
  const c = { raw, t, a: amounts(t), live, s, m: model(s), staged: ctx.staged, last: ctx.last, tab: ctx.tab || "overview", at: ctx.at || "", figure: ctx.figure, planName: s.planName };
  let r = command(c) || talk(c) || answer(c);
  if (r && r.again && !r.say) return one(r.again, ctx);
  if (!r && !ctx.fixed) { const fixed = unslip(raw); if (fixed.toLowerCase() !== raw.toLowerCase()) { const [x] = one(fixed, { ...ctx, fixed: true }); if (!x.lost) return [x]; } }
  return [finish(alsoAnother(c, r || lost(c)), c.m)];
}
const finish = (r, m) => { r = { face: "calm", ...r }; for (const k of ["acts", "chips", "more", "rows"]) r[k] = (r[k] || []).filter(Boolean); return fitting(m, r); };
/* A button that tries a change goes through the same words as typing it. */
export function tryOut(patch, ctx) {
  const s = ctx.staged && Object.keys(ctx.staged).length ? patched(ctx.state, ctx.staged) : ctx.state, keys = Object.keys(patch);
  const c = { raw: "", t: "", a: [], live: ctx.state, s, m: model(s), staged: ctx.staged, last: ctx.last, planName: patch.planName || s.planName };
  return finish(Object.assign(whatIf(c, patch, (keys.find((k) => k === "profile.retireAge") || keys[0]).replace("profile.", ""), ""), { trying: true }), c.m);
}
/* What the next message can refer back to. */
export function remember(r, last) {
  if (r.lost) return last;
  const offer = (r.acts || []).map(([, a]) => a).find((a) => a.stage || a.apply || a.ask || a.modal), only = r.patch && Object.keys(r.patch).length === 1 ? Object.keys(r.patch)[0].replace("profile.", "") : "";
  return { say: r.say, about: r.about, told: r.told, ofStep: r.ofStep, step: r.step, topic: r.topic || (r.trying || r.about ? null : last && last.topic), key: r.key || only || (r.levers && r.levers[0]) || (last && last.key), more: r.more, chips: r.chips, offer, trying: !!(r.trying || r.patch || (r.levers && r.levers.length)) };
}
