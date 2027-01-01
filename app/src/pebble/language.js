/* Turning what someone types into changes to their numbers. No network, no model: patterns over the field list
   in core/fields.js. readChanges("retire at 60 and move to Texas") gives a patch Pebble can stage. */
import { C, num, money, pct, clamp, clone, patched } from "../core/engine.js";
import { FIELDS, fullLabel, stopped } from "../core/fields.js";
import { limitPct } from "../core/room.js";
import { findPlan } from "../plans/directory.js";
import { planPatch, matchLabel, parsePlanText, tierFields } from "../plans/match.js";

const STATES = C.STATE_OPTIONS.map(([code, name]) => [code, name.replace(/\s*\(.*\)$/, ""), name.toLowerCase().replace(/\s*\(.*\)$/, "")]).sort((a, b) => b[2].length - a[2].length);
export const stateName = (code) => (STATES.find(([c]) => c === code) || [])[1] || "your state";

/* A question only ever tries things. Saving takes a plain statement. */
export const asking = (t) => /\?\s*$/.test(t) || /^(?:(?:so|and|but|ok|okay|hey|hi|well|pebble|also|wait|hmm|now|then|tell me|i wonder|wondering|do you know)[ ,]+)*(?:am|is|are|do|does|did|was|were|what|what's|whats|which|how|how's|when|where|who|why|should|shall|could|can|would|will|has|have (?:i|we)|isn't|aren't|don't|doesn't|won't|wouldn't|can't)\b/.test(t);

/* Every state named in a message. Two-letter codes only count in capitals, so "in", "or" and "me" stay words. */
export function statesIn(raw) {
  const low = " " + raw.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ") + " ", hits = [];
  let rest = low;
  for (const [code, , name] of STATES) { const i = rest.indexOf(" " + name + " "); if (i >= 0) { hits.push([i, code]); rest = rest.replace(name, "#".repeat(name.length)); } }
  for (const m of raw.matchAll(/\b([A-Z]{2})\b/g)) if (STATES.some(([c]) => c === m[1]) && !(raw === raw.toUpperCase() && raw.length > 4) && m[1] !== "IT") hits.push([m.index, m[1]]);
  if (/\b(washington,? ?)?d\.?c\.?\b/i.test(raw) && !hits.some(([, c]) => c === "DC")) hits.push([0, "DC"]);
  return [...new Map(hits.sort((a, b) => a[0] - b[0]).map((h) => [h[1], h])).values()].map(([, c]) => c);
}

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70 };
export function tidy(raw) {
  return raw.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\b(wats|whats|wat's)\b/g, "what's").replace(/\b(wat|wut)\b/g, "what").replace(/\bwen\b/g, "when").replace(/\bhw\b/g, "how").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/401 ?\(?k\)?s?/g, "401k").replace(/403 ?\(?b\)?/g, "403b").replace(/457 ?\(?b\)?/g, "457b")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy)\b(?=[ -](?:percent|years?|months?|thousand|grand|million|billion|more|extra|kids?|children))/g, (w) => NUMBER_WORDS[w])
    .replace(/\bhalf (?:of )?(?:a )?million\b/g, "500 thousand").replace(/\b(?:a )?quarter (?:of a )?million\b/g, "250 thousand").replace(/\ba hundred (thousand|grand)\b/g, "100 $1").replace(/(?<!\b(?:in|thanks|you|one) )\ba (?:cool |whole )?(million|billion)\b(?! (?:years|times|questions|things|reasons|ways|ideas|problems|miles|people))/g, "1 $1")
    .replace(/(\d+(?:\.\d+)?)\s*(?:percent|pct)\b/g, "$1%").replace(/\bper cent\b/g, "%").replace(/\s+/g, " ").trim();
}
/* The amounts in a phrase: {v, pct, money, at}. "140k", "$1.2m", "10%", "5 grand". "Half a million" is a number by now, from tidy(). */
export function amounts(t) {
  const out = [];
  for (const m of t.matchAll(/(\$)?\s?(\d+(?:\.\d+)?)\s*(k|m|mil|million|bn|billion|thousand|grand)?\b(%)?/g)) {
    if (/^(401|403|457|529|1099|5500|59|2008|2022)$/.test(m[2]) && !m[1] && /^(k|b)?/.test(t.slice(m.index + m[0].length)) && /^(401k|403b|457b|529|1099|5500|2008|2022)/.test(t.slice(m.index).trim())) continue;
    const mult = /^b/.test(m[3] || "") ? 1e9 : /^m/.test(m[3] || "") ? 1e6 : m[3] ? 1e3 : 1;
    out.push({ v: Number(m[2]) * mult, pct: t.slice(m.index).trim().replace(m[0].trim(), "").startsWith("%") || !!m[4], money: !!(m[1] || m[3]), at: m.index });
  }
  return out;
}
const MORE = /\b(more|extra|another|additional|increase|raise|up|higher|add|bump)\b/, LESS = /\b(less|fewer|cut|reduce|lower|decrease|drop|trim|down|minus)\b/, BY = /\bby\b/;
const theirs = (t) => /\b(partner|spouse|wife|husband|fianc)/.test(t);
const yearly = (t) => /\b(a|per|each|every)\s*(year|yr)\b|\/\s?(yr|year)|annual|yearly/.test(t), monthlyWord = (t) => /\b(a|per|each|every)\s*(month|mo)\b|\/\s?mo|monthly/.test(t), weekly = (t) => /\b(a|per|each|every)\s*(week|paycheck)\b|weekly/.test(t);
const perMonth = (v, t) => (yearly(t) ? v / 12 : weekly(t) ? v * 52 / 12 : /every two weeks|biweekly|bi-weekly/.test(t) ? v * 26 / 12 : v);

/* All field names, longest first, so "roth ira contribution" wins over "roth ira". */
const NAMES = Object.values(FIELDS).filter((f) => f.words).flatMap((f) => f.words.split("|").map((w) => [w, f])).sort((a, b) => b[0].length - a[0].length);
export const fieldIn = (t) => { const hit = NAMES.find(([w]) => new RegExp("\\b" + w.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&") + "\\b").test(t)); return hit ? hit[1] : null; };
const inRange = (f, v) => clamp(v, f.min || 0, f.max || 1e10);

/* The balance a phrase names, for "my 401k dropped 10%" and "I moved 5k from savings". */
const POTS = [["k401Balance", /\b(401k|403b|457b?|tsp)\b/], ["iraRothBalance", /\broth\b/], ["iraBalance", /\btraditional ira\b/], ["hsaBalance", /\bhsa\b/], ["cash", /\b(savings|cash|checking|emergency fund|bank)\b/]];
const potIn = (t) => (POTS.find(([, re]) => re.test(t)) || [])[0];
const UP = /\b(went|gone|goes|go|is|are|was|were) up\b|\b(gained|grew|rose|jumped|climbed|added|deposited)\b|\b(put|moved|transferred|stuck)\b.{0,28}\b(in|into|to)\b/, DOWN = /\b(went|gone|goes|go|is|are|was|were) down\b|\b(lost|dropped|fell|shrank|tumbled)\b|\b(took|pulled|withdrew|moved|transferred)\b.{0,28}\b(out of|from)\b/;

/* Reads one clause against a working state. Returns {patch, notes, key} or null. */
function clause(raw, s, last) {
  const typed = tidy(raw), t = /\b(owes?|left)\b.{0,24}\bon (my|our|the|his|her|their|this) (car|truck|van|suv)\b/.test(typed) && !/loan/.test(typed) ? typed + " car loan" : /\bfrom \$?[\d,.]+ ?(k|m|%)?( (a|an|per) \w+)? to \$?\d/.test(typed) ? typed.replace(/\bfrom \$?[\d,.]+ ?(k|m|%)?( (a|an|per) \w+)? (?=to \$?\d)/, "") : /\b(owe|left|loan|balance)\b.{0,24}\bon (my|our|the) (house|home|condo)\b/.test(typed) && !/mortgage/.test(typed) ? typed + " mortgage" : typed;   // "I owe 280k on my house" is the loan, and never what the house is worth
  const a = amounts(t), n = a.find((x) => !x.pct), pc = a.find((x) => x.pct), p = s.profile, more = MORE.test(t), less = LESS.test(t), P = (patch, key, notes) => ({ patch, key, notes });
  const shift = (cur, by) => cur + (less ? -1 : 1) * by, states = statesIn(raw), quit = stopped(s), soonest = quit ? 0 : num(p.age) + 1;   // a date in the past only fits someone who has stopped
  let m;

  if ((m = t.match(/^(?:i'?m|i am|my age is|we'?re both) (\d{2})(?: years? old| now)?$/)) && num(m[1]) >= 18) return P({ "profile.age": num(m[1]) }, "age");
  if ((m = t.match(/\bretir\w*\b.{0,14}\b(?:in|by|around) (20[2-9]\d)\b/)) && num(p.age)) return P({ "profile.retireAge": clamp(num(p.age) + num(m[1]) - new Date().getFullYear(), soonest, 80) }, "retireAge");
  // A balance that moved, worked out from the one already here. "Went up to 160k" names the new balance, so it isn't one of these.
  if ((n || pc) && (UP.test(t) || DOWN.test(t)) && !/\b(up|down|dropped|fell|grew|rose) to\b|\b(match|employer|company|loan|card|debt)\b/.test(t) && !(monthlyWord(t) || yearly(t) || weekly(t)) && !(pc && !n && /\bput\b/.test(t))) {
    const them = whoseIs(t) === "partner", key = (k) => (them && HERS[k]) || k, way = t.match(/\bfrom (.+?) (?:in)?to (.+)$/), out = way ? potIn(way[1]) : DOWN.test(t) ? potIn(t) : null, into = way ? potIn(way[2]) : out ? null : potIn(t);
    if ((out || into) && way && !into && /\bira\b/.test(way[2])) return P(null, "iraBalance", ["Was that a Roth IRA or a traditional one? Say it again with the type and I'll move it."]);
    const change = {}, by = (k) => (n ? n.v : num(p[key(k)]) * pc.v / 100);
    if (out) change["profile." + key(out)] = Math.max(0, Math.round(num(p[key(out)]) - by(out)));
    if (into) change["profile." + key(into)] = Math.round(num(p[key(into)]) + by(into));
    if (out || into) return P(change, key(out || into));
  }
  // "I have 30k in my IRA": Roth and traditional are taxed differently, so ask which.
  if (n && /\bira\b/.test(t) && /\b(have|has|got|with|is|in)\b/.test(t) && !/\b(roth|traditional|sep|simple|rollover|inherited|contribut\w*|put|putting|add|max|year|month|if|limit|open)\b/.test(t)) {
    const them = whoseIs(t) === "partner", joint = /^mf[js]$/.test(p.filingStatus), v = Math.round(n.v), key = (k) => (them ? HERS[k] : k);
    if (!them || joint) return { patch: {}, key: null, notes: ["Is that a Roth IRA or a traditional one? They're taxed differently, so I keep them apart."], acts: [["It's a Roth", { apply: { ["profile." + key("iraRothBalance")]: v }, label: "Roth IRA" }], ["It's traditional", { apply: { ["profile." + key("iraBalance")]: v }, label: "Traditional IRA" }]] };
  }
  if ((m = t.match(/^(?:my |our )?(?:wife|husband|spouse|partner|fianc\w+)(?:'?s| is| turned| just turned)(?: age)?(?: is| to)? (\d{2})(?: years? old| now| today)?$/)) && num(m[1]) >= 18) return P({ ...(p.filingStatus === "mfj" || p.filingStatus === "mfs" ? {} : { "profile.filingStatus": "mfj" }), "profile.partnerAge": num(m[1]) }, "partnerAge", p.filingStatus === "mfj" || p.filingStatus === "mfs" ? undefined : ["I set your filing status to married filing jointly. Add their pay to make this exact."]);
  // A new employer: use its match.
  m = t.match(/\b(?:work(?:ing)?|job|employed|offer) (?:at|for|with|by|from) ([a-z0-9&.' -]{2,40})|\bmy (?:employer|company) is ([a-z0-9&.' -]{2,40})|\b(?:join|joined|joining|switch(?:ed|ing)?(?: jobs)? to|new job at|start(?:ed|ing)? at|now at) ([a-z0-9&.' -]{2,40})/);
  if (m && !states.length) {
    const name = (m[1] || m[2] || m[3]).replace(/\b(and|now|instead|next year|would|if|starting|with)\b.*$/, "").trim(), plan = name && !/^(home|myself|a |an |the |\d|free|night|great|good|bad|small|big|large|new|nice|private|public|closing|school|hospital|startup|start up|bank|university|college)/.test(name) ? findPlan(name, s.plans || []) : null;
    if (plan) return P(planPatch(plan, s), "planId");
  }
  // Retirement age and state.
  if (/\bretir|\bstop working|\bwork (?:until|till|to|longer|\d)/.test(t) && !/\bspend|income|budget/.test(t)) {
    if ((m = t.match(/\bin (\d{1,2}) (?:more )?years?/))) return P({ "profile.retireAge": num(p.age) + num(m[1]) }, "retireAge");
    if ((m = t.match(/(\d{1,2}) (?:more )?years? (earlier|sooner|later|longer|early|late)|(?:work|working) (\d{1,2}) (more|fewer) years?/))) return P({ "profile.retireAge": clamp(num(quit ? p.age : p.retireAge) + (/earl|soon|few/.test(m[2] || m[4]) ? -1 : 1) * num(m[1] || m[3]), soonest, 80) }, "retireAge");
    const age = a.find((x) => !x.pct && !x.money && x.v >= 30 && x.v <= 80), patch = {};
    if (age) patch["profile.retireAge"] = Math.max(soonest, Math.round(age.v));
    if (states.length) patch["profile.retireStateCode"] = states[0];
    if (Object.keys(patch).length) return P(patch, age ? "retireAge" : "retireStateCode");
  }
  if (/\b(claim|social security|ssa?\b|benefits?)/.test(t) && !/\$|\bk\b/.test(t) && (m = t.match(/\b(6[2-9]|70)\b/))) return P({ [theirs(t) ? "profile.partnerSsClaimAge" : "profile.ssClaimAge"]: num(m[1]) }, "ssClaimAge");
  if (states.length && /\b(mov|reloc|liv|if i (?:was|were) in|based in|in|to)\b|\bmov|\bliv/.test(t)) return P({ "profile.stateCode": states[0], "profile.localTaxPct": 0 }, "stateCode");

  // Debts: pay one off, add one, change one, or send extra.
  const DEBT = /\b(credit card|student loans?|car loan|auto loan|car note|mortgage|personal loan|medical debt|loan|card|debts?)\b/;
  if ((m = t.match(DEBT))) {
    const kind = m[1], mine = whoseIs(t) === "partner" ? undefined : s.debts.find((d) => t.includes(String(d.name).toLowerCase())) || (kind !== "debt" && kind !== "debts" && s.debts.find((d) => (/^(car|auto)\b/.test(kind) ? /\b(car|auto|truck|vehicle)\b/i : /card/.test(kind) ? /\bcards?\b|visa|master|amex/i : new RegExp("\\b" + kind.split(" ")[0] + "\\b", "i")).test(String(d.name))));
    if (n && mine && /\bpaid \$?[\d,.]+k?\b.{0,12}\b(on|to|toward|towards|off)\b/.test(t)) return P({ debts: s.debts.map((d) => (d.id === mine.id ? { ...d, balance: Math.max(0, num(d.balance) - n.v) } : d)) }, "debts");
    // "I put $2,000 on my card" could be a charge or a payment.
    if (n && mine && /\bput \$?[\d,.]+k?\b.{0,12}\b(on|onto)\b/.test(t) && !monthlyWord(t)) {
      const to = (v) => ({ debts: s.debts.map((d) => (d.id === mine.id ? { ...d, balance: Math.max(0, v) } : d)) }), now = num(mine.balance);
      return { patch: {}, key: null, notes: [`Was that ${money(n.v)} you charged, or ${money(n.v)} you paid?`], acts: [["I charged it", { apply: to(now + n.v), label: mine.name }], ["I paid it", { apply: to(now - n.v), label: mine.name }]] };
    }
    if (/\bpay(?:ing)? off\b|\bpaid off\b|\bclear\b|\bget rid of\b/.test(t) && !n) {
      const gone = mine ? [mine] : /all|every|debts?$/.test(t) ? s.debts.filter((d) => d.id !== p.mortgageDebtId) : [];
      const cost = gone.reduce((x, d) => x + num(d.balance), 0);
      if (gone.length && cost > 0 && cost <= num(p.cash)) return P({ debts: s.debts.filter((d) => !gone.includes(d)), "profile.cash": num(p.cash) - cost }, "debts", [`Uses ${money(cost)} of your cash.`]);
      if (gone.length && cost > 0) return P(null, "debts", [`That takes ${money(cost)} and you have ${money(p.cash)} in cash, so it can't all come from savings today.`]);
    }
    if (n && /\b(extra|more|additional|toward|towards)\b|\bpay \$?\d|\bput \$?[\d,.]+k? (a|per|each|every) month\b/.test(t) && !/\b(add|new|took|take out|owe|balance)\b/.test(t)) {
      const v = Math.round(perMonth(n.v, t)), house = /mortgage/.test(kind);
      // "I pay $300 a month on my card" is the whole payment, so only what's over the minimum counts as extra.
      if (!/\b(extra|more|additional|another|toward|towards)\b/.test(t)) {
        const own = mine && (house || mine.id !== p.mortgageDebtId) ? mine : null, all = /^debts?$/.test(kind), min = own ? num(own.minPayment) : s.debts.filter((d) => d.id !== p.mortgageDebtId).reduce((x, d) => x + num(d.minPayment), 0);
        if (!own && !(all && s.debts.length)) return P(null, "debts", [`Tell me what's left on it and the rate too, like "${kind === "loan" || all ? "personal loan" : kind} of $9,000 at 6%, payment ${v}", and I'll add it.`]);
        if (v < min) return P(null, "debts", [`The minimum here is ${money(min)} a month, so ${money(v)} wouldn't cover it. If the minimum has changed, update it under Goals and debts.`]);
        return P({ [house ? "profile.mortgageExtraMonthly" : "profile.debtExtraMonthly"]: v - min }, "debtExtraMonthly", [`That's ${money(v - min)} a month on top of the ${money(min)} minimum.`]);
      }
      return P({ [house ? "profile.mortgageExtraMonthly" : "profile.debtExtraMonthly"]: /\bmore\b|another|additional/.test(t) ? num(house ? p.mortgageExtraMonthly : p.debtExtraMonthly) + v : v }, "debtExtraMonthly");
    }
    if (n && /\b(add|new|took|take out|took out|got|have|has|owes?)\b/.test(t) && !(mine && !/\b(add|new|took|take)\b/.test(t))) {
      const apr = pc ? pc.v : 0, name = kind.charAt(0).toUpperCase() + kind.slice(1), big = a.filter((x) => !x.pct).sort((x, y) => y.v - x.v)[0].v, min = a.filter((x) => !x.pct && x.v < big && /min|payment|month/.test(t))[0];
      const pay = min ? min.v : /mortgage/.test(kind) ? Math.round(big * (apr / 1200 || 0.005) / (1 - Math.pow(1 + (apr / 1200 || 0.005), -360))) : /card/.test(kind) ? Math.max(35, Math.round(big * (0.01 + apr / 1200))) : Math.round(big * 0.02);
      const id = "d_" + Math.random().toString(36).slice(2, 8), patch = { debts: s.debts.concat({ id, name, balance: big, apr, minPayment: pay }) };
      if (/mortgage/.test(kind)) patch["profile.mortgageDebtId"] = id;
      return P(patch, "debts", [`Added ${name.toLowerCase()} of ${money(big)}${apr ? ` at ${pct(apr, 2)}` : ""}. ${min ? "" : `I assumed a ${money(pay)} payment. `}${apr ? "" : "Tell me the rate and I'll use it."}`.trim()]);
    }
    if (mine && (n || pc)) return P({ debts: s.debts.map((d) => (d === mine ? { ...d, ...(n ? { balance: n.v } : {}), ...(pc ? { apr: pc.v } : {}) } : d)) }, "debts");
  }

  // Filling up an account.
  if ((m = t.match(/\bmax(?:imi[sz]e|ed|ing)?(?: out)?\b.*?\b(401k|403b|457b|tsp|ira|roth|hsa|everything|all|retirement|plan)\b/))) {
    const tax = C.computeTaxProfile(p), k = m[1], patch = {}, all = /everything|all|retirement/.test(k);
    if ((all || /401k|403b|457b|tsp|plan/.test(k)) && num(p.income) > 0 && tax.k401Limit > 0) patch["profile.k401DeferralPct"] = limitPct(num(p.income), tax.k401Limit);
    if (all || /ira|roth/.test(k)) patch["profile.iraAnnualContrib"] = Math.round(tax.iraLimit);
    if ((all || /hsa/.test(k)) && tax.hsaEligible) patch["profile.hsaAnnualContrib"] = Math.round(tax.hsaLimit);
    if (Object.keys(patch).length) return P(patch, patch["profile.k401DeferralPct"] != null ? "k401DeferralPct" : patch["profile.iraAnnualContrib"] != null ? "iraAnnualContrib" : "hsaAnnualContrib");
    if (/hsa/.test(k)) return P(null, "hsa", ["An HSA needs a high-deductible health plan. Turn on HSA coverage on Accounts first."]);
  }
  if (/\b(get|grab|capture|reach|take|hit|earn)\b.*\bmatch\b/.test(t)) { const tax = C.computeTaxProfile(p); if (tax.matchGap > 0) return P({ "profile.k401DeferralPct": tax.k401FullMatchPct }, "k401DeferralPct"); }

  // Roth or pre-tax for money going into the plan.
  if (/\b(as|to|into|in|do|use|make|go) (a |my |the |it )?(all )?roth\b(?! ira)|roth 401k/.test(t) && !/\bira\b|conver|balance/.test(t) && p.planType !== "none") return P({ "profile.k401ContribRothPct": pc ? pc.v : 100 }, "k401ContribRothPct");
  if (/\b(stop(ped)?|quit|paused?)\b.{0,24}\b(401k|403b|457b?|tsp)\b|\b(put|putting|contribut\w*) (nothing|zero|0)\b.{0,12}\b(401k|403b|457b?|tsp)\b/.test(t) && !/\bloan|match\b/.test(t)) return P({ ["profile." + (theirs(t) ? "partnerDeferralPct" : "k401DeferralPct")]: 0 }, "k401DeferralPct");
  // Their money, not yours. "Puts in 4%" can be a match or automatic, and those pay differently, so ask.
  if (pc && !n && /\b(employer|company|job|boss|work|they) (?:also |only |just |will |automatically |already )?(puts?|contributes?|adds?|gives?|kicks?)\b/.test(t) && !/\b(match\w*|raise|bonus|discount|off|vest\w*)\b/.test(t)) {
    const them = whoseIs(t) === "partner" && /^mf[js]$/.test(p.filingStatus), match = tierFields(parsePlanText(`matches 100% of the first ${pc.v}% of pay`)), to = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !them || k in HERS).map(([k, v]) => ["profile." + (them ? HERS[k] : k), v]));
    if ((whoseIs(t) && !them) || /\b(automatic\w*|no matter|regardless|whether or not|either way)\b/.test(t)) return P({ "profile.profitSharingPct": pc.v }, "profitSharingPct");
    return { patch: {}, key: null, notes: [`Do they put in ${pct(pc.v, 1)} no matter what, or only when ${them ? "your partner puts" : "you put"} money in too?`], acts: [["No matter what", { apply: to({ profitSharingPct: pc.v }), label: "Automatic employer money" }], ["Only when " + (them ? "they do" : "I do"), { apply: to(match), label: "Employer match" }]] };
  }
  // Percent of pay into the plan.
  if (pc && /\b(contribut\w*|defer\w*|put(ting)?|sav(e|es|ing)|invest\w*|401k|403b|457b|tsp|plan)\b/.test(t) && !/\bspend|raise|salary|fee|match|return|ira\b/.test(t)) {
    const key = theirs(t) ? "partnerDeferralPct" : "k401DeferralPct", rel = more && /\bmore\b|\bby\b|another|additional/.test(t) || (less && BY.test(t));
    return P({ ["profile." + key]: clamp(rel ? shift(num(p[key]), pc.v) : pc.v, 0, 100) }, key);
  }
  // Pay.
  if (/\b(raise|salary|income|earn|earns|earned|earning|make|makes|made|making|(?:bring|take|brings|takes) home|(?:get|gets|getting|am|i'?m|is|are|we're|be|being) paid|hourly (?:rate|pay|wage)|pay cut|pay rise|promotion|wages?)\b/.test(t) && a.length && !/\bspend|tax-free|side|self|freelance|rental/.test(t)) {
    if (n && /\b(together|combined|between us|household|jointly|both of us|we both)\b/.test(t)) return P(null, "income", [`Is that ${money(n.v < 1000 && !n.money ? n.v * 1000 : n.v)} split between two of you? Tell me each one, like "I make $70,000" and "my partner makes $60,000". You each have your own accounts and your own Social Security.`]);
    const key = theirs(t) ? "partnerIncome" : "income", cur = num(p[key]), wed = key === "partnerIncome" && p.filingStatus !== "mfj" ? { "profile.filingStatus": "mfj", "profile.partnerAge": num(p.partnerAge) || num(p.age) } : {}, note = wed["profile.filingStatus"] ? [`I set your filing status to married filing jointly, so their pay counts.${num(p.partnerAge) || !num(p.age) ? "" : " I used your age for theirs, so tell me if it's different."}`] : undefined, rel = /\braise\b|pay cut|pay rise|\bmore\b|\bless\b|\bby\b|increase|decrease/.test(t) && !/\braise.{0,12}\bto\b/.test(t), down = /pay cut|\bless\b|decrease|lower|drop/.test(t);
    if (pc && !n) return P({ ["profile." + key]: Math.round(cur * (1 + (down ? -1 : 1) * pc.v / 100)) }, key);
    if (n && /\bafter[ -]tax(es)?\b|\b(take|bring|brings|takes)( it)? home\b|\bnet\b/.test(t)) return P(null, key, ["I work from pay before tax, and that's after. Your pay stub calls it gross pay, so give me that one."]);
    if (n) { const often = /\b(every (two|2|other) weeks?|bi-?weekly|fortnight)/.test(t) ? 26 : /\btwice a month|\bsemi-?monthly/.test(t) ? 24 : /\b(a|per|each|every) week\b|\bweekly\b/.test(t) ? 52 : 0, v = often ? n.v * often : monthlyWord(t) ? n.v * 12 : /an hour|per hour|hourly|\/hr/.test(t) ? n.v * 2080 : n.v < 1000 && !n.money ? n.v * 1000 : n.v; return P({ ...wed, ["profile." + key]: Math.max(0, Math.round(rel ? cur + (down ? -v : v) : v)) }, key, note); }
  }
  if (theirs(t) && /\b(stops?|quits?|leaves?|not) (working|work|(their|her|his) job)|stays? home/.test(t)) return P(num(p.partnerIncome) > 0 ? { "profile.partnerIncome": 0 } : null, "partnerIncome", num(p.partnerIncome) > 0 ? undefined : ["I don't have any pay for your partner yet. Tell me what they make and I can compare."]);
  if ((m = t.match(/\b(?:live|lives|living|last|plan) (?:to|until|till) (?:age )?(\d{2,3})\b/)) && num(m[1]) >= 85) return P({ "profile.planToAge": Math.min(105, num(m[1])) }, "planToAge");
  // "I want 90k a year in retirement"
  if (n && n.v >= 12000 && /\b(want|need|like|aim|have|get|live)\b.*\b(in|during|for|when i'?m) (retirement|retired)\b/.test(t) && !/\b(saved|save|put|invest|pension|social|ssa?|savings|account|401k|ira)\b/.test(t) && (yearly(t) || n.v < 400000)) return P({ "profile.goalAnnualSpend": Math.round(n.v) }, "goalAnnualSpend");
  // Spending, now or in retirement.
  if (/\b(spend|spending|live on|living on|expenses|budget)\b/.test(t) && a.length) {
    const later = /retir/.test(t) || (last && /goalAnnualSpend|retireAge/.test(last.key)) || (n && n.v >= 20000) || (yearly(t) && !/now|today|current/.test(t)), key = later ? "goalAnnualSpend" : /essential/.test(t) ? "essentialMonthly" : "totalMonthly", cur = num(p[key]);
    const rel = (more || less) && !/\bto\b \$?\d/.test(t);
    if (pc && !n) return P({ ["profile." + key]: Math.round(cur * (1 + (less ? -1 : 1) * pc.v / 100)) }, key);
    let v = n.v; if (later) v = monthlyWord(t) ? v * 12 : v < 1000 ? v * 1000 : v; else v = perMonth(v, t);
    return P({ ["profile." + key]: Math.max(0, Math.round(rel ? shift(cur, v) : v)) }, key);
  }
  if (n && /\b(employer|company|job|work|they)\b.{0,16}\b(puts?|contributes?|adds?|gives?)\b/.test(t)) return P(null, "profitSharingPct", ["Give me that as a percent of pay, like \"my employer puts in 4%\", and I'll count it."]);
  // Money in every month.
  if (n && /\b(invest|sav|put away|set aside|contribut|putting|put)\w*/.test(t) && (monthlyWord(t) || yearly(t) || weekly(t) || /\b(more|extra)\b/.test(t)) && !/\bfor (?:a|my|the|our)\b/.test(t)) {
    const ira = /\bira\b|\broth\b/.test(t), hsa = /\bhsa\b/.test(t), plan = /401k|403b|457b|tsp/.test(t);
    if (ira || hsa) { const key = ira ? "iraAnnualContrib" : "hsaAnnualContrib", v = Math.round(yearly(t) ? n.v : perMonth(n.v, t) * 12); return P({ ["profile." + key]: more ? num(p[key]) + v : v }, key); }
    if (plan && num(p.income) > 0) { const v = perMonth(n.v, t) * 12 / num(p.income) * 100; return P({ "profile.k401DeferralPct": Math.round(clamp(more ? num(p.k401DeferralPct) + v : v, 0, 100) * 10) / 10 }, "k401DeferralPct"); }
    const v = Math.round(perMonth(n.v, t)); return P({ "profile.planMonthlyContrib": Math.max(0, less ? num(p.planMonthlyContrib) - v : more ? num(p.planMonthlyContrib) + v : v) }, "planMonthlyContrib");
  }
  // Life events and choices.
  if (!/\b(son|daughter|friend|brother|sister|cousin|kid|mom|dad|parents|boss|coworker)\b/.test(t) && /\b(get|got|getting) married\b|married filing jointly|file jointly|filing jointly/.test(t)) return P({ "profile.filingStatus": "mfj", "profile.partnerAge": num(p.partnerAge) || num(p.age) }, "filingStatus", ["I used your age for your partner. Add their pay to make this exact."]);
  if (/head of household/.test(t)) return P({ "profile.filingStatus": "hoh" }, "filingStatus");
  if (/\b(divorced?|file single|filing single)\b/.test(t)) return P({ "profile.filingStatus": "single" }, "filingStatus");
  if (/\b(have|having|had|expecting|add|another)\b.{0,16}\b(baby|kid|child|kids|children|twins)\b/.test(t)) return P({ "profile.kids": n && !/another/.test(t) ? n.v : num(p.kids) + (/twins/.test(t) ? 2 : 1) }, "kids");
  if ((m = t.match(/\b(conservative|safer|balanced|moderate|growth|aggressive)\b/)) && /\b(risk|go|be|make|set|switch|change|more|mix|portfolio|if)\b/.test(t)) return P({ "profile.risk": { conservative: "conservative", safer: "conservative", balanced: "moderate", moderate: "moderate", growth: "growth", aggressive: "growth" }[m[1]] }, "risk");
  if (pc && /\b(fees?|expense ratio)\b/.test(t)) return P({ "profile.feePct": pc.v }, "feePct");
  if (/\bbrokerage ?(?:window|link)|\bpcra\b/.test(t) && (m = t.match(/\b(has no|doesn't|does not|don't|no|has|have|offers?|yes)\b/)) && /\b(my|our|the) (plan|401k|403b|employer|work|company)\b|\bwe\b/.test(t) && !/^(does|do|is|can|what|should|how)\b/.test(t)) return P({ "profile.planWindow": /no|n't|not/.test(m[1]) ? "no" : "yes" }, "planWindow");
  if (n && /\bsavings|cash|checking|emergency fund|\bin the bank\b/.test(t)) return P({ "profile.cash": Math.max(0, /\b(add|deposit|more|another)\b/.test(t) ? num(p.cash) + n.v : /\b(spend|spent|take|took|withdraw|less)\b/.test(t) ? num(p.cash) - n.v : n.v) }, "cash");

  // Anything else by its name: "my roth ira is 45k", "increase hsa contribution by 500".
  const f = /\b(i|we)( have to| currently| usually)? pay\b/.test(t) ? null : fieldIn(t), val = f &&   // "I pay 1500 for rent" isn't a salary
    (f.kind === "pct" ? pc || n : n || pc);
  if (f && val && !(f.kind === "int" && !val.pct && (val.v > f.max || val.v < (f.min || 0))) && f.kind !== "choice" && f.kind !== "text" && !(val.pct && f.kind === "money" && !more && !less)) {
    const cur = num(p[f.key]), rel = (more || less) && (BY.test(t) || /\bmore\b|\bless\b|\badd\b|another/.test(t)), v = val.pct && f.kind !== "pct" ? cur * val.v / 100 : val.v;
    return P({ ["profile." + f.key]: inRange(f, rel ? shift(cur, v) : val.pct && f.kind !== "pct" ? cur + (less ? -v : v) : v) }, f.key);
  }
  // "What about 62?" after a question about retiring at 60.
  if (last && last.key && (/^(what about|how about|and|or|try|make it|instead|no,?|ok,?)\b/.test(t) || /^\$?[\d.]+(k|m|%)?\??$/.test(t))) {
    const lf = FIELDS[last.key];
    if (states.length) return P({ [last.key === "retireStateCode" ? "profile.retireStateCode" : "profile.stateCode"]: states[0] }, last.key);
    if (lf && a.length && lf.kind !== "choice") return P({ ["profile." + last.key]: inRange(lf, a[0].v < 1000 && lf.kind === "money" && !a[0].money && num(p[last.key]) > 20000 ? a[0].v * 1000 : a[0].v) }, last.key);
  }
  return null;
}

/* A partner's own numbers. "My wife has 80k in her 401k" is her account, so it never goes in yours. */
export const HERS = { age: "partnerAge", income: "partnerIncome", k401Balance: "partnerK401Balance", k401DeferralPct: "partnerDeferralPct", k401MatchRatePct: "partnerMatchRatePct", k401MatchCapPct: "partnerMatchCapPct", profitSharingPct: "partnerProfitSharingPct", planType: "partnerPlanType", iraBalance: "partnerIraBalance", iraRothBalance: "partnerIraRothBalance", iraAnnualContrib: "partnerIraAnnualContrib", retireAge: "partnerRetireAge", ssClaimAge: "partnerSsClaimAge", ssBenefitAt67: "partnerSsAt67" };
/* One figure covers the household here, so a partner's part is offered as an addition and never put in its place. */
const SHARED = ["cash", "hsaBalance", "pensionMonthly", "taxFreeMonthly", "totalMonthly", "essentialMonthly"];
export const OTHERS = /\b(my|our) (son|daughter|friend|brother|sister|mom|mum|dad|mother|father|parents?|boss|cousin|neighbou?r|aunt|uncle|roommate|coworker|grand\w+)('?s)?\b/;
const PRONOUN = /^(?:and |but |what if |if )?(she|he)\b|\b(his|her) (own )?(401k|403b|457b?|tsp|ira|roth|plan|salary|pay|income|pension|social security|employer|company|job|work|savings|hsa|age)\b/;
export const whoseIs = (t) => (OTHERS.test(t) || /\b(we|our|us|both|together)\b|\band (i|me|my)\b|\b(i|me) and\b|\b(i|i'm|i'll|i've|i'd)\b|\bmy (?!wife|husband|partner|spouse|fianc|own\b)/.test(t) ? "" : theirs(t) ? "partner" : PRONOUN.test(t) ? "pronoun" : "");
function forPartner(r, said, s, last) {
  const t = said.replace(/^(i|we) (want|need|would like|hope) (for )?(?=my (wife|husband|partner|spouse|fianc))/, "");
  const p = s.profile, joint = /^mf[js]$/.test(p.filingStatus), who = whoseIs(t), keys = Object.keys(r.patch || {}).map((k) => k.replace("profile.", "")), stop = (note, acts) => ({ patch: {}, key: null, notes: [note], acts });
  if (!who || !keys.some((k) => k in HERS || SHARED.includes(k) || /^plan(Id|Name)$/.test(k) || /^partner/.test(k))) return r;
  if (who === "pronoun" && !joint && !/^partner/.test((last && last.key) || "")) return stop("If that's your partner, start with what they make, like \"my wife makes 70k\", and I'll count you both.");
  if (keys.some((k) => /^plan(Id|Name)$/.test(k))) return stop("I only look up your own employer. For your partner's, tell me how the match works, like \"my husband's employer matches 50% up to 6%\".");
  const shared = keys.find((k) => SHARED.includes(k));
  if (shared) { const now = num(p[shared]), add = num(r.patch["profile." + shared]), f = FIELDS[shared]; return stop(`I keep one figure for the household here: ${f.label.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}, ${money(now)} now. If your partner's isn't in it yet, add it.`, add > 0 ? [[`Make it ${money(now + add)}`, { apply: { ["profile." + shared]: now + add }, label: f.label }]] : []); }
  if (!joint && !keys.every((k) => /^(income|age|filingStatus|partnerIncome|partnerAge)$/.test(k))) return stop("I don't have your partner in here yet. Start with what they make, like \"my wife makes 70k\", and I'll count you both.");
  if (num(r.patch["profile.k401Match2CapPct"]) > 0) return stop("I can only take a one-step match for a partner. Put in the percent and the limit that come closest, under Accounts.");
  const patch = {}; for (const [k, v] of Object.entries(r.patch)) { const key = k.replace("profile.", ""); if (key in HERS) patch["profile." + HERS[key]] = key === "retireAge" && /\byears?\b|\b20\d\d\b/.test(t) && num(p.partnerAge) ? v - num(p.age) + num(p.partnerAge) : v; else if (!/^k401Match/.test(key)) patch[k] = v; }
  if (!joint && !patch["profile.filingStatus"]) Object.assign(patch, { "profile.filingStatus": "mfj", "profile.partnerAge": patch["profile.partnerAge"] || num(p.partnerAge) || num(p.age) });
  const key = HERS[r.key] || r.key;
  return { ...r, patch, key, notes: r.notes };
}

/* Reads a whole message. Clauses stack, so each one sees what the ones before it changed. */
export function readChanges(raw, state, last) {
  raw = raw.replace(/^(.*?)\bif\b/i, (x, a) => (/^\s*(what|how|when|can|could|would|will|do|does|is|am|are|should)\b/i.test(a) && !/\d/.test(a) ? "if" : x));   // "how much can I spend if I retire at 58": the change is what follows the if
  const plan = (/\b(match|vest|nonelective|non-elective)/i.test(raw) || /\d ?(%|percent) (of|on) (the |my )?(first|next)/i.test(raw)) && /\d ?(%|percent|cents)/i.test(raw) && !/\b(what|how|why|which|is|does|am|should|can|would|could|(is|would|should|could|does|do|are)n['\u2019]t)\b/i.test(raw.split(/[%.]/)[0].replace(/\b(company|employer|job|work|they) (does|is)\b/i, "")) && (!/\b(full|whole|entire|max|maximum)\b[^%]{0,16}\bmatch\b/i.test(raw) || /\bmatch(es|ing)? (is |was |of )?(up to|on the|on|of) /i.test(raw)) ? parsePlanText(raw) : null;
  if (plan && (plan.tiers.length || plan.auto)) {
    const patch = {}; for (const [k, v] of Object.entries(tierFields(plan))) patch["profile." + k] = v;
    if (state.profile.planType === "none") patch["profile.planType"] = plan.type;
    if (plan.window) patch["profile.planWindow"] = plan.window;
    return forPartner({ patch, key: "k401MatchRatePct", notes: [`I read that as ${matchLabel(plan)}.`, ...plan.notes], plan }, tidy(raw), state, last);
  }
  const ages = (tidy(raw).match(/\b(?:kids|children|sons|daughters|girls|boys)(?: ages?)? are (?:ages? )?(\d{1,2}(?:(?:,? and |, ?| )\d{1,2})+)\b/) || [])[1];
  if (ages) return { patch: { "profile.kids": ages.match(/\d+/g).filter((x) => num(x) < 17).length }, notes: ["The child tax credit counts children under 17, so that's how many I put in."], key: "kids" };
  // Commas inside numbers survive; other joins split the message.
  const bits = raw.replace(/(\d),(?=\d{3}\b)/g, "$1").split(/\s*(?:;|,(?!\d)|\.\s|\?\s|\band then\b|\bthen\b|\band\b|\bif\b|(?=\b(?:can|could|would) (?:i|we)\b)|\bplus\b|\balso\b|\bwhile\b|&)\s*/i).filter((x) => x && x.trim());
  const out = { patch: {}, notes: [], key: null };
  let work = state, before = last, about = "";
  // "My husband is 40 and makes 90k": the second half is still about him.
  const read = (b) => { const t = tidy(b), t2 = about && !/\b(i|i'm|we|my|our|he|she)\b/.test(t) ? about + " " + t : t, c = clause(t2 === t ? b : t2, work, before); about = whoseIs(t2) === "partner" ? "my partner" : whoseIs(t2) ? "he" : ""; return c && forPartner(c, t2, work, before); };
  const whole = bits.length > 1 ? null : read(raw);
  for (const r of whole ? [whole] : bits.map((b) => { const c = read(b); if (c && c.patch) { work = patched(work, c.patch); before = { key: c.key }; } return c; })) {
    if (!r) continue;
    // "10k in checking and 15k in savings" is one pile of cash.
    if (r.patch && "profile.cash" in r.patch && "profile.cash" in out.patch && !UP.test(tidy(raw)) && !DOWN.test(tidy(raw)) && !MORE.test(tidy(raw))) r.patch = { ...r.patch, "profile.cash": num(r.patch["profile.cash"]) + num(out.patch["profile.cash"]) };
    Object.assign(out.patch, r.patch || {}); out.key = r.key || out.key; if (r.notes) out.notes.push(...r.notes); if (r.acts) out.acts = r.acts;
  }
  return Object.keys(out.patch).length || out.notes.length ? out : null;
}

/* What a patch changes, in words: [{label, from, to}]. */
export function explain(patch, state) {
  const rows = [], p = state.profile, val = (f, v) => (f.kind === "money" ? money(v) : f.kind === "pct" ? pct(v, 2) : f.kind === "choice" ? (f.options.find(([k]) => k === v) || ["", "None"])[1] : String(v ?? ""));
  for (const [path, v] of Object.entries(patch)) {
    if (path === "debts") { const a = state.debts, gone = a.filter((d) => !v.some((x) => x.id === d.id)), added = v.filter((d) => !a.some((x) => x.id === d.id)), edits = v.filter((d) => { const o = a.find((x) => x.id === d.id); return o && (o.balance !== d.balance || o.apr !== d.apr); });
      gone.forEach((d) => rows.push({ path, label: d.name, from: money(d.balance), to: "Paid off" })); added.forEach((d) => rows.push({ path, label: d.name, from: "None", to: `${money(d.balance)}${d.apr ? " at " + pct(d.apr, 2) : ""}` })); edits.forEach((d) => { const o = a.find((x) => x.id === d.id); rows.push({ path, label: d.name, from: `${money(o.balance)} at ${pct(o.apr, 2)}`, to: `${money(d.balance)} at ${pct(d.apr, 2)}` }); }); continue; }
    if (path === "goals") { v.filter((g) => !state.goals.some((x) => x.id === g.id)).forEach((g) => rows.push({ path, label: g.label, from: "None", to: money(g.amount) })); continue; }
    if (path === "planName") { rows.push({ path, label: "Employer", from: state.planName || "None", to: v }); continue; }
    const f = FIELDS[path.replace("profile.", "")];
    if (!f || JSON.stringify(p[f.key]) === JSON.stringify(v)) continue;
    if (/^k401Match|^profitSharing/.test(f.key)) { if (!rows.some((r) => r.path === "match")) rows.push({ path: "match", label: "Match", from: C.matchText(p), to: C.matchText(Object.assign({}, p, Object.fromEntries(Object.entries(patch).map(([k, x]) => [k.replace("profile.", ""), x])))) }); continue; }
    if (f.key === "localTaxPct" || (f.key === "partnerAge" && patch["profile.filingStatus"])) continue;
    rows.push({ path, label: fullLabel(f.key, p), from: val(f, p[f.key]), to: val(f, v) });
  }
  return rows;
}
export { clone };
