/* Quick sums: plain arithmetic, a percent of something, a loan's payment, hourly pay as a salary, what regular saving grows to,
   and how long or how much a month a target takes. None of them change a saved number.
   Growth uses the plan's own yearly rate after inflation unless a rate was typed. */
import { num, money, short, pct, plural, months } from "../core/engine.js";
import { missing } from "../core/fields.js";
import { begun, cashFlow, reaches } from "../core/extras.js";

/* 350 * 12, 5k x 12, (90000 - 16100) / 12. Returns a number, or null when it isn't a sum. */
export function work(t) {
  const text = t.replace(/^(what'?s|what is|how much is|calculate|calc|work out)\s+/, "").replace(/[=?\s]+$/, "").replace(/\bdivided by\b|÷|\bover\b/g, "/").replace(/\b(times|multiplied by)\b|×|(?<=\d\s?)x(?=\s?\d)/g, "*").replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-").replace(/\$/g, "").replace(/(\d)\s*(k|m)\b/g, (_, d, u) => d + (u === "k" ? "*1000" : "*1000000"));
  if (!/^[\d\s.+\-*/()]+$/.test(text) || !/\d\s*[+\-*/]\s*\(*\s*\d/.test(text) || /^\d+\/\d+(\/\d+)?$/.test(text)) return null;   // 50/30/20 and 12/25 aren't sums
  let i = 0; const s = text.replace(/\s+/g, "");
  const part = () => { if (s[i] === "(") { i++; const v = add(); if (s[i++] !== ")") throw 0; return v; } if (s[i] === "-") { i++; return -part(); } const m = s.slice(i).match(/^\d+(\.\d+)?|^\.\d+/); if (!m) throw 0; i += m[0].length; return Number(m[0]); };
  const mul = () => { let v = part(); while (s[i] === "*" || s[i] === "/") { const o = s[i++], w = part(); v = o === "*" ? v * w : v / w; } return v; };
  const add = () => { let v = mul(); while (s[i] === "+" || s[i] === "-") { const o = s[i++], w = mul(); v = o === "+" ? v + w : v - w; } return v; };
  try { const v = add(); return i === s.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
const tidyNum = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
/* What saving a month at a time, and a sum at the start, grow to. */
const grow = (first, monthly, years, rate) => { const n = Math.round(years * 12), i = Math.pow(1 + rate / 100, 1 / 12) - 1; return first * Math.pow(1 + i, n) + (i ? monthly * (Math.pow(1 + i, n) - 1) / i : monthly * n); };

/* A loan that isn't in the numbers yet: its payment from the length, or its length from the payment. A statement that adds one goes past this. */
const HOUSE = /\b(mortgage|house|home|condo)\b/, RATE = 6.5;       // the same stand-in mortgage rate the house question uses
function loan(c) {
  const { t } = c, asks = /\b(how (much|long|many)|what('?s| is| are| would| will)|monthly payment|calculate)\b|^(a )?(mortgage|loan) (on|payment)/.test(t), kind = /\b(loan|mortgage|house|home|condo|car|truck|pay(ing)? (it |that )?off|debt|card)\b/.test(t);
  const sum = c.a.filter((x) => !x.pct && x.v >= 1000).sort((a, b) => b.v - a.v)[0], typed = (c.a.find((x) => x.pct && x.v < 40) || {}).v;
  if (!asks || !kind || !sum || /\b(afford|save|saving|extra|down payment|invest|worth|grow|match|tax|tuition|rent|salary|income|earn|make)\b|\bif i (buy|get|take)/.test(t)) return null;
  const house = HOUSE.test(t), rate = typed != null ? typed : house ? RATE : null, i = (rate || 0) / 1200;
  const each = c.a.filter((x) => !x.pct && x !== sum && x.v >= 10 && x.v < sum.v / 3 && !/^\s*\$?[\d.]+k?\s*-?(year|yr|month)/.test(t.slice(x.at))).sort((a, b) => b.v - a.v)[0];
  if (/\b(my|our)\b/.test(t) && typed == null) return null;
  if (rate == null) return { say: `Tell me the rate too, like "what's the payment on a ${money(sum.v)} loan at 7%?", and I'll work it out.`, topic: "loan", face: "calm" };
  if (each && /\b(paying|pay|payment|payments|at)\b/.test(t)) {
    if (each.v <= sum.v * i) return { say: `${money(each.v)} a month never clears it, because the interest alone is ${money(sum.v * i)}.`, topic: "loan", face: "watch" };
    const n = i ? -Math.log(1 - sum.v * i / each.v) / Math.log(1 + i) : sum.v / each.v;
    return { say: `About ${months(Math.ceil(n))}. You'd pay ${money(Math.max(0, each.v * n - sum.v))} in interest on the way.`, rows: [{ label: "Borrowed", value: money(sum.v) }, { label: `Paid at ${money(each.v)} a month`, value: money(each.v * n) }], topic: "loan", face: "numbers" };
  }
  const said = num((t.match(/(\d+)[ -]?(?:years?|yrs?)\b/) || [])[1]), price = house && !/\b(mortgage|loan)\b/.test(t), years = said || (house ? 30 : 5), owed = price ? sum.v * 0.8 : sum.v, n = years * 12, pay = i ? owed * i / (1 - Math.pow(1 + i, -n)) : owed / n, extra = price ? sum.v * 0.015 / 12 : 0;
  return { say: price ? `About ${money(pay + extra)} a month with 20% down. That's ${money(pay)} for the loan at ${pct(rate, 2)} over ${years} years, and about ${money(extra)} for property tax and insurance.` : `${money(pay)} a month, at ${pct(rate, 2)} over ${years} years. You'd pay ${money(pay * n - owed)} in interest by the end.`, rows: [{ label: "Borrowed", value: money(owed) }, { label: "Interest", value: money(pay * n - owed) }],
    more: [typed == null && `${pct(RATE, 1)} is a stand-in, so put in the rate you've been offered.`, !said && `I used ${years} years. Say another length and I'll redo it.`, price && "Property tax and insurance are counted at 1.5% of the price a year, and they vary a lot by place."].filter(Boolean), topic: "loan", chips: house ? ["How much house can I afford?", "15 or 30 year mortgage?"] : ["Can I afford a $30k car?", "How much car can I afford?"], face: "numbers" };
}

export function sums(c, dueDate) {
  const { t, m, s } = c, p = m.p;
  const v = work(t);
  if (v != null) return { say: `${tidyNum(v)}.`, topic: "sum", face: "numbers" };

  const borrowed = loan(c); if (borrowed) return borrowed;
  // $25 an hour as a salary, and back. "I make $25 an hour" is news about pay, so it goes past this.
  const plain = c.a.find((x) => !x.pct), hourly = /\b(an|per|by the) hour\b|\bhourly\b|\/ ?hr\b/.test(t);
  if (plain && hourly && !/\b(i|we) (make|earn|get)|\bif\b|\bmy\b/.test(t)) {
    if (plain.v < 1000) return { say: `${money(plain.v * 2080)} a year before tax, at 40 hours a week.`, topic: "hourly", chips: [`What if I make ${money(plain.v * 2080)}?`], face: "numbers" };
    return { say: `$${(plain.v / 2080).toFixed(2)} an hour before tax, at 40 hours a week.`, topic: "hourly", chips: [`What if I make ${money(plain.v)}?`], face: "numbers" };
  }
  const ways = t.match(/\b(?:split|divide)\b.*?\b(?:(\d+|two|three|four|five|six) ways|(?:between|among|by) (\d+|two|three|four|five|six))\b/);
  if (ways && plain) { const w = ways[1] || ways[2], n = { two: 2, three: 3, four: 4, five: 5, six: 6 }[w] || num(w); if (n > 1) return { say: `$${tidyNum(Math.round(plain.v / n * 100) / 100)} each.`, topic: "split", face: "numbers" }; }

  const years = (t.match(/(\d+(?:\.\d+)?) ?(?:years?|yrs?)\b/) || [])[1], typed = c.a.find((x) => x.pct), rate = typed && typed.v <= 15 ? typed.v : m.goal.realReturnPct, sum = c.a.filter((x) => !x.pct && !(years && x.v === num(years) && !x.money));
  const at = typed && typed.v <= 15 ? `At ${pct(typed.v, 1)} a year` : `At your plan's ${pct(rate, 1)} a year after inflation`;

  // 15% of my salary, 20% of 85000
  let x = t.match(/(\d+(?:\.\d+)?)% of (?:my |our )?(.+?)[ ?.!]*$/);
  if (x && !/\b(first|next|match|people|households|americans|markets?|portfolio|mix)\b/.test(t) && !/\b(if|put|invest|save|contribute|raise|cut|spend|set|change|increase)\b/.test(t)) {
    const what = x[2], amount = c.a.find((y) => !y.pct && y.v !== num(x[1])), base = /take.?home|after.?tax|net pay/.test(what) ? ["your take-home pay", m.tax.estTakeHomeAnnual, "taxes"] : /salary|income|pay\b|gross|wage/.test(what) ? ["your salary", num(p.income), "taxes"] : /net worth/.test(what) ? ["your net worth", m.totals.netWorth] : /investments?|portfolio|savings/.test(what) ? ["your investments", m.totals.totalInvestments] : amount ? [amount.v >= 1000 ? money(amount.v) : tidyNum(amount.v), amount.v] : null;
    if (base && base[1] > 0 && !(base[2] && missing(s, base[2]).length)) { const r = base[1] * num(x[1]) / 100, own = /^your/.test(base[0]); return { say: `${r >= 100 || own ? money(r) : tidyNum(r)}. That's ${pct(num(x[1]), 2)} of ${base[0]}${own ? ` of ${money(base[1])}` : ""}${/salary|pay/.test(base[0]) ? `, or ${money(r / 12)} a month` : ""}.`, topic: "percent", face: "numbers" }; }
  }
  // How long to double my money
  if (/\bdoubl(e|ing)\b|rule of 72/.test(t) && !/down|bill/.test(t)) return { say: `${at}, about ${Math.round(Math.log(2) / Math.log(1 + rate / 100))} years. The quick way to work it out is 72 divided by the yearly rate.`, topic: "double", chips: ["What will $10,000 be worth in 20 years?"], face: "numbers" };
  // $100 a month for 20 years, 10k in 20 years
  const regular = /\b(a|per|each|every) (month|week|year|day|paycheck)\b|\b(monthly|weekly|yearly|annually)\b/.exec(t), asks = /\b(grow|worth|become|turn into|be in|for|over|in|after)\b/.test(t) && !/\b(debt|loan|mortgage|owe|retire|car|house)\b/.test(t);
  if (years && sum.length && asks && (regular || /\b(grow|worth|become|turn into|invest|have|get)\b/.test(t)) && !/\bsave \$?[\d.]+k? (in|by)\b|spend/.test(t)) {
    const per = regular && ({ week: 52 / 12, year: 1 / 12, day: 365 / 12, paycheck: num(p.payPeriods || 26) / 12 }[regular[2]] || { weekly: 52 / 12, yearly: 1 / 12, annually: 1 / 12 }[regular[3]] || 1), a = sum[0].v, start = regular ? (sum[1] ? sum[1].v : 0) : a, each = regular ? a * per : 0, n = num(years), end = grow(start, each, n, rate), put = start + each * 12 * n;
    return { say: `${at}, ${regular ? `${money(a)} ${regular[0]}` : money(a)} for ${plural(n, "year")} comes to about ${money(end)}${typed ? "" : " in today's dollars"}.`, rows: [{ label: "You put in", value: money(put) }, { label: "Growth", value: money(end - put), tone: "good" }], more: ["Markets don't rise in a straight line, so the real figure could be well above or below this."], chips: ["How long to double my money?", ...(regular && c.s.profile ? [`What if I invest ${money(a * per)} more a month?`] : [])], topic: "growth", face: "numbers" };
  }
  // How much a month to save 12000 by December
  if (sum.length && /\bsave|\bset aside|\bput away|\bhave\b/.test(t) && dueDate(t)) {
    const due = dueDate(t).split("-").map(Number), now = new Date(), n = Math.max(1, (due[0] - now.getFullYear()) * 12 + due[1] - 1 - now.getMonth()), a = sum.sort((q, w) => w.v - q.v)[0].v;
    if (a >= 100 && /how much|how long|what (do|would|will)|\bi (want|need|have) to save|can i save|\bsave \$?[\d.]+/.test(t) && !/\bfor (a |an |the |my |our )?(?!\d)[a-z]{3,}/.test(t)) {
      const f = missing(s, "cash").length ? null : cashFlow(m).free, when = new Date(due[0], due[1] - 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      return { say: `${money(a / n)} a month for ${plural(n, "month")}, to have ${money(a)} by ${when}.${f == null ? "" : f >= a / n ? ` You have about ${money(f)} a month free, so it fits.` : f > 0 ? ` You have about ${money(f)} a month free, so it needs more time or a smaller target.` : " Nothing is free in your month right now, so something else has to give."}`, acts: [["Add it to my goals", { apply: { goals: s.goals.concat({ id: "g_" + Math.random().toString(36).slice(2, 8), label: "Savings", amount: Math.round(a), saved: 0, due: dueDate(t) }) }, label: "Add a goal" }]], topic: "permonth", face: "numbers" };
    }
  }
  // How long to save 20k, or until I have 100k
  if (sum.length && /how long|when will i (have|hit|reach|get)|how many (months|years)/.test(t) && !/\b(retire|debt|owe|last|loan|mortgage|pay off)\b/.test(t)) {
    const a = sum[0].v; if (a < 100) return null;
    if (/\bsave\b/.test(t) || a < 50000) { if (missing(s, "cash").length) return null; const f = cashFlow(m).free; return { say: f > 0 ? `About ${months(Math.ceil(a / f))}, if you put away all of the ${money(f)} a month you have free.` : "Nothing is free in your month right now, so it wouldn't get there without a change.", topic: "howlong", chips: ["How can I save more each month?"], face: f > 0 ? "numbers" : "watch" }; }
    const have = m.totals.totalInvestments, hit = missing(s, "retirement").length ? 0 : reaches(m, a);
    return { say: have >= a ? `You're past it. You have ${money(have)} invested today.` : hit ? `Around age ${hit}, which is ${plural(hit - num(p.age), "year")} from now, ${begun(m) ? "in the middle result, in" : "on an average path in"} today's dollars.` : begun(m) ? `Not in the middle result, after what you take out. You have about ${short(have)} now.` : `Not before you retire at ${m.goal.retireAge} at today's saving. You're heading for about ${short(m.goal.projected)}.`, topic: "future", chips: ["What if I invest $250 more a month?", "How much do I need to retire?"], face: have >= a ? "cool" : hit ? "happy" : "watch" };
  }
  return null;
}
