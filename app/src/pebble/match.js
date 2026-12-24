/* What Pebble says about an employer's match: whether you get all of it, why it takes the percent it does, what another percent
   would bring, and the limits a match runs into. Every answer reads the same facts, so they can't disagree.
   Two rules decide most of it for higher pay. A plan can count only so much pay, and your own money has a yearly limit. */
import { C, num, money, pct } from "../core/engine.js";
import { missing } from "../core/fields.js";
import { effect } from "../core/plan.js";
import { paycheckMatch, reportedPlan } from "../plans/directory.js";
import { asking } from "./language.js";

const PUT = "profile.k401DeferralPct", KEYS = /^k401Match/, near = (a, b) => Math.abs(a - b) < 0.051, taxOf = (p, more) => C.computeTaxProfile({ ...p, ...more });
const top = (p) => num(p.k401MatchCapPct) + (num(p.k401Match2RatePct) ? num(p.k401Match2CapPct) : 0) + (num(p.k401Match3RatePct) ? num(p.k401Match3CapPct) : 0);
const counted = (p, t) => Math.min(num(p.income), t.planType === "simple" ? Infinity : t.compLimit);   // the pay a match can count; a SIMPLE IRA has no such limit
const older = (t) => t.k401CatchUp > 0 && t.k401MatchedLimit < t.k401Limit;

/* What holds the match below its own percent: "own" money's limit, the "pay" a plan can count, a "cap" in dollars, or nothing. */
function held(p, t) {
  const pay = counted(p, t), most = num(p.k401MatchMaxDollars);
  if (most > 0 && t.k401MaxMatch >= most - 1) return "cap";
  if (num(p.k401MatchInDollars)) return "";
  return pay * top(p) / 100 > t.k401MatchedLimit + 1 ? "own" : num(p.income) > pay + 1 ? "pay" : "";
}
/* The same thing in words. */
export function limitText(p, t, plan = "Your plan") {
  const by = held(p, t);
  return by === "own" ? (older(t) ? `${plan} doesn't match catch-up money, the extra you can put in from age 50, so your first ${money(t.k401MatchedLimit)} is what counts.` : `The most you can put in this year is ${money(t.k401MatchedLimit)}, so that's the most it can match.`)
    : by === "pay" ? `A plan can count only the first ${money(t.compLimit)} of pay in ${t.year}, and ${pct(top(p), 1)} of that is ${money(t.compLimit * top(p) / 100)}.` : "";
}
function facts(c) {
  const { tax: t, p } = c.m, now = c.live.profile, tried = Object.keys(p).some((k) => KEYS.test(k) && String(p[k]) !== String(now[k])) && c.s.planName === c.live.planName;
  const less = t.k401CatchUp > 0 && !["yes", "no"].includes(p.k401MatchCatchUp) ? taxOf(p, { k401MatchCatchUp: "no" }).k401MaxMatch : t.k401MaxMatch;
  return { t, p, tried, full: t.k401MaxMatch, need: t.k401FullMatchPct, put: num(p.k401DeferralPct), check: paycheckMatch(c.s, t), late: t.k401MaxMatch - less > 1 ? less : null,
    text: C.matchText(p), who: tried ? "" : (c.s.planName || "Your employer") + " matches ", saved: tried && num(now.k401MatchRatePct) ? `The match you have saved is ${C.matchText(now)}.` : "" };
}
/* The percent that gets the whole match whichever way the plan works it out. Above the yearly limit's pace, that means going down. */
const sure = ({ p, t, need, put }) => (put <= need ? need : Math.max(need, Math.floor(t.k401MatchedLimit / counted(p, t) * 1000) / 10));
const row = (label, value, tone) => ({ label, value, tone }), PAYCHECK = "Counted on each paycheck", YEAR = "Counted on the whole year";
/* Why a plan that counts each paycheck can pay less than the same rule on the whole year. */
const early = ({ p, t, put, need }) => (put > need ? `At ${pct(put, 1)} you'd reach your yearly limit before the year is over. A plan that counts each paycheck stops matching then.` : `A plan that counts each paycheck stops matching once your pay for the year passes ${money(t.compLimit)}. By then ${pct(put, 1)} has put in ${money(t.compLimit * put / 100)}.`);
const ASK_HR = "Your plan summary or HR can tell you which it is. Ask if the match is worked out on each paycheck, and if there's a true-up at the end of the year.";
const tryPct = (v) => [`Try ${pct(v, 1)}`, { stage: { [PUT]: v } }];
const lateNote = (f) => `That counts a match on catch-up money, the extra you can put in from age 50. Some plans don't match it, and then the most is ${money(f.late)}.`;
const LATE = ["Mine doesn't match catch-up", { apply: { "profile.k401MatchCatchUp": "no" }, label: "Catch-up money isn't matched" }];

