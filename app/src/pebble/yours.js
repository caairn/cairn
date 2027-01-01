/* Questions about what someone has entered ("how old am I", "what am I doing well") and about using Cairn itself
   ("how do I add my 401(k)"). Same shape as money.js. */
import { model, num, money, pct, oddsPct, plural, months, patched } from "../core/engine.js";
import { missing, retired, FIELDS, optionLabel } from "../core/fields.js";
import { checklist } from "../core/plan.js";
import { begun, cashFlow } from "../core/extras.js";
import { fitOf } from "../core/fit.js";
import { nextAsk } from "../core/ask.js";
import { marksFor, changesSince } from "../core/changes.js";
import { outcome, isDue, canCheck, nextDay, dayOf, list as checkins } from "../core/checkin.js";
import { isDesktop } from "../core/desktop.js";
import { TOPIC, need, row, list, lower, word, suggest, good } from "./answers.js";
import { insight } from "./talk.js";
import { fieldIn, stateName, asking } from "./language.js";

export const YOURS = [], on = (id, re, ask, run) => YOURS.push({ id, re, ask, run });
const blank = (c, page) => missing(c.s, page).length > 0, told = (c, k) => !c.s.answered || !!c.s.answered["profile." + k];
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/* ---------- Looking things over ---------- */
/* What's in good shape and what isn't: [name, the figure, is it good]. Only what can be worked out is listed. */
function review(c) {
  const { m, s } = c, p = m.p, t = m.tax, out = [], put = (ok, name, value, ask) => out.push({ ok, name, value, ask });
  if (!blank(c, "retirement")) put(m.mc.successRatePct >= 80, "Odds your money lasts", oddsPct(m.mc.successRatePct), m.mc.successRatePct >= 80 ? "When could I retire?" : "How do I get to 80%?");
  if (t.k401MaxMatch > 0) put(t.matchGap <= 1, "Employer match", t.matchGap > 1 ? `${money(t.matchGap)} a year not taken` : "All of it", "Am I getting my full match?");
  if (!blank(c, "cash")) { put(m.liq.cashGap <= 0, "Emergency fund", `${m.liq.runwayMonths.toFixed(1)} of ${m.liq.targetMonths} months`, "How long would my cash last?"); if (!retired(s)) put(m.totals.monthlySurplus >= 0, "Left over each month", money(m.totals.monthlySurplus), "How can I save more each month?"); }
  const hi = s.debts.filter((d) => num(d.balance) > 0 && num(d.apr) > 7).sort((a, b) => num(b.apr) - num(a.apr)); put(!hi.length, "Debt above 7%", hi.length ? money(hi.reduce((x, d) => x + num(d.balance), 0)) : "None", hi.length ? "Which debt should I pay first?" : "");
  if (!retired(s) && !blank(c, "taxes") && !blank(c, "retirement")) put(m.totals.retireRatePct >= 15, "Pay going to retirement", pct(m.totals.retireRatePct), "How much should I put in my 401(k)?");
  if (m.totals.totalInvestments > 0 && told(c, "feePct")) put(m.fee.pct <= 0.2, "Average fund fee", pct(m.fee.pct, 2), "What are fees costing me?");
  const f = fitOf(s); if (f.known) put(f.side === "close", "Mix of stocks and bonds", `${f.stocks}% ${f.what}, aiming for ${f.target}%`, "Is my mix right?");
  return out;
}
const lines = (all) => all.map((x) => row(x.name, x.value, x.ok ? "good" : "bad")), few = (c) => (blank(c, "retirement") && blank(c, "cash") ? need(c, blank(c, "cash") ? "cash" : "retirement", "review") : null);
on("well", /\b(what am i|am i) (doing|getting) (well|right|good)|\bwhat('?s| is) (going|working) (well|right)?\b.{0,12}$|\bstrengths?\b|\bwhat have i got right\b/, "What am I doing well?", (c) => {
  if (/\bam i doing\b.*(well|good)/.test(c.t) && !/what/.test(c.t)) return null;
  const wait = few(c); if (wait) return wait;
  const ok = review(c).filter((x) => x.ok);
  return { say: ok.length ? `${cap(plural(ok.length, "thing"))} in good shape. Keep doing what you're doing on these.` : "Nothing is fully there yet, and most people start that way. The first one to fix is quick.", rows: lines(ok), chips: ["What am I doing wrong?", "What's the one thing I should do?"], face: ok.length > 2 ? "cool" : ok.length ? "happy" : "kind" };
});
on("wrong2", /\bwhat am i (doing|getting) wrong\b|\bweak(ness|nesses| spots?| points?)\b|\bmistakes?\b|\bwhat (needs|should i) (fix|work|improve|change)\w*\b|\bwhere am i (behind|falling short|weak)\b|\bproblems? with my (plan|finances|money)\b/, "What am I doing wrong?", (c) => {
  const wait = few(c); if (wait) return wait;
  const bad = review(c).filter((x) => !x.ok);
  return { say: bad.length ? `${bad.length === 1 ? "Just one thing stands out." : `These ${bad.length} have room.`} ${checklist(c.s).now[0] ? `I'd start with "${lower(checklist(c.s).now[0].title)}".` : ""}`.trim() : "Nothing that I can see. Keep your balances up to date and I'll tell you if that changes.", rows: lines(bad), chips: bad.map((x) => x.ask).filter(Boolean).slice(0, 3), face: bad.length ? "watch" : "cool" };
});
on("problem", /\bbiggest (problem|risk|issue|weakness|worry|threat|mistake)\b|\bwhat should i (worry|be worried|be concerned) about\b|\bwhat could go wrong\b/, "What's my biggest problem?", (c) => {
  const wait = few(c); if (wait) return wait;
  const bad = review(c).filter((x) => !x.ok), rank = ["Left over each month", "Debt above 7%", "Employer match", "Emergency fund", "Odds your money lasts"], top = bad.filter((x) => x.name !== "Left over each month" || c.m.totals.monthlySurplus < 0).sort((a, b) => (rank.indexOf(a.name) + 9) % 9 - (rank.indexOf(b.name) + 9) % 9)[0];
  if (!top) return { say: "Nothing here is a real problem. The biggest risk left is a bad stretch in the markets " + (begun(c.m) ? "in the next few years." : "right when you retire."), chips: ["What if there's a crash when I retire?", "What if the market crashes?"], face: "cool" };
  const text = { "Left over each month": `You spend ${money(-c.m.totals.monthlySurplus)} a month more than you bring home. Everything else depends on fixing that.`, "Debt above 7%": `The ${top.value} you owe at more than 7%. It grows faster than your savings are likely to.`, "Employer match": `You're leaving ${money(c.m.tax.matchGap)} a year of your employer's money behind. It's the easiest one to fix.`, "Emergency fund": `Cash. You have ${months(c.m.liq.runwayMonths)} of essentials, and one bad month could turn into new debt.`, "Odds your money lasts": `Your plan lasts in ${top.value} of simulated markets, and 80% is a better place to be.` }[top.name] || `${top.name}: ${lower(top.value)}.`;
  return { say: text, chips: [top.ask, "What's the one thing I should do?"].filter(Boolean), face: "watch" };
});
on("grade", /\b(rate|grade|score|judge|roast) (my|me)\b|\bgive me a (grade|score|rating)\b|\bout of (10|ten|100)\b|\bfinancial health\b|\bhow healthy\b/, "Rate my finances", (c) => {
  if (/\b(401k|403b|plan)\b/.test(c.t) && !/finances|money/.test(c.t)) return null;
  const wait = few(c); if (wait) return wait;
  const all = review(c), ok = all.filter((x) => x.ok).length;
  return { say: `${ok} of ${all.length} things I check are in good shape.${/roast/.test(c.t) ? " I'd roast you, but I'm a stone, and we only get warm." : " One letter would hide too much, so here's all of it."}`, rows: lines(all), chips: ["What's the one thing I should do?", "How do I compare to other people?"], face: ok >= all.length - 1 ? "cool" : ok * 2 >= all.length ? "happy" : "watch" };
});
on("onething", /\b(one|single|most important|biggest|first) (most important )?(thing|step|move|change)\b.{0,24}\b(do|should|now|today|can|make|focus)|\bonly do one thing\b|\bmost important (thing|step)\b/, "What's the one thing I should do?", (c) => {
  const i = checklist(c.s).now[0]; if (!i) return TOPIC.next.run(c);
  return { say: `${i.title}.${i.impact ? ` ${i.impact}.` : ""}`, acts: [["Show me how", { ask: "Tell me about: " + i.title }]], chips: ["Why that order?", "What should I do next?"], face: "happy" };
});
on("motivate", /\bmotivat|\bencourag|\binspire me\b|\bpep talk\b|\bkeep me going\b|\bis it worth it\b|\bwhat'?s the point\b/, "Motivate me", (c) => {
  const g = good(c), done = checklist(c.s).done.length, i = checklist(c.s).now[0], all = [done > 0 && `you've finished ${plural(done, "step")}`, ...g].filter(Boolean);
  return { say: `${all.length ? `${cap(list(all.slice(0, 3)))}.` : "You opened this and asked, which most people put off."}${i ? ` The next stone is "${lower(i.title)}".` : ""}`, acts: i ? [["Show me how", { ask: "Tell me about: " + i.title }]] : [], chips: ["What am I doing well?", "Tell me something about my numbers"], face: "happy" };
});
on("insight", /\b(surprise me|fun fact|something (interesting|cool|fun|else|new|i don'?t know)|interesting fact|tell me a fact|random fact|teach me something)\b|\bsomething about my (numbers|money)\b/, "Tell me something about my numbers", (c) => insight(c));
on("summary", /\bsummar(y|ize|ise)\b|\b(sum|size) (it|me|everything|things) up\b|\boverview of my\b|\bmy finances (in short|at a glance)\b/, "Summarize my finances", (c) => TOPIC.status.run(c));
on("plan", /^(so )?(what('?s| is)|show me|tell me|describe) my (current |retirement )?plan[ ?.!]*$/, "What's my plan?", (c) => {
  if (blank(c, "retirement")) return need(c, "retirement", "plan");
  const p = c.m.p, l = checklist(c.s).now[0];
  if (begun(c.m)) return { say: `You've stopped working. Live on ${money(p.goalAnnualSpend)} a year${num(p.age) < num(p.ssClaimAge) ? `, and claim Social Security at ${p.ssClaimAge}` : ", with Social Security covering part of it"}. It lasts in ${oddsPct(c.m.mc.successRatePct)} of simulated markets. ${word(c.m.mc.successRatePct)}`, rows: [row("From savings this year", money(c.m.goal.netSpendFromPortfolio)), l ? { label: "Next step", sub: l.title, value: "" } : null].filter(Boolean), levers: ["goalAnnualSpend"], chips: ["What should I do next?", "How much can I spend?"], face: c.m.mc.successRatePct >= 80 ? "cool" : "numbers" };
  return { say: `Stop working at ${p.retireAge}, live on ${money(p.goalAnnualSpend)} a year, and claim Social Security at ${p.ssClaimAge}. It lasts in ${oddsPct(c.m.mc.successRatePct)} of simulated markets. ${word(c.m.mc.successRatePct)}`, rows: [row("Going into accounts a year", money(c.m.totals.totalAnnualSaved)), row(`Expected at ${p.retireAge}`, money(c.m.goal.projected)), l ? { label: "Next step", sub: l.title, value: "" } : null].filter(Boolean), levers: ["retireAge", "goalAnnualSpend"], chips: ["What should I do next?", "When could I retire?"], face: c.m.mc.successRatePct >= 80 ? "cool" : "numbers" };
});

/* ---------- What you've entered ---------- */
on("myjob", /^(?:hi,? |hey,? )?(?:i'?m|i am|we'?re|i work as) (?:a |an |in (?:the )?)?(?:\w+ )?(teacher|professor|nurse|doctor|firefighter|police officer|cop|social worker|librarian|military|army|navy|air force|marines?|coast guard|soldier|veteran|federal employee|fed|government (?:worker|employee)|state employee|city employee)s?\b/, "I'm a teacher", (c) => {
  const j = c.t.match(/teacher|professor|nurse|doctor|firefighter|police|cop|social worker|librarian|military|army|navy|air force|marine|coast guard|soldier|veteran|federal|fed\b|government|state|city/)[0], fed = /military|army|navy|air force|marine|coast|soldier|federal|fed/.test(j), vet = j === "veteran";
  return { say: vet ? "Good to know. A pension or VA pay changes how much you need to save, so tell me if you get either one. VA disability pay isn't taxed." : fed ? "Then your plan is the TSP, and its fees are some of the lowest anywhere. Tell me what you put in, and whether you'll have a pension." : "Then you may have a 403(b) or a 457(b) in place of a 401(k), and possibly a pension. A pension changes how much you need to save, so tell me if you have one.", fields: vet ? ["pensionMonthly"] : ["planType", "k401DeferralPct", "pensionMonthly"], more: vet ? [] : ["Public service jobs can also count toward student loan forgiveness after 120 payments."], chips: vet ? ["How am I doing?"] : [fed ? "What is a TSP?" : "What is a 403(b)?", "What about student loan forgiveness?"], face: "happy" };
});
on("nosavings", /\b(i|we) (have|got) (no|zero|\$?0|nothing in|barely any|hardly any) (savings|money saved|saved)\b|\bnothing saved\b|\bdon'?t have (any|a dime in|much) (savings|saved)\b|\bstart(ing)? from (zero|nothing|scratch)\b/, "I have no savings", (c) => {
  const cash = num(c.m.p.cash), ess = num(c.m.p.essentialMonthly);
  return { say: `That's where a lot of people start. Open a savings account apart from your checking, and have a small amount move the day after payday. ${ess > 0 ? `The first goal is one month of essentials, ${money(ess)}.` : "The first goal is one month of essentials."}`, more: cash > 0 ? [`I have you down for ${money(cash)} in cash, so change it if that's out of date.`] : [], fields: ["cash"], chips: ["What's the one thing I should do?", "Where should I keep my emergency fund?"], face: "kind" };
});
on("whenpaid", /\bwhen (is|do i get|am i getting) (my )?(payday|paid|next (paycheck|payday))\b/, "When is payday?", (c) => ({ say: `I know what you're paid, and not when.${blank(c, "taxes") || !(c.m.tax.estTakeHomeMonthly > 0) ? "" : ` You bring home about ${money(c.m.tax.estTakeHomeMonthly)} a month.`}`, chips: ["How much can I spend each month?"], face: "calm" }));
on("start", /\bdon'?t know where to (start|begin)\b|\bwhere (do|should|would) i even (start|begin)\b|\bno idea where to (start|begin)\b/, "I don't know where to start", (c) => YOURS.find((x) => x.id === "onething").run(c));
on("changed", /\bwhy (is|did|has|was)\b.{0,16}\bnet worth\b|\bnet worth\b.{0,16}\b(go|going|gone|went) (up|down)\b|\bwhat('?s| is| has| have)? (changed|different|new|i change[d]?)\b|\bsince (last time|i was last|my last visit|last (week|month))\b|\bwhat did i (do|change) (last|this|yesterday|today)/, "What changed since last time?", (c) => {
  if (/\btry|trying|staged/.test(c.t)) return null;
  const k = marksFor(c.live)[0], all = k ? changesSince(c.live, k) : [];
  if (!all.length) return { say: k || (c.live.marks || []).length ? "Nothing since your last visit." : "Nothing to compare with yet. I keep a copy each time you come back on a later day, so I can tell you next time.", chips: ["How am I doing?", "What's coming up?"] };
  const show = (x, v) => (x.key === "odds" ? oddsPct(v) : money(v)), date = new Date(k.at).toLocaleDateString("en-US", { month: "long", day: "numeric" }), up = all[0].by > 0;
  return { say: `Since ${date}, your ${lower(all[0].label)} went from ${show(all[0], all[0].from)} to ${show(all[0], all[0].to)}.${all[0].parts[0] ? ` The biggest reason is ${lower(all[0].parts[0].title)}.` : ""}`, rows: all.map((x) => ({ label: x.label, from: show(x, x.from), to: show(x, x.to), better: x.key === "takehome" ? undefined : x.by > 0 })), acts: [["See what moved them", { go: ["overview"] }]], chips: ["How am I doing?"], face: up ? "happy" : "watch" };
});
on("checkin", /\b(monthly )?check.?in\b|\bam i (still )?(ahead or behind|ahead|behind|on pace)( of| on)?( (my|the) (plan|schedule)| schedule)?[ ?.!]*$|\b(ahead of|behind|keep(ing)? up with|stick(ing)? to|kept up with|stuck to) (my|the) plan\b|\bupdate (all )?(of )?my balances\b/, "Am I keeping up with my plan?", (c) => {
  const s = c.live, x = outcome(s), open = ["Check in", { modal: "checkin" }];
  if (!checkins(s).length) return { say: "I need your balances first. Once they're in, check in each month and I'll tell you.", acts: [["Add my balances", { go: ["setup:have"] }]], chips: ["What haven't I told you?"], face: "calm" };
  if (!x) return { say: canCheck(s) ? `Type in what each account says today and I'll compare it with your plan. Your last balances are from ${dayOf(checkins(s)[0].at)}.` : `It's too soon to tell. Check in around ${dayOf(nextDay(s))}, and I'll compare your balances with what your plan expected.`, acts: canCheck(s) ? [open] : [], chips: ["How am I doing?"], face: "calm" };
  const old = isDue(s) ? `On ${dayOf(x.here.at)}: ` : "";
  return { say: `${old}${x.title}. ${x.todo.title}.${old ? " It's time for another check-in." : ""}`, more: [x.todo.text], rows: x.rows.slice(1).map((r) => ({ label: r.label, sub: r.sub, value: (r.v < 0 ? "-" : "+") + money(Math.abs(r.v)) })), acts: [...(old ? [open] : []), ["See the whole check-in", { modal: "checkin:result" }]], chips: ["How am I doing?", "What should I do next?"], face: x.verdict === "behind" || x.rose ? "watch" : x.verdict === "ahead" ? "happy" : "calm" };
});
on("missing", /\bwhat('?s| is| am i| are you| did i| have i)? ?(missing|leaving out|left out|leave out|forget|forgotten|forgetting)\b|\bwhat (haven'?t|have i not|didn'?t) i? ?(told|tell|enter|give|fill)|\bwhat else (do|should|can) (you need|i (add|enter|tell))|\b(anything|something) (missing|else you need)\b|\bdo you need (anything|more)\b/, "What haven't I told you?", (c) => {
  const all = [...new Set(["taxes", "cash", "retirement"].flatMap((k) => missing(c.s, k)))];
  if (all.length) return { say: "These would let me answer nearly everything. Rough numbers are fine.", fields: all.slice(0, 6), chips: ["What can you do?"], face: "calm" };
  const a = nextAsk(c.s), title = a && (typeof a.title === "function" ? a.title(c.s) : a.title), keys = a ? a.fields(c.s, {}) : [];
  return a ? { say: `Nothing you need to add. One thing would sharpen it: ${lower(title || "")}`, fields: keys.slice(0, 5), chips: ["How am I doing?"], face: "calm" } : { say: "Nothing. I have what I need. Keep your balances fresh and it stays right.", chips: ["How am I doing?"], face: "happy" };
});
on("know", /\bwhat (do|did) you know (about me|so far)?\b|\bwhat (have|did) i (told|tell|entered|enter|given) you\b|\bwhat('?s| is) (saved|stored|entered)\b|\bshow me my (numbers|info|data|details|profile)\b|\bwho am i\b/, "What do you know about me?", (c) => {
  const p = c.m.p, t = c.m.totals, rows = [["age", "Age", (v) => v], ["stateCode", "State", stateName], ["filingStatus", "Filing", (v) => optionLabel("filingStatus", v)], ["income", "Salary", money], ["totalMonthly", "Spending a month", money], ["cash", "Cash", money], ["retireAge", begun(c.m) ? "Stopped working at" : "Retire at", (v) => v], ["goalAnnualSpend", "Spending in retirement, a year", money]].filter(([k]) => told(c, k) && (p[k] || p[k] === 0)).map(([k, l, f]) => row(l, String(f(p[k]))));
  if (t.totalInvestments > 0) rows.push(row("Invested", money(t.totalInvestments))); if (t.totalDebt > 0) rows.push(row("Debts", money(t.totalDebt)));
  return { say: rows.length ? `What you've typed in, and nothing else.` : "Nothing yet. Tell me something, like \"I'm 34 and make $80,000\".", rows, acts: [["Edit it", { go: ["setup:you"] }]], chips: ["What haven't I told you?", "Is my data private?"], face: "numbers" };
});
on("myage", /\bhow old am i\b|\bwhat('?s| is) my age\b/, "How old am I?", (c) => (told(c, "age") && num(c.m.p.age) ? { say: `${c.m.p.age}, going by what you entered. I don't know your birthday, so tell me when it changes.`, fields: ["age"], chips: ["How many years until I retire?"], face: "happy" } : { say: "You haven't told me.", fields: ["age"] }));
on("mystate", /\b(what|which) state (do i|am i)\b|\bwhere do i live\b/, "What state do I live in?", (c) => ({ say: c.m.p.stateCode ? `${stateName(c.m.p.stateCode)}, for tax.` : "You haven't told me.", fields: ["stateCode"], chips: ["Which states have no income tax?"] }));
on("myname", /\bwhat('?s| is) my name\b|\bdo you know my name\b/, "What's my name?", (c) => ({ say: c.m.p.name ? `${c.m.p.name}.` : "You haven't told me. Say \"call me\" and your name.", face: "happy" }));
on("callme", /\b(call me|my name is|my name'?s) [a-z]/, "Call me Sam", (c) => {
  const n = (c.raw.match(/\b(?:call me|my name is|my name'?s) ([\p{L}][\p{L}'-]{0,20})/iu) || [])[1]; if (!n || asking(c.t) || /^(back|later|when|if|a|the|crazy|maybe)$/i.test(n)) return null;
  return { say: `Nice to meet you, ${cap(n)}.`, run: [{ apply: { "profile.name": cap(n) }, label: "Name" }], chips: suggest(c.s, c.tab).slice(0, 3), face: "happy" };
});
on("invested", /\bhow much (do i have|have i|is|money do i have|have i got) (invested|saved|in (investments|the market|stocks|my accounts|savings and investments)|put away)\b|\bmy total (investments|savings)\b/, "How much do I have saved?", (c) => {
  const t = c.m.totals; return { say: `${money(t.totalInvestments)} invested${t.cash > 0 ? `, and ${money(t.cash)} in cash` : ""}.`, rows: [["Workplace plans", t.k401], ["IRAs", t.ira], ["HSA", t.hsa], ["Brokerage", t.brokerageVal], ["Cash", t.cash]].filter(([, v]) => v > 0).map(([k, v]) => row(k, money(v))), chips: ["What's my net worth?", "How much should I have saved by now?"], face: "numbers" };
});
on("investing", /\bhow much am i (investing|saving|putting (away|in)|contributing)\b|\bwhat am i (saving|investing|contributing|putting in)\b|\bwhat('?s| is) my (contribution|deferral)( rate| percent\w*)?\b|\bmy savings rate\b/, "How much am I saving?", (c) => {
  if (blank(c, "taxes")) return need(c, "taxes", "investing");
  const t = c.m.tax, x = c.m.totals, p = c.m.p, rows = [[`Your ${t.planName}, ${pct(p.k401DeferralPct, 1)} of pay`, t.k401EmployeeAnnual], ["Employer money", t.k401EmployerMatch + num(t.profitSharing)], ["IRA", t.iraContrib], ["HSA", t.hsaIn], ["Extra investing", num(p.planMonthlyContrib) * 12]].filter(([, v]) => v > 0);
  return { say: `${/contribution|deferral/.test(c.t) ? `You put ${pct(p.k401DeferralPct, 1)} of pay into your ${t.planName}. In all, that's` : "About"} ${money(rows.reduce((a, [, v]) => a + v, 0))} a year with your employer's part, and ${pct(x.retireRatePct)} of your pay goes toward retirement.`, rows: rows.map(([k, v]) => row(k, money(v))), levers: ["k401DeferralPct"], chips: ["How much should I put in my 401(k)?", "Am I getting my full match?"], face: "numbers" };
});
on("employeradds", /\bhow much (does|do|did|is) my (employer|company|work|job|boss)\b.{0,16}\b(put|add|contribut|match|give|pay)/, "How much does my employer put in?", (c) => TOPIC.match.run(c));
on("myspend", /\b(what|how much) (do|am) i (spend|spending)\b(?!.*\bretire)|\bwhat('?s| is) my (monthly )?(spending|budget)\b/, "How much do I spend a month?", (c) => {
  if (/should|can\b/.test(c.t)) return null;
  const wait = need(c, "cash", "myspend"); if (wait) return wait;
  const p = c.m.p; return { say: `${money(p.totalMonthly)} a month, and ${money(p.essentialMonthly)} of that is essentials.`, fields: ["essentialMonthly", "totalMonthly"], chips: ["Where does my money go?", "What if I spend 10% less?"], face: "numbers" };
});
on("single", /^(i'?m|i am|we'?re|we are) (now )?(single|unmarried|married|not married)[ .!]*$/, "I'm married", (c) => {
  const to = /married/.test(c.t) && !/not |un/.test(c.t) ? "mfj" : "single", p = c.m.p; if (p.filingStatus === to || (to === "single" && p.filingStatus === "hoh")) return { say: "Got it. That's how I have you down.", chips: suggest(c.s, c.tab).slice(0, 2), face: "happy" };
  const patch = { "profile.filingStatus": to, ...(to === "mfj" ? { "profile.partnerAge": num(p.partnerAge) || num(p.age) } : {}) }, d = blank(c, "taxes") ? 0 : model(patched(c.s, patch)).tax.estTakeHomeMonthly - c.m.tax.estTakeHomeMonthly;
  return { say: `Saved. I'll work out your taxes as ${to === "mfj" ? "married, filing jointly" : "single"}.${Math.abs(d) >= 1 ? ` That changes your take-home pay by about ${money(Math.abs(d))} a month${to === "mfj" ? ", before your partner's pay" : ""}.` : ""}${to === "mfj" && !num(p.partnerAge) && num(p.age) ? " I used your age for your partner's, so change it if it's different." : ""}`, run: [{ apply: patch, label: "Filing status" }], fields: to === "mfj" ? ["partnerAge", "partnerIncome"] : [], chips: ["Undo", "What are my taxes?"], face: "numbers" };
});

/* ---------- Using Cairn ---------- */
on("bank", /\b(connect|link|sync|log ?in|hook)\b.{0,24}\b(bank|accounts?|card|plaid|fidelity|vanguard|schwab|chase)\b|\bplaid\b/, "Can you connect to my bank?", () => ({ say: "No. Cairn never asks for a bank login, so there's nothing to connect and nothing to leak. You type in your balances, or fill them in from a file you download from Fidelity or Schwab. Once a month is plenty.", acts: [["Add my balances", { go: ["setup:have"] }]], chips: ["Can I import my balances?", "Is my data private?", "What haven't I told you?"], face: "calm" }));
on("file", /\b(import|upload|load|bring in|read|open|use)\b.{0,30}\b(balances?|accounts?|holdings?|positions?|statements?|csv|spreadsheet|fidelity|schwab)\b|\bcsv\b|\b(download|export)\b.{0,24}\b(fidelity|schwab|broker\w*|positions?)\b/, "Can I import my balances?", (c) => {
  if (/\b(backup|save|bank|credit|open an?|new account|savings account)\b/.test(c.t)) return null;
  const now = canCheck(c.live);
  return { say: `Yes, if they're at Fidelity or Schwab. Download your positions there, then pick that file in the monthly check-in, and it fills in your balances.${now ? "" : " That starts with your first check-in, so type them in for now."}`, more: ["This is untested with a real file from either one, so check what it fills in. Cairn reads the file on this computer and doesn't send it anywhere."], acts: [now ? ["Check in", { modal: "checkin" }] : ["Add my balances", { go: ["setup:have"] }]], chips: ["Is my data private?", "Am I keeping up with my plan?"], face: "calm" };
});
const WHERE = [[/\bgoals?\b/, "a goal", ["goals"], "Save $20,000 for a car by June 2029"], [/\b(debts?|loans?|cards?|mortgage)\b/, "a debt", ["setup:debts"], "car loan of 12k at 6%, payment 280"], [/\b(wife|husband|spouse|partner)\b/, "your partner", ["setup:you"], "my wife makes 70k"], [/\b(kids?|child(ren)?|baby|dependents?)\b/, "your kids", ["setup:kids"], "we have 2 kids"], [/\b(401k|403b|457b|tsp|plan|employer)\b/, "your plan at work", ["setup:planType"], "my 401k is worth 150k"], [/\b(house|home|car|vehicle)\b/, "a home or a car", ["setup:have"], "my home value is 400k"], [/\b(ira|hsa|brokerage|account|stocks?|holdings?|savings|cash|529)\b/, "an account", ["setup:have"], "my roth ira is 45k"], [/\bpension\b/, "a pension", ["setup:pensionMonthly"], "my pension is 1,500 a month"]];
on("add", /\bhow (do|can|would) i (add|enter|put in|input|include|set up|create|make|track)\b|\bwhere (do|can) i (add|enter|put|type|find|edit)\b/, "How do I add an account?", (c) => {
  const x = WHERE.find(([re]) => re.test(c.t)); if (!x || /\b(budget|money|invest|save|emergency|withdraw)\b/.test(c.t)) return null;
  const [, what, to, eg] = x, goal = to[0] === "goals";
  return { say: `${goal ? "Open Goals and debts" : "Open Your numbers"} and add ${what} there, or tell me in a line, like "${eg}".`, acts: [[goal ? "Open Goals and debts" : `Add ${what}`, { go: to }]], chips: ["What haven't I told you?"], face: "calm" };
});
on("remove", /\bhow (do|can) i (delete|remove|get rid of|take off|drop)\b.{0,24}\b(goal|debt|loan|card|account|holding|partner|kid|plan)/, "How do I delete a goal?", (c) => { const [name, ...to] = /goal/.test(c.t) ? ["Goals and debts", "goals"] : /holding/.test(c.t) ? ["Accounts", "accounts", "brokerage"] : ["Your numbers", /debt|loan|card/.test(c.t) ? "setup:debts" : /account/.test(c.t) ? "setup:have" : "setup:you"]; return /partner|kid|plan/.test(c.t) ? { say: `Open ${name} and change the answer there. You can undo it right after.`, acts: [[`Open ${name}`, { go: /plan/.test(c.t) ? ["setup:planType"] : /kid/.test(c.t) ? ["setup:kids"] : ["setup:filingStatus"] }]], face: "calm" } : { say: `Open ${name} and press the × at the end of its line. You can undo it right after.`, acts: [[`Open ${name}`, { go: to }]], face: "calm" }; });
on("change", /\bhow (do|can) i (change|edit|update|fix|correct|set)\b|\b(that|this|my \w+( \w+)?) is wrong\b/, "How do I change my salary?", (c) => {
  if (/dark|light|theme|password|setup/.test(c.t)) return null;
  if (/tax year/.test(c.t)) return { say: `It's set to ${c.m.tax.year}. It moves to the new year by itself on January 1, and you can switch it back under Settings.`, acts: [["Open Settings", { modal: "settings" }]], face: "calm" };
  const f = fieldIn(c.t.replace(/^.*?\b(change|edit|update|fix|correct|set)\b/, "")); if (!f) return null;
  return { say: `Press Edit, or tell me, like "my salary is $95,000".`.replace("my salary is $95,000", f.kind === "money" ? `my ${(f.words || "").split("|")[0]} is $${f.key === "income" ? "95,000" : "1,000"}` : f.kind === "pct" ? `set my ${(f.words || "").split("|")[0]} to 6%` : f.key === "retireAge" ? "I'll retire at 62" : f.key === "age" ? "I'm 35" : "I live in Texas"), fields: [f.key], face: "calm" };
});
on("free", /\bis (this|it|cairn|the app) (really )?free\b|\b(does|do) (this|it|cairn|you) cost\b(?! (to|for)\b)|\bhow much (is|does) (this app|cairn)\b|\bsubscription\b.{0,14}\b(cairn|app|need)\b|\bpremium version\b|\bany ads\b/, "Is this free?", () => ({ say: "Yes, all of it. There are no ads, no accounts to sign up for, and nothing to buy later.", chips: ["Is my data private?", "What can you do?"], face: "happy" }));
on("maker", /\bwho (made|built|wrote|created|owns|runs|is behind) (this|cairn|you|it|the app|pebble)\b|\bwhat company\b/, "Who made this?", () => ({ say: "It's an independent project. No bank, broker or adviser is behind it, and nobody is paid for anything I suggest.", chips: ["Is this financial advice?", "How is this worked out?"], face: "happy" }));
on("notadvice", /\b(is|are) (this|you|it|that) (a |an )?(real |professional |legal |actual )?(financial |investment |tax |legal )?(advice|advis[eo]r|licensed|legit|a scam|scam)\b|\bfinancial advice\b.{0,3}$/, "Is this financial advice?", () => ({ say: "No, it's for learning and planning. I show what the math says about the numbers you enter, and I can't see the rest of your life. For something big or hard to undo, talk to a professional who can.", acts: [["Sources and limits", { modal: "sources" }]], chips: ["How is this worked out?", "Do I need a financial advisor?"], face: "calm" }));
on("trustyou", /\b(can|should|do) i (trust|rely on|believe) (you|this|cairn|it|that|these numbers)\b|\bhow (accurate|reliable|good) (are|is) (you|this|cairn|it|these numbers)\b|\bare you (ever |sometimes )?(accurate|reliable|right|correct)\b/, "Can I trust you?", () => ({ say: "You can check me. The tax rates and limits come from the IRS, Social Security and other official sources, and they're all listed under Sources and limits. Your numbers are only as good as what you enter, and nobody can promise what markets will do.", acts: [["Sources and limits", { modal: "sources" }]], chips: ["How is this worked out?", "Is this financial advice?"], face: "calm" }));
on("phone", /\b(on|with|for) (my |a |an )?(phone|iphone|android|ipad|tablet|mac|macbook|mobile|laptop|other computer)\b.{0,10}[?.!]*$|\bmobile app\b|\biphone app\b|\buse (this|it|cairn) on\b/, "Does this work on my phone?", (c) => {
  if (c.a.length || /spend|buy|afford/.test(c.t)) return null;
  return { say: `The web page works on a phone. What you enter stays ${isDesktop() ? "on the device you typed it on" : "in the browser you typed it in"}, so each device keeps its own copy. To move your numbers, save a backup on one and open it on the other.`, acts: [["Backup and restore", { modal: "backup" }]], chips: ["Is my data private?"], face: "calm" };
});
on("deletedata", /\bhow (do|can) i (delete|erase|wipe|clear|reset) (all |all my |my |everything|the )?(data|numbers|info|everything|app)?/, "How do I delete my data?", (c) => (/goal|debt|account/.test(c.t) ? null : { say: "Under Settings. It clears everything from this device, and since there's no copy anywhere else, save a backup first if you might want it again.", acts: [["Open Settings", { modal: "settings" }], ["Save a backup", { modal: "backup" }]], face: "calm" }));
on("darkhow", /\bhow (do|can) i\b.{0,24}\bdark (mode|theme)|\bturn on dark\b/, "How do I turn on dark mode?", () => ({ say: "Dark colors on. Say \"light mode\" to go back.", run: [{ theme: "dark" }], face: "happy" }));
on("printhow", /\bhow (do|can) i\b.{0,16}\b(print|export|share|save (this|it|my plan))\b/, "How do I print this?", () => ({ say: "Say \"print my plan\", or use the button. Choose Save as PDF in the print window if you'd like a file to share.", acts: [["Print my plan", { print: true }]], face: "calm" }));

/* ---------- Following on from the last answer ---------- */
const FOLLOW = {
  odds: (c) => word(c.m.mc.successRatePct), status: (c) => word(c.m.mc.successRatePct), plan: (c) => word(c.m.mc.successRatePct), whenplan: (c) => word(c.m.mc.successRatePct),
  debt: (c) => (c.m.totals.monthlyMinDebt / Math.max(1, c.m.tax.householdGross / 12) < 0.2 ? "It's manageable: the payments are a small part of your pay. The rate matters more than the size." : "It's heavy for your pay, so it's worth putting ahead of extra investing."),
  fees: (c) => (c.m.fee.pct > 0.2 ? "It's high. Broad index funds cost under 0.10%." : "Yes, that's low."),
  investing: (c) => (c.m.totals.retireRatePct >= 15 ? "Yes. Planners often aim for 15% of pay, and you're there." : "It's a start. Planners often aim for 15% of pay, employer money included."),
  saving: (c) => (c.m.totals.monthlySurplus >= 0 ? "Having anything left over is good. Put it to work before it gets spent." : "No, that's the first thing to fix."),
  cash: (c) => (c.m.liq.cashGap > 0 ? `It's short of your goal of ${c.m.liq.targetMonths} months. Three is the least I'd be happy with.` : "Yes, it meets your goal."),
};
FOLLOW.howmuchdebt = FOLLOW.dti = FOLLOW.debt;
export function followUp(c) {
  const { t, last } = c;
  if (/^(and |so |ok,? |but )*(is|was) (that|it|this) (good|bad|ok|okay|normal|enough|high|low|a lot|too (much|little|high|low)|average|fine)\b.{0,12}$/.test(t)) {
    if (!last || !last.topic) return { say: "Which number do you mean? Ask me about it and I'll tell you how it looks.", chips: suggest(c.s, c.tab).slice(0, 3), topic: "isgood" };
    if (last.topic === "worth" || last.topic === "invested") return null;
    const f = FOLLOW[last.topic]; return f && !blank(c, "taxes") ? { say: f(c), chips: last.chips, topic: last.topic, face: "numbers" } : { say: "There's no single right answer for that one. The test I'd use is whether your whole plan holds up.", chips: ["What are my odds?", "How am I doing?"], topic: "isgood" };
  }
  if (/^(and |ok(ay)?,? |so )*(then what|and then|what then|after that|what'?s after that|and after that)\b[ ?.!]*$/.test(t)) {
    const l = checklist(c.s).now, at = (last && last.step) || 1, i = l[at] || l[0];
    return i ? { say: `${at < l.length ? "Then" : "Back to the top:"} ${lower(i.title)}.${i.impact ? ` ${i.impact}.` : ""}`, acts: [["Show me how", { ask: "Tell me about: " + i.title }]], chips: ["And then?", "Why that order?"], step: at + 1, topic: "next", face: "watch" } : null;
  }
  return null;
}
export const isWorthFollow = (t, last) => !!last && /^(worth|invested)$/.test(last.topic || "") && /^(and |so )*(is|was) (that|it|this) (good|bad|ok|okay|normal|enough|high|low|a lot|average|fine)/.test(t);

export function yourTopic(c) {
  for (const x of YOURS) if (x.re.test(c.t)) { const r = x.run(c); if (r) return { topic: x.id, ...r }; }
  return null;
}