/* "Am I getting my full match?" When it follows on from an answer, it opens by saying so. */
export function fullMatch(c, following) {
  const f = facts(c), { t, full, need, put, check, tried } = f, limit = limitText(f.p, t), say = [];
  const has = tried ? `With a match of ${f.text}, ` : "", at = pct(put, 1);
  if (t.matchGap > 1) {
    say.push(tried ? `${has}you'd get ${money(t.k401EmployerMatch)} of a possible ${money(full)}.` : `${following ? "Right, not all of it." : "Not all of it."} ${f.who}${f.text}.`, `You put in ${at}, which leaves ${money(t.matchGap)} a year behind.`, `Going to ${pct(need, 1)} gets it all.`);
    return { say: say.join(" "), more: [limit, f.late != null ? lateNote(f) : "", f.saved], rows: effect(c.s, { [PUT]: need }).slice(0, 4), acts: [tryPct(need), f.late != null && LATE], levers: ["k401DeferralPct"], chips: [limit ? `Why is it ${pct(need, 1)}?` : "What is vesting?", "What if I max my 401(k)?"], face: "watch" };
  }
  if (check != null) {
    const go = sure(f);
    say.push(tried ? `${has}yes, if your plan counts the whole year.` : following ? "You may be missing some. It depends on how your plan counts." : "Yes, if your plan counts the whole year.", tried ? "" : `${f.who}${f.text}.`, limit, put > need ? early(f) : "", `Putting in ${pct(go, 1)} gets it all either way.`);
    return { say: say.filter(Boolean).join(" "), rows: [row(`${YEAR}, at ${at}`, money(full), "good"), row(`${PAYCHECK}, at ${at}`, "About " + money(check), "bad")], more: [put > need ? "" : early(f), ASK_HR, f.late != null ? lateNote(f) : "", f.saved], acts: [tryPct(go), f.late != null && LATE], key: "k401DeferralPct", chips: [`Why is it ${pct(go, 1)}?`, "What if I max my 401(k)?"], face: "numbers" };
  }
  say.push(tried ? `${has}yes, you'd get all ${money(full)} of it at ${at}.` : following ? `You are, as far as I can tell. ${f.who}${f.text}, and ${at} gets all ${money(full)} of it.` : `Yes, all ${money(full)} of it. ${f.who}${f.text}, and you put in ${at}.`, limit, f.late != null ? lateNote(f) : "");
  return { say: say.filter(Boolean).join(" "), more: [f.saved], acts: [f.late != null && LATE], chips: [limit ? `Why is it ${pct(need, 1)}?` : "What if I max my 401(k)?", "Roth or pre-tax?"], face: "happy" };
}

/* "Why is it 6.9%?" */
function whyPct(c, q) {
  const f = facts(c), { p, t, full, need, put, check } = f, by = held(p, t), pay = counted(p, t), chips = ["Am I getting my full match?", "What if I max my 401(k)?"];
  const reason = by === "own" ? `${limitText(p, t)} That's ${pct(t.k401MatchedLimit / pay * 100, 1)} of ${pay < num(p.income) ? `the ${money(pay)} of pay a plan can count` : "your pay"}, so ${pct(need, 1)} covers it.`
    : by === "cap" ? `The match stops at ${money(full)} a year, and ${pct(need, 1)} of your pay is enough to reach that.`
    : `${f.tried ? "This match" : c.s.planName || "Your employer"} ${num(p.k401MatchInDollars) ? `stops after a set number of dollars, and ${pct(need, 1)} of your pay reaches it` : `matches up to ${pct(top(p), 1)} of pay and stops there`}. What you put in past that is still yours, without a match on it.`;
  if (check != null && put > need && (q == null || near(q, sure(f)))) return { say: `At ${pct(sure(f), 1)} your ${money(t.k401MatchedLimit)} lasts until your last paycheck of the year, so the match does too. ${early(f)}`, more: [ASK_HR], acts: [tryPct(sure(f))], chips, face: "numbers" };
  if (q != null && !near(q, need) && near(q, put)) return { say: `${pct(q, 1)} is what you have yourself putting in, ${money(t.k401EmployeeAnnual)} a year. ${t.matchGap > 1 ? `The whole match takes ${pct(need, 1)}. ${reason}` : check != null && put < need ? `${limitText(p, t)} Over a whole year ${pct(put, 1)} is enough. If your plan counts each paycheck, it takes ${pct(need, 1)}.` : `The whole match takes ${pct(need, 1)}, so you're past it.${check != null ? "" : " " + reason}`}`, more: check != null ? [early(f), ASK_HR] : [], acts: [t.matchGap > 1 ? tryPct(need) : check != null && tryPct(sure(f))], chips, face: "numbers" };
  return { say: reason, more: [by === "pay" ? limitText(p, t) : "", check != null && put < need ? early(f) : ""], acts: [put < need - 0.05 && tryPct(need)], chips, face: "numbers" };
}
/* "Wouldn't the full match be at 8%?" is about the percent you put in, never a change to the match. */
function atPct(c, q) {
  const f = facts(c), { p, t, full, need, put } = f, x = taxOf(p, { k401DeferralPct: q }), risk = paycheckMatch(c.s, x), limit = limitText(p, t), out = (say) => ({ say, acts: [x.matchGap > 1 ? put !== need && tryPct(need) : risk != null ? tryPct(sure({ ...f, put: q })) : !near(q, put) && tryPct(q)], key: "k401DeferralPct", chips: ["Am I getting my full match?", "What if I max my 401(k)?"], more: [risk != null ? early({ ...f, put: q }) : "", risk != null ? ASK_HR : "", f.late != null ? lateNote(f) : "", f.saved], face: "numbers" });
  const adds = [1, 2, 3].reduce((a, i) => { const n = i > 1 ? i : ""; return a + num(p[`k401Match${n}RatePct`]) * num(p[`k401Match${n}CapPct`]) / 100; }, 0);   // the match as a percent of pay, which is easy to mix up with what it takes
  if (x.matchGap > 1) return out(near(q, adds) ? `${pct(q, 1)} of pay is their side of it. To get it all, you put in ${pct(need, 1)}.` : `It takes a bit more, ${pct(need, 1)}. ${f.tried ? "This match is" : f.who.trim()} ${f.text}, so ${pct(q, 1)} would leave ${money(x.matchGap)} a year behind.${limit ? " " + limit : ""}`.replace("a bit more, ", need - q > 2 ? "more than that, " : "a bit more, "));
  if (risk != null) return out(q > need ? `Yes, if your plan counts the whole year. At ${pct(q, 1)} you'd reach your yearly limit early, and a plan that counts each paycheck would add about ${money(risk)} of the ${money(full)}. ${pct(sure({ ...f, put: q }), 1)} gets it all either way.` : `Only if your plan counts the whole year. Counted on each paycheck, ${pct(q, 1)} brings about ${money(risk)} of the ${money(full)}, and ${pct(need, 1)} gets it all either way.`);
  return out(near(q, need) || q < need ? `Yes, ${pct(q, 1)} gets all ${money(full)} of it.${f.tried ? "" : ` ${f.who}${f.text}.`}${limit ? " " + limit : ""}` : `Yes, ${pct(q, 1)} gets all ${money(full)} of it, and so does ${pct(need, 1)}. ${limit || `${f.tried ? "This match" : c.s.planName || "Your employer"} stops at ${pct(top(p), 1)} of pay.`}`);
}
/* "Is the match limited by my salary?" */
function limits(c) {
  const known = !missing(c.s, "taxes").length && c.m.tax.k401MaxMatch > 0, { p, tax: t } = c.m, by = known ? held(p, t) : "", rule = `Yes. A plan can count only the first ${money(t.compLimit)} of pay in ${t.year}, so a match on a percent of pay stops growing there.`;
  const own = `Your own money has a yearly limit too, ${money(t.k401Limit || 0)} for you this year${older(t) ? `, and your plan matches the first ${money(t.k401MatchedLimit)} of it` : ""}.`;
  if (!known) return { say: rule + " There's also a yearly limit on what you put in yourself.", chips: ["How much can I put in my 401(k)?", "What is an employer match?"], face: "numbers" };
  if (t.planType === "simple") return { say: `A SIMPLE IRA match counts all of your pay, with no limit on it. ${own}`, chips: ["Am I getting my full match?"], face: "numbers" };
  const mine = by === "own" ? `${own} That one stops your match first, at ${money(t.k401MaxMatch)}.` : by === "pay" ? `Yours is ${C.matchText(p)}. ${pct(top(p), 1)} of ${money(t.compLimit)} is ${money(t.compLimit * top(p) / 100)}, so your match stops at ${money(t.k401MaxMatch)} however much you put in.` : by === "cap" ? `Yours stops sooner, at your plan's own cap of ${money(t.k401MaxMatch)} a year.` : `Your pay is under that, so your match can reach its full ${money(t.k401MaxMatch)} a year.`;
  return { say: `${rule} ${mine}`, more: [by === "own" ? "" : own], chips: ["Am I getting my full match?", `Why is it ${pct(t.k401FullMatchPct, 1)}?`], face: "numbers" };
}

/* "Does my employer match catch-up money?" The plan decides, so it's the plan's own word or a question for HR. */
function catchUp(c) {
  const rule = c.m.p.k401MatchCatchUp, { tax: t } = c.m, plan = reportedPlan(c.s.planId), from = plan && plan.catchUp === rule ? ` That's from its ${plan.checked}.` : "", set = (v) => ({ apply: { "profile.k401MatchCatchUp": v }, label: "Catch-up match" }), what = "Catch-up money is the extra you can put in from age 50.";
  return rule === "yes" || rule === "no" ? { say: `${rule === "yes" ? "Yes, it does." : "No, it doesn't."}${from} ${what}`, chips: ["Am I getting my full match?", "What are the limits?"], face: "numbers" }
    : { say: `That's up to your plan. ${what} Some plans match it and some don't, and your plan summary says which.`, more: t.k401CatchUp > 0 ? [] : ["It won't matter for your match until the year you turn 50."], acts: t.k401CatchUp > 0 ? [["Mine does", set("yes")], ["Mine doesn't", set("no")]] : [], chips: ["Am I getting my full match?"], face: "numbers" };
}
/* "Do I lose match if I max out early?", "What is a true-up?" */
function timing(c) {
  const known = !missing(c.s, "taxes").length && c.m.tax.k401MaxMatch > 0, f = known && facts(c), plan = reportedPlan(c.s.planId), up = plan && plan.trueUp === "yes";
  return { say: `Some plans work the match out on each paycheck, and some on the whole year. With the first kind, the match ends early if you reach your yearly limit early. A true-up is a payment after the year ends that makes up for that.${up ? ` ${plan.name} has one, so you don't lose anything.` : ""}`,
    rows: f && f.check != null ? [row(`${YEAR}, at ${pct(f.put, 1)}`, money(f.full), "good"), row(`${PAYCHECK}, at ${pct(f.put, 1)}`, "About " + money(f.check), "bad")] : [], more: up ? [] : [ASK_HR], acts: [f && f.check != null && tryPct(sure(f))], chips: ["Am I getting my full match?", "What if I max my 401(k)?"], face: "numbers" };
}

const OPEN = "^(?:(?:so|but|and|ok|okay|wait|hmm|no|then|well|yes|yeah|right)[ ,.]+)*", re = (x) => new RegExp(OPEN + x);
const FULL = /\b(full|whole|entire|max|maximum|complete|all (of )?(the|my))\b.{0,16}\bmatch\b/, RATE = /\bmatch(es|ing)? (is |was |of )?(up to|on the|on|of) /, IF_PUT = /\bif (i|we) (put|contribute|contributed|save|saved|go|went|do|did)\b/, ELSE = /\b(if|retire\w*|salary|spend\w*|raise|debts?|loan|ira|roth|hsa|returns?|fees?|partner|wife|husband|spouse|bonds?|stocks?|inflation|tax\w*|odds|house|rent|vest\w*)\b/;
const MISSED = /\b(not|never|n't|don't|aren't|isn't|ain't)\b.{0,24}\b(get|getting|receiv\w*|earning|taking|maxing|have|having)\b.{0,24}\b(full|all|whole|everything|max|maximum|entire|most|rest)\b|\b(missing|losing|leaving|giving up|shorted|short)\b/;
const TABLE = /\b(leav(e|ing)|left)\b.{0,20}\bon the table\b|\bmissing (out on )?free money\b/;
const GETTING = /^(am i|i'?m|i am|are we|we'?re) (really |actually |still )?getting (it all|all|everything|(the|my) (full|whole|entire|max))/;
/* Questions about the match itself, and the ones that only make sense after an answer about it. */
export function matchTalk(c) {
  const { t: typed, last } = c, t = typed.replace(IF_PUT, ""), after = !!last && last.topic === "match", named = /\bmatch(ed|es|ing)?\b/.test(t), plain = (r) => (/\b(why|how come)\b/.test(t) ? { ...r, say: r.say.replace(/^Yes[,.] (.)/, (x, a) => a.toUpperCase()) } : r), as = (r) => r && { topic: "match", ...r };
  if (/\brisk\b|\btarget (mix|date)\b/.test(t) && !/\b(401k|employer|company)('?s)? match|\bmatch from\b/.test(t)) return null;   // "does my mix match my risk level"
  if ((/\btrue.?ups?\b/.test(t) && !/^(what('?s| is| are)|define)\b/.test(t)) || (named && !c.a.length && /\b(each|every|per) (pay ?check|pay ?day|pay period)\b|\b(max\w*|hit|reach|fill|limit)\b.{0,30}\bearly\b|\bfront.?load/.test(t))) return as(timing(c));
  if (named && /\bcatch.?up\b/.test(t) && !c.a.length) return as(catchUp(c));
  if (TABLE.test(t) && !c.a.length && !missing(c.s, "taxes").length && c.m.tax.k401MaxMatch > 0) return as(fullMatch(c, c.m.tax.matchGap <= 1));
  if ((!after && !named) || t.split(" ").length > 40) return null;
  if (named && (/\b(is|are) there (a |an |any )?(yearly |annual |upper )?(limits?|cap|max(imum)?)\b/.test(t) || /\b(why|how come)\b.{0,30}\b(limited|capped)\b/.test(t) || (/\b(limit(s|ed)?|cap(s|ped)?|max(es|imum)?|tops? out|cut ?off|ceiling|stops?)\b/.test(t) && /\b(salary|pay|income|earn(ings)?|compensation|wages?)\b/.test(t))) && c.a.every((x) => x.v === c.m.tax.compLimit) && (asking(t) || re("there(?:'s| is)\\b").test(t))) return as(plain(limits(c)));
  if (missing(c.s, "taxes").length || !(c.m.tax.k401MaxMatch > 0)) return null;
  const said = c.a.find((x) => x.pct) || (after && c.a.find((x) => !x.money && x.v <= 100)), q = said && c.a.length === 1 ? said.v : null, f = c.m.tax, p = c.m.p, short = t.split(" ").length <= 12;
  if (q != null && short && !ELSE.test(t) && (after || /\bmatch|\b401k|\benough\b/.test(t)) && re("(why|how come|how did you get|how do you get|how is it|where (does|did|do)|what'?s|what is)\\b").test(t) && !/\bnot\b|n't\b/.test(t) && [f.k401FullMatchPct, num(p.k401DeferralPct), sure(facts(c))].some((x) => near(x, q))) return as(whyPct(c, q));
  if (after && !c.a.length && re("(why|how come)( is (it|that)| that| so| though)?[ ?!.]*$").test(t)) return as(whyPct(c, null));
  if (q != null && !ELSE.test(t) && !RATE.test(t) && FULL.test(t) && !/\b(set|change|make|use)\b/.test(t)) return as(plain(atPct(c, q)));
  if (q != null && after && short && !ELSE.test(t) && !RATE.test(t) && (re("(would|should|is|isn't|wouldn't|shouldn't|aren't|does|doesn't|do|don't|why|how come|i thought)\\b").test(t)) && (!/\b(put|contribute|save|go|raise|change|set|try|what if)\b/.test(t) || /\b(need|have) to\b/.test(t))) return as(plain(atPct(c, q)));
  if (!c.a.length && !ELSE.test(t) && (after ? short && MISSED.test(t) : /\bmatch\b/.test(t) && re("(i'?m|i am|we'?re|we are) (not|missing|losing|leaving)\\b").test(t))) return as(fullMatch(c, true));
  if (after && !c.a.length && GETTING.test(t.replace(new RegExp(OPEN), ""))) return as(fullMatch(c));
  return null;
}
