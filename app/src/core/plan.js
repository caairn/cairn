/* The checklist: every next step in one list, in order, each one something you can do right here.
   A step comes from the engine's plan or from a to-do you typed. Missing information is kept apart (kind "info"): core/ask.js asks for it.
   Steps aren't ticked. One closes when your numbers show it, and the few Cairn can't see, like paperwork, get a button.
   State lives in completedActions (true: done, "started": under way, "closed": done whatever the numbers say), planSkip (not for
   me) and planSteps (the small steps inside one, ticked). */
import { C, model, num, money, pct, oddsPct, patched, plural, whose, within } from "./engine.js";
import { debtName, missing, noPay, planOut, retired, rateUnknown, FIELDS } from "./fields.js";
import { matchDoubt, matchUnknown } from "../plans/directory.js";
import { matchLabel } from "../plans/match.js";
import { byThen, cashFlow, taxBill } from "./extras.js";
import { goesIn, iraWay, iraWorth, planMost, taxedWhy } from "./room.js";
import { called, even, keepsSpare, pastMatch, spareMoney, spareSteps, SMALL } from "./spare.js";
import { windowCase, INDEX_FEE, WINDOW_PROS, WINDOW_CONS, WINDOW_STEPS } from "./window.js";

/* The most of a yearly or monthly saving that what's left each month can pay for. Pre-tax money costs less than a dollar a
   dollar. A straight line between the ends is nearly right, and tax credits can bend it, so the answer is tried and trimmed. */
function affords(m, path, from, to, step) {
  const after = (v) => { const next = patched(m.state, { [path]: v }); return cashFlow({ tax: within(next, () => C.computeTaxProfile(next.profile)), p: next.profile, state: next }).free; }, free = cashFlow(m).free;
  let then = after(to);
  for (let i = 0; i < 5 && then < -1 && to > from; i++) { to = free <= 0 ? from : from + Math.floor(((to - from) * free) / (free - then) / step + 1e-9) * step; then = after(to); }
  return to;
}
/* The steps that need money every month: the setting, today's value, the whole of it, and the smallest amount worth doing. */
const SAVES = {
  act_hsa: (m) => ["hsaAnnualContrib", num(m.p.hsaAnnualContrib), Math.round(m.tax.hsaLimit), 120],
  act_ira: (m) => { const way = iraWay(m.tax, m.state); return ["iraAnnualContrib", num(m.p.iraAnnualContrib), way.to || way.cap, 120]; },
  act_savers: (m) => { const t = m.tax, own = t.k401EmployeeAnnual + t.k457Annual + t.iraContrib, you = own < 2000 && t.yourIncome + t.seNet > 0, now = you ? t.iraContrib : t.partnerIraContrib; return [you ? "iraAnnualContrib" : "partnerIraAnnualContrib", now, Math.round(now + 2000 - (you ? own : t.partnerK401Employee + t.partnerIraContrib)), 60]; },
  act_retire_gap: (m) => ["planMonthlyContrib", num(m.p.planMonthlyContrib), num(m.p.planMonthlyContrib) + Math.ceil(m.goal.monthlyGap / 10) * 10, 10],
  act_401k_max: (m) => ["k401DeferralPct", num(m.p.k401DeferralPct), planMost(m.state).to, 0.5],
};
/* Whether more goes out than comes in, by enough to matter. */
const overspends = (flow) => flow.left < -even(flow), oversaves = (flow) => flow.free < -even(flow);
/* Steps that take a payment every month but have no setting to size. */
const PAYS = ["act_starter_cash", "act_emergency_cash", "act_high_apr"];
/* Sizes one of those to the budget. Without a budget yet, it's the whole amount and Cairn says it can't tell. */
function sized(id, m) {
  let [key, from, full, step] = SAVES[id](m), to = missing(m.state, "cash").length ? full : affords(m, "profile." + key, from, full, step);
  // A mostly taxed backdoor isn't one to ask for, and neither is one the split has already left out for that.
  if (id === "act_ira") { const way = iraWay(m.tax, m.state), none = to < full && to - from < step * 0.99, out = none && way.pre >= from + step && (m.state.completedActions || {}).act_spare, most = out ? from : none ? to : iraWorth(way, to); if (out || most < to) full = to = Math.max(from, most); }
  return { from, full, to: to - from < step * 0.99 ? full : to, short: to < full, stuck: to < full && to - from < step * 0.99, patch: null, key };
}

/* What doing a step changes in your numbers. Null when there's nothing to change yet. */
function patchFor(id, m, size) {
  if (size) return { ["profile." + size.key]: size.to };
  const p = m.p, t = m.tax;
  switch (id) {
    case "act_match": return { "profile.k401DeferralPct": t.k401FullMatchPct };
    case "act_partner_match": return { "profile.partnerDeferralPct": Math.round((num(p.partnerDeferralPct) + t.partnerNeedMoreDeferralPct) * 10) / 10 };
    case "act_fees": return { "profile.feePct": 0.05 };
    default: return null;
  }
}
/* Steps that move the odds, tax or take-home pay, so they can be tried first. Fees entered fund by fund can't be: one typed fee doesn't replace them. */
const TRIES = ["act_match", "act_partner_match", "act_savers", "act_hsa", "act_ira", "act_401k_max", "act_retire_gap", "act_fees"];
const FIELD = { act_match: "k401DeferralPct", act_401k_max: "k401DeferralPct", act_partner_match: "partnerDeferralPct", act_ira: "iraAnnualContrib", act_savers: "iraAnnualContrib", act_hsa: "hsaAnnualContrib", act_starter_cash: "cash", act_emergency_cash: "cash", act_idle_cash: "cash", act_high_apr: "debtExtraMonthly", act_retire_gap: "planMonthlyContrib", act_fees: "feePct", act_window: "planWindow", act_room: "totalMonthly", act_spend_less: "goalAnnualSpend" };
const PAGE = { act_room: "goals", act_spend_less: "retirement", act_match: "accounts", act_401k_max: "accounts", act_partner_match: "accounts", act_ira: "accounts", act_savers: "accounts", act_hsa: "accounts", act_starter_cash: "goals", act_emergency_cash: "goals", act_idle_cash: "goals", act_high_apr: "goals", act_goals: "goals", act_life: "goals", act_disability: "goals", act_retire_gap: "retirement", act_fees: "investing", act_concentration: "investing", act_window: "investing" };
/* Steps that take weeks or years. Saying you've started one moves it to Under way, with what's left still showing, and it's done
   once the engine stops listing it. */
const LONG = ["act_starter_cash", "act_emergency_cash", "act_high_apr", "act_goals", "act_room", "act_spend_less", "act_concentration", "act_life", "act_disability", "act_spare"];
/* Where the numbers that close one of those are changed: a place in the form ("setup:cash") or a page. */
const CLOSES = { act_starter_cash: ["Update your cash", "setup:cash"], act_emergency_cash: ["Update your cash", "setup:cash"], act_high_apr: ["Update what you owe", "setup:debts"], act_room: ["Update what you spend", "setup:totalMonthly"], act_spend_less: ["Update the spending", "setup:goalAnnualSpend"], act_goals: ["Change a goal", "goals", "goals"], act_concentration: ["Update the holding", "accounts", "brokerage"], act_life: ["Enter your cover", "goals", "cover"], act_disability: ["Enter your cover", "goals", "cover"] };
/* How a step ends: "set" puts its number in, "rate" and "nomatch" need something entered, "match" asks if what's entered is right, "start" moves it to Under way, and "mark" is
   for what Cairn has no way to see. Plan and Pebble both take their button from here. */
export const ending = (state, item) => (item.rate ? "rate" : item.match ? (num(state.profile.k401MatchRatePct) > 0 ? "match" : "nomatch") : moves(state, item) ? "set" : LONG.includes(item.id) ? "start" : "mark");
/* Whether a step's own change would still move the saved numbers. */
const moves = (state, item) => !!item.patch && Object.entries(item.patch).some(([path, v]) => Math.abs(num(state.profile[path.replace("profile.", "")]) - num(v)) > 0.001);
/* Whether the saved numbers plainly say a step someone ticked isn't done: it's still listed, and what it goes by was entered. A blank
   says nothing, and neither does a step that was done in part because that's what fit the budget. */
function contradicted(state, item) {
  const typed = (...names) => (state.answered ? names.some((k) => state.answered["profile." + k]) : names.some((k) => num(state.profile[k]) > 0));
  if (item.id === "act_life") return typed("lifeCoverWork", "lifeCoverOwn");
  if (item.id === "act_disability") return typed("ltdWorkPct", "ltdOwnMonthly");
  if (item.id === "act_fees") return !!state.answered && typed("feePct");
  if (item.id === "act_ira" || item.id === "act_hsa") return !!state.answered && typed(FIELD[item.id]) && !(item.size.from > 0);
  return LONG.includes(item.id) || item.id === "act_match" || item.id === "act_partner_match";
}

const DID = { act_match: "I raised it", act_401k_max: "I raised it", act_partner_match: "They raised it", act_hsa: "I'll fill it", act_ira: "I'll fund it", act_savers: "I'll put it in", act_retire_gap: "I set it up", act_fees: "I switched" };

/* How much of the traditional IRA money a step asks for comes off taxed income. The engine's share is of what goes in today. */
const deducts = (m, size) => Math.min(size.to, m.tax.iraDeductLimit), deducted = (m, size) => (deducts(m, size) >= size.to ? "all of it" : `${money(deducts(m, size))} of the ${money(size.to)}`);
/* What a year's IRA has to be in by, while that's still ahead. */
const lastDay = (m) => { const y = m.tax.year; return Date.now() < new Date(y + 1, 3, 16).getTime() ? [["fill", `Put in the rest by April 15, ${y + 1}`]] : []; };
/* The Saver's Credit is worked out person by person, so the step says when it's the partner who has to put the money in. */
const theirs = (size) => size.key === "partnerIraAnnualContrib";
/* The small steps behind each one: what to actually click, call or sign. */
const STEPS = {
  act_match: (m) => [["login", "Log in to your plan or payroll site"], ["change", `Change ${pct(num(m.p.k401DeferralPct), 1)} to ${pct(m.tax.k401FullMatchPct, 1)} of pay`], ["stub", "Check your next pay stub"]],
  act_partner_match: () => [["login", "Open their plan's website together"], ["change", "Raise it to the full match"], ["stub", "Check their next pay stub"]],
  act_starter_cash: (m) => [["auto", "Set an automatic transfer for the day after payday"], ["hold", `Leave it alone until it reaches ${money(m.liq.essUsed)}`]],
  act_high_apr: (m) => [["stop", "Stop charging the highest-rate card"], ["mins", "Put every minimum payment on autopay"], ["extra", num(m.p.debtExtraMonthly) > 0 ? `Send the extra ${money(m.p.debtExtraMonthly)} a month to the highest rate` : "Pick an extra amount a month for the highest rate"], ["roll", "When one is gone, add its payment to the next"]],
  act_emergency_cash: (m) => [["where", "Open a high-yield savings account if you don't have one"], ["auto", "Set an automatic monthly transfer"], ["goal", `At ${money(m.liq.targetCash)}, send it to investing instead`]],
  act_idle_cash: (m) => [["keep", `Keep about ${money(m.liq.essUsed * 1.5)} in checking`], ["move", `Move ${money(m.liq.idleCash)} to a high-yield account or T-bills`]],
  act_hsa: () => [["elect", "Change your HSA amount in payroll, which skips payroll tax too"], ["invest", "Invest what's above your deductible, if it lets you"], ["receipts", "Keep health receipts to pay yourself back later"]],
  act_ira: (m, size) => { const way = iraWay(m.tax, m.state), taxed = taxedWhy(way, false, size.to); return goesIn(way, size.to) === "Backdoor Roth IRA" || (m.tax.rothStatus === "Backdoor Roth" && way.label !== "Traditional IRA") ? [...(taxed ? [] : [["check", "Check that you hold no other pre-tax IRA money"]]), ["trad", "Contribute to a traditional IRA, nondeductible"], ["convert", "Convert it to Roth soon after"], ["form", `File Form 8606 with your taxes${taxed ? ", which works out the part that's taxed" : ""}`]] : [["open", "Open the IRA if you don't have one"], ["auto", `Set up ${money(size.to / 12)} a month${size.short ? "" : ", or put in a lump sum"}`], ...(size.short ? [] : lastDay(m)), ["invest", "Choose investments, or it stays in cash"], ...(way.label === "Traditional IRA" && deducts(m, size) < size.to ? [["form", "File Form 8606 with your taxes for the part you can't deduct"]] : [])]; },
  act_savers: (m, size) => [["open", theirs(size) ? "Have your partner open an IRA, or raise what they put in at work" : "Open an IRA if you don't have one, or raise what you put in at work"], ["auto", `${theirs(size) ? "In their name, put" : "Put"} in ${money(size.to - size.from)} more by December 31 at work, or the tax deadline in an IRA`], ["claim", "Claim it on your tax return"]],
  act_401k_max: (m, size) => [["change", `Change ${pct(size.from, 1)} to ${pct(size.to, 1)} of pay`], ["auto", "Turn on yearly increases, if your plan has them"]],
  act_retire_gap: (m, size) => [["auto", `Set up an extra ${money(size.to - size.from)} a month`], ["raise", "Add half of your next raise"], ["test", "Try a later age or lower spending on Retirement"]],
  act_fees: () => [["find", "Look up each fund's expense ratio"], ["low", "Find the lowest-cost index fund of each kind"], ["switch", "Switch new money first, then the balance"]],
  act_window: (m) => WINDOW_STEPS.filter(([id]) => id !== "ask" || m.p.planWindow !== "yes").map(([id, title]) => [id, title]),
  act_concentration: () => [["limit", "Pick the most you want in one company"], ["new", "Send new money somewhere else"], ["trim", "Check the tax before you sell in a taxable account"]],
  act_goals: () => [["order", "Put the goals in order"], ["date", "Move a date or an amount until they fit"]],
  act_life: () => [["work", "Check what you have through work"], ["quotes", "Compare two or three quotes for the same cover"]],
  act_disability: () => [["work", "Look up long-term disability on your benefits site"], ["gap", "Price a policy of your own for the rest"]],
  act_room: () => [["look", "Mark what you wouldn't miss on last month's statements"], ["big", "Start with housing, car, insurance and phone"], ["enter", "Enter what you spend here once it's lower"]],
  act_spend_less: () => [["look", "List what you could trim without missing it"], ["big", "Look at housing first, usually the largest cost"], ["test", "Try a lower number on Retirement"]],
  check_rate: () => [["find", "Find the APR on your statement or in the lender's app"], ["enter", "Enter it here, or 0 if you pay no interest"]],
  act_estate_will: () => [["who", "Decide who gets what, and who handles it"], ["write", "Use an attorney, or your state's form if it has one"], ["sign", "Sign it with witnesses and tell someone where it is"]],
  act_estate_benef: () => [["work", "Check your plan at work"], ["ira", "Check IRAs, HSA and life insurance"]],
  act_estate_poa: () => [["pick", "Pick someone you trust"], ["form", "Fill in your state's form and sign it"]],
  act_estate_health: () => [["talk", "Talk it through with the person you'd name"], ["form", "Fill in your state's form and give your doctor a copy"]],
  act_estate_guardian: () => [["ask", "Ask them first"], ["will", "Name them in your will"]],
};

const INFO = { cash: ["Add what you spend and have in cash", "Shows what's left each month and how long your cash would last"], taxes: ["Add your pay and state", "Works out taxes, take-home pay and your match"], retirement: ["Add your retirement basics", "Shows your odds and how much is enough"] };

const lists = new WeakMap();   // states never change in place, so each has one list
export function checklist(state) {
  if (!lists.has(state)) lists.set(state, build(state));
  return lists.get(state);
}
function build(state) {
  const m = model(state), done = state.completedActions || {}, skip = state.planSkip || {}, items = [];
  // Ask first: a step worked out from blanks would be a guess.
  const gaps = { taxes: missing(state, "taxes"), cash: missing(state, "cash"), retirement: missing(state, "retirement") }, asked = new Set();
  for (const [page, list] of Object.entries(gaps)) {
    const left = list.filter((k) => !asked.has(k));
    left.forEach((k) => asked.add(k));
    if (left.length) items.push({ id: "info_" + page, kind: "info", title: page === "cash" && !left.includes("cash") ? "Add what you spend each month" : left.length === 1 && page !== "retirement" ? "Add your " + FIELDS[left[0]].label.replace(/^[A-Z]/, (x) => x.toLowerCase()) : INFO[page][0], impact: INFO[page][1], fields: left, steps: [], order: 0 });
  }
  const waits = (id) => (/act_match|401k/.test(id) && gaps.retirement.includes("k401DeferralPct") ? 1 : /match|hsa|ira|savers|401k/.test(id) ? gaps.taxes.length : /cash/.test(id) ? gaps.cash.length : /retire|fees|window|concentration|goals|life|disab/.test(id) ? gaps.retirement.length || gaps.cash.length : 0);
  const pn = C.planName(m.p), doubt = matchDoubt(state);
  if (doubt) {
    const { plan, name } = doubt, now = C.matchText(m.p), none = !num(m.p.k401MatchRatePct);
    items.push({ id: "check_" + doubt.id, kind: "move", title: `${none && !plan ? "Add" : "Check"} ${whose(name)} match`, impact: "Your match and tax numbers depend on it", math: [], order: 0.5, page: "accounts", match: true,
      detail: plan ? `Your numbers say ${now}. Its ${plan.checked} says ${matchLabel(plan)}. Keep yours if your role has different terms.` : `Its public filing doesn't say how the match works${none ? ", so nothing is counted for it yet" : `. Your numbers say ${now}`}.`,
      steps: [["open", "Open your plan summary, benefits site or offer letter"], ["compare", "Find the percent, the cap and any automatic money"], ["fix", none && !plan ? "Enter it in Cairn" : "If it's different, change it in Cairn"]] });
  }
  const cards = state.debts.filter((d) => rateUnknown(d) && d.id !== m.p.mortgageDebtId);
  if (cards.length) items.push({ id: "check_rate", kind: "move", title: `Add the interest rate on your ${cards.length > 1 ? "debts" : debtName(cards[0])}`, impact: "Above 7% APR, it comes before almost everything else", math: [], order: 2.5, page: "accounts", rate: true, steps: STEPS.check_rate(),
    detail: `Cairn can't tell where ${cards.length > 1 ? "these belong" : "it belongs"} in your plan, or what ${cards.length > 1 ? "they cost" : "it costs"} you, without the rate.` });
  const idle0 = noPay(state), gone = retired(state), budget = !gaps.cash.length && !idle0 ? cashFlow(m) : null;
  for (const a of m.plan.actions) {
    if (waits(a.id) && !done[a.id]) continue;
    const blank = waits(a.id) > 0;   // ticked, but what it goes by isn't entered
    if (idle0 && a.id === "act_retire_gap") continue;   // no pay to save from: see act_spend_less
    const size = SAVES[a.id] ? sized(a.id, m) : null;
    if (size && /ira|401k/.test(a.id) && Math.min(size.full, a.id === "act_ira" ? iraWay(m.tax, state).to : Infinity) - size.from < 0.05 && !done[a.id]) continue;   // what's left under the printed limit isn't room this person can use
    items.push({ id: a.id, kind: /estate/.test(a.id) ? "paper" : "move", title: a.title.replace(/401\(k\)/g, pn), impact: a.impact, detail: a.detail.replace(/401\(k\)/g, pn).replace("Your match, cash", matchUnknown(state) ? "Your cash" : "Your match, cash"), math: a.math || [], weigh: a.weigh, order: a.priority,
      page: PAGE[a.id], field: a.id === "act_savers" ? size.key : FIELD[a.id], patch: patchFor(a.id, m, size), size, tries: TRIES.includes(a.id) && !(a.id === "act_fees" && m.fee.fromFundsShare > 0), did: DID[a.id], blank, steps: (STEPS[a.id] || (() => []))(m, size) });
    if (size) byRoom(items[items.length - 1], size, m);
    if (size && size.short) fitIn(items[items.length - 1], size, m);
    if (size && size.short && /hsa|ira/.test(a.id) && pastMatch(m)) items[items.length - 1].detail += ` ${pastMatch(m)} This usually comes before the rest of it, so you could move some here.`;
  }
  const spare = spareMoney(state);
  if (!skip.act_spare && (spare || keepsSpare(state))) for (const id of FOLDS) { const at = items.findIndex((i) => i.id === id); if (at >= 0 && !done[id] && !skip[id]) items.splice(at, 1); }
  if (spare) items.push(spareItem(spare));
  // More going out than coming in comes before everything: no other step can be paid for until it's fixed. Saving more than there
  // is comes next, after idle cash that may be paying for it. With next to nothing left, it goes before the first step that needs
  // a payment every month.
  const deep = budget && overspends(budget), over = budget && oversaves(budget), needs = items.filter((i) => !done[i.id] && !skip[i.id] && (PAYS.includes(i.id) || (i.size && i.size.stuck))).map((i) => i.order), idleNow = items.some((i) => i.id === "act_idle_cash");
  if (budget && (deep || over || (budget.free < even(budget) && needs.length))) items.push({ id: "act_room", kind: "move", title: "Make room in your month", math: [], page: PAGE.act_room, field: FIELD.act_room, order: deep ? 0.2 : over ? (idleNow ? 7.25 : 0.25) : Math.min(...needs) - 0.01, steps: STEPS.act_room(),
    impact: deep ? `${money(-budget.left)} a month more goes out than comes in` : over ? `Your saving and extra payments take ${money(-budget.free)} a month more than you have` : `${budget.free < 1 ? "Nothing is left over each month" : `About ${money(budget.free)} a month is left`}, and the next steps need some`,
    detail: "This compares your take-home pay with your spending and what you already set aside. Check that both numbers are right first." + (over ? " If you put in part of it from cash you already have, skip this step." : "") });
  if (!m.goal.years && !gaps.retirement.length && m.safe.spend < num(m.p.goalAnnualSpend)) items.push({ id: "act_spend_less", kind: "move", title: "Bring your spending closer to what lasts", math: [], page: PAGE.act_spend_less, field: FIELD.act_spend_less, order: 4.5, steps: STEPS.act_spend_less(),
    impact: m.safe.spend > 0 ? `About ${money(m.safe.spend)} a year lasts in 85% of markets. You plan on ${money(m.p.goalAnnualSpend)}` : `${money(m.p.goalAnnualSpend)} a year runs out in most markets`,
    detail: "It counts your savings, Social Security and any pension, with income tax and Medicare taken out." });
  // What nobody has entered isn't known: cash may already earn interest, and cover may come with the job. Those two are quick
  // checks, so they come after this year's tax-advantaged room.
  const unsaid = (...names) => state.answered && !names.some((k) => state.answered["profile." + k]), [idle, dis, life, ira] = ["act_idle_cash", "act_disability", "act_life", "act_ira"].map((id) => items.find((i) => i.id === id));
  if (idle) { idle.order = 7.2; idle.impact += ", if it's in checking now"; }
  if (ira && unsaid("iraAnnualContrib") && !ira.size.short) ira.impact = `Up to ${money(m.tax.iraLimit)} this year, less anything you've already put in`;
  if (dis) { dis.order = 7.3; if (unsaid("ltdWorkPct", "ltdOwnMonthly")) dis.impact = "None entered yet. Many employers include some"; }
  if (life && unsaid("lifeCoverWork", "lifeCoverOwn")) life.impact = life.impact.replace(" more cover would replace your income", " would replace your income, counting any you have at work");
  // The window gets its own words, and a place near the top whenever it fits.
  const w = windowCase(state), at = items.findIndex((i) => i.id === "act_window");
  if (["strong", "good"].includes(w.fit) && !gaps.retirement.length && !w.held) {
    const item = Object.assign(at >= 0 ? items[at] : { id: "act_window", kind: "move", math: [], page: "investing", field: "planWindow", steps: STEPS.act_window(m) }, {
      title: w.status === "yes" ? "Open your plan's brokerage window" : "Check if your plan has a brokerage window", detail: w.verdict + (w.status === "yes" ? "" : " Schwab calls it PCRA and Fidelity calls it BrokerageLink."),
      impact: w.gain >= 1000 ? "About " + money(w.gain) + ` more ${byThen(m)}, after fees` : "Lower fees and a mix you choose", weigh: { pros: WINDOW_PROS, cons: WINDOW_CONS }, order: w.fit === "strong" ? 3.5 : 5.2, star: true }, w.math && { math: w.math });
    if (at < 0) items.push(item);
  } else if (at >= 0) items.splice(at, 1);
  const fees = items.find((i) => i.id === "act_fees");
  if (fees && items.some((i) => i.id === "act_window") && w.gain >= 1000) fees.detail += " This counts every account, including what a brokerage window would save.";
  // Done steps the engine no longer lists stay visible, so progress doesn't vanish when a number changes.
  for (const [id, was] of Object.entries(state.planDone || {})) if (done[id] && !items.some((i) => i.id === id)) items.push({ id, kind: "move", title: was, gone: true, impact: "", steps: [], order: 90, math: [] });
  for (const t of state.todos || []) items.push({ id: t.id, kind: "mine", title: t.text, impact: "", steps: [], math: [], order: 8 });

  // Paperwork matters, but it never outranks a step about money, so it has its own place after them.
  items.sort((a, b) => (a.kind === "paper") - (b.kind === "paper") || a.order - b.order);
  for (const i of items) {
    const said = i.kind === "mine" ? !!(state.todos.find((t) => t.id === i.id) || {}).done : !!done[i.id] && !(i.split && moves(state, i) && !toldSpare(state, i.split));   // more spare money than last time opens that step again
    // was: ticked off in an older save, though the numbers say otherwise.
    i.was = said && !["started", "closed"].includes(done[i.id]) && !i.gone && !i.blank && i.kind === "move" && (i.split ? moves(state, i) : contradicted(state, i));
    if (i.split && said && !i.was) i.impact = `${money(i.split.holds)} a month is going to ${i.split.rows.filter((r) => !r.path).map((r) => called(r, i.split)).join(" and ")}`;
    i.under = said && !i.gone && (done[i.id] === "started" || i.was || !!i.split); i.done = said && !i.under; i.skipped = !said && !!skip[i.id]; i.ticked = (state.planSteps || {})[i.id] || {}; i.closes = i.closes || CLOSES[i.id];
  }
  // The window stays near the top but never ahead of the usual order, so it goes right after the first of those steps.
  const list = items.filter((i) => i.kind === "move" && !i.done && !i.under && !i.skipped), usual = list.find((i) => !i.star && i.order <= 7);
  if (usual && list[0].star) { items.splice(items.indexOf(list[0]), 1); items.splice(items.indexOf(usual) + 1, 0, list[0]); }
  const steps = items.filter((i) => i.kind !== "info"), info = items.filter((i) => i.kind === "info"), open = steps.filter((i) => !i.done && !i.under && !i.skipped), finished = steps.filter((i) => i.done), skipped = steps.filter((i) => i.skipped);
  // first is the one next step. Overview, Plan, Pebble, the questions and the printed plan all take it from here.
  const ready = open.filter((i) => i.kind === "move"), now = (ready.length ? ready : info.length ? info : open).slice(0, 3), first = now[0] && now[0].kind !== "info" ? now[0] : null, of = (kind) => open.filter((i) => i.kind === kind && !now.includes(i));
  return { items: steps, info, open, first, under: steps.filter((i) => i.under), done: finished, skipped, now, next: of("move"), paper: of("paper"), mine: of("mine") };
}

/* Says what holds an account under its printed limit: income for a Roth IRA, the employer's money or payroll tax for a plan at work. */
function byRoom(item, size, m) {
  if (item.id === "act_ira") { const way = iraWay(m.tax, m.state), year = m.tax.year, taxed = taxedWhy(way, false, size.to), some = way.direct > 0 && way.direct < way.cap;
    if (way.label === "Traditional IRA") item.detail = `You chose traditional, and ${deducted(m, size)} is deductible at your income. Growth is taxed only when you withdraw.`;
    else if (goesIn(way, size.to) === "Backdoor Roth IRA") {
      if (some) { item.title = `Do a backdoor Roth IRA for ${year}`; item.detail = `Your income allows only ${money(way.direct)} straight into a Roth IRA. The backdoor has no income limit, so all of it can go in that way.`; }
      if (taxed) item.detail = `${some ? item.detail : "The backdoor has no income limit."} It would be ${taxed}.`; }
    else if (some && way.pre && size.full <= way.direct) { item.impact = `${money(size.full - size.from)} of room left at your income`; item.detail = `Your income allows ${money(way.direct)} straight into a Roth IRA for ${year}. The backdoor for the rest would be mostly taxed, because you already have pre-tax IRA money.`; }
    else if (some) item.detail = `Your income allows ${money(way.direct)} straight into a Roth IRA for ${year}. Only more than that would need the backdoor.`; }
  if (item.id === "act_401k_max") { const { why } = planMost(m.state); if (!why) return;
    item.title = `Raise your ${C.planName(m.p)} to ${pct(size.full, 1)} of pay`; item.impact = why === "employer" ? "Any more would push out money from your employer" : "The rest of your pay has to cover payroll tax"; item.detail = item.detail.replace(/toward [\d.]+% of pay/, `to ${pct(size.full, 1)} of pay`); }
}
/* A saving step the budget can't cover in full: the part that fits, or a place at the end until something does. */
function fitIn(item, size, m) {
  const add = size.to - size.from, yearly = item.id === "act_ira" || item.id === "act_hsa", whole = size.full - size.from;
  if (size.stuck) { item.order += 20; item.impact = "Once you have money left over each month"; return; }
  if (item.id === "act_retire_gap") { item.title = `Save ${money(add)} more a month for retirement`; item.impact = `That fits your budget. Closing the gap takes ${money(whole)}`; }
  else if (item.id === "act_401k_max") { item.title = `Raise your ${C.planName(m.p)} to ${pct(size.to, 1)} of pay`; item.impact = "That fits your budget. The yearly limit is " + money(m.tax.k401Limit); }
  else if (yearly) item.impact = `${money(add / 12)} a month fits your budget, toward ${money(whole)} of room`;
}

/* The spare money step, for a split of it (core/spare.js). One step in place of the four that would each ask for the same money. */
const FOLDS = ["act_hsa", "act_ira", "act_retire_gap", "act_401k_max"];
export function spareItem(x) {
  return { id: "act_spare", kind: "move", title: "Put your spare money to work", split: x, order: 5.9, page: "retirement", patch: x.patch, tries: true, math: [], steps: spareSteps(x), closes: x.rows.some((r) => r.goal && r.cost > 0) && !x.rows.some((r) => r.need && !r.goal && r.cost > 0) ? ["Change a goal", "goals", "goals"] : ["Update your cash", "setup:cash"],
    impact: `${money(x.room)} a month is left over, and your projection doesn't count it`, detail: `This is what's left after what you spend and save. The projection counts only money you've said you're saving, so it isn't in there yet. Here's the usual order, filled from the top.` };
}
/* What it leaves behind. Used ("set"): the money kept out of it, so it isn't asked about again, and what went to a debt, so that's free
   again once the debt is gone; money on its way to cash or a goal keeps the step under way. Only said to be done: how much was spare
   then, so it's under way until that moves. Left as it is ("close"): all of it is kept. */
function usedSpare(s, { split: x }, what) {
  const was = s.spare || {}, kept = what === "close" ? x.free : x.free - x.sets - x.holds;
  if (what === "done" && x.sets >= 1) { s.spare = { ...was, told: Math.round(x.free) }; return what; }
  s.spare = { kept: kept < SMALL ? 0 : Math.round(kept), debt: what === "set" ? sentToDebt(x) : x.back ? 0 : x.sent };
  if (what === "set" && s.planSteps) delete s.planSteps.act_spare;
  return what === "close" ? what : x.holds >= 1 ? "start" : "done";
}
/* What the step has going to a debt once a split is in: more on top of last time's, or nothing when that debt was gone and its money came back. */
export const sentToDebt = (x) => (x.back ? 0 : x.sent) + (x.rows.find((r) => r.id === "debt") || { cost: 0 }).cost;
/* Saying no to the split ends what this step sent to a debt that's gone since. Left alone, it would go on to another loan. */
function endPaid(s, x) { if (x.back) s.profile.debtExtraMonthly = Math.max(0, num(s.profile.debtExtraMonthly) - x.back); if (s.spare) s.spare = { ...s.spare, debt: x.back ? 0 : x.sent }; }
const toldSpare = (state, x) => num((state.spare || {}).told) > 0 && Math.abs(state.spare.told - x.free) < x.least;

/* The change to make when a step is done ("set" when its number went in too), started, closed for good, put back ("open") or skipped. Used by the page and by Pebble. */
export function mark(s, item, what) {
  for (const k of ["completedActions", "planSkip", "planDone"]) if (!s[k]) s[k] = {};
  if (item.kind === "mine") { const t = (s.todos || []).find((x) => x.id === item.id); if (t) t.done = what !== "open"; return; }
  if (item.split && ["close", "skip"].includes(what)) endPaid(s, item.split);
  if (item.split && ["set", "done", "start", "close"].includes(what)) what = usedSpare(s, item, what);
  else if (item.id === "act_spare" && what === "open" && s.spare) s.spare = { ...s.spare, kept: 0 };
  if (what === "set") what = "done";
  delete s.completedActions[item.id]; delete s.planSkip[item.id]; delete s.planDone[item.id];
  if (["done", "start", "close"].includes(what)) { s.completedActions[item.id] = { done: true, start: "started", close: "closed" }[what]; s.planDone[item.id] = item.title; }
  if (what === "skip") s.planSkip[item.id] = true;
}
/* What people ask about, in order: its name in explain.js, label, the page whose missing numbers would make it a guess, the figure, how it
   reads, the smallest change worth showing, and whether more is better (1), worse (-1) or depends (0). */
const RESULTS = [
  ["odds", () => "Odds your money lasts", "retirement", (m) => m.mc.successRatePct, oddsPct, 0.5, 1],
  ["takehome", () => "Take-home pay a month", "taxes", (m) => m.tax.estTakeHomeMonthly, money, 1, 0],
  ["spare", () => "Spare money a month", "cash", (m) => cashFlow(m).free, money, 1, 0],
  ["incometax", () => "Income tax a year", "taxes", (m) => m.tax.totalIncomeTax, money, 1, -1],
  ["draw", () => "From savings a year", "retirement", (m) => m.goal.netSpendFromPortfolio, money, 100, -1],
  ["match", () => "Employer match a year", "taxes", (m) => m.tax.k401EmployerMatch + m.tax.partnerMatch, money, 1, 1],
  ["projected", (m, was) => (missing(m.state, "retirement").includes("retireAge") || was.goal.retireAge !== m.goal.retireAge ? "Projected at retirement" : `Projected at ${m.goal.retireAge}`), "retirement", (m) => m.goal.projected, money, 100, 1],
];
/* The same figures in two states, side by side. Spare money below zero is the one that always counts as worse. */
export function results(before, after) {
  // With no pay there's no paycheck to follow, and before retiring nothing comes out of savings.
  const a = model(before), b = model(after), left = retired(before) ? ["takehome", "spare", "incometax", "match", "projected"] : a.goal.years ? ["draw"] : ["projected"];
  return RESULTS.filter(([why]) => !left.includes(why)).map(([why, label, page, of, show, min, good]) => {
    if (missing(before, page).length || (why === "match" && (planOut(before) || matchUnknown(before)))) return { why, label: label(b, a), wait: true };
    const x = of(a), y = of(b);
    return { why, label: label(b, a), from: show(x), to: show(y), value: y, changed: Math.abs(y - x) >= min, better: good ? (y > x) === (good > 0) : page === "cash" && y < 0 ? false : null };
  });
}
export const effect = (state, patch) => results(state, patched(state, patch)).filter((r) => r.changed);
export const describe = (patch) => Object.entries(patch).map(([path, v]) => { const f = FIELDS[path.replace("profile.", "")]; return f ? `${f.label}: ${f.kind === "money" ? money(v) : f.kind === "pct" ? pct(v, 2) : v}` : path; });

/* ---------- The one next move, for the top of Overview ---------- */
/* Why a step comes before the others, with the number that makes the case where there is one. */
const FIRST = {
  act_match: (m) => `Each extra dollar you put in gets ${matchCents(m)} cents from your employer right away. Nothing else on your list pays that quickly.`,
  act_partner_match: () => "Their employer's money arrives as soon as they raise it. Nothing else on your list pays that quickly.",
  act_starter_cash: () => "Without a month of cash, one surprise bill ends up on a card.",
  act_high_apr: (m) => `Paying it off is the same as earning ${pct(highRate(m), 1)} with no risk, and no investment promises that.`,
  act_emergency_cash: () => "It gets you through a lost job or a big repair without borrowing or selling investments at a bad time.",
  act_idle_cash: (m) => `Cash past what you need soon can earn about ${pct(m.liq.tbillPct, 2)} instead of close to nothing, and you can still reach it.`,
  act_hsa: () => "It's the only account that skips tax three times: going in, growing, and coming out for health costs.",
  act_ira: (m) => (missing(m.state, "cash").length ? "" : "What usually comes first is covered. ") + "IRA room is yearly, so what you don't use by the tax deadline is gone.",
  check_rate: () => "A card above 7% would come before saving or investing more, and one with no interest can wait.",
  act_retire_gap: () => "The basics are covered, so the next dollar goes to the gap. Starting sooner makes the monthly amount smaller.",
  act_room: (m) => (!overspends(cashFlow(m)) && oversaves(cashFlow(m)) ? "What you set aside comes to more than you have left, so the rest comes out of cash or goes on a card." : overspends(cashFlow(m)) ? "Spending more than you bring home ends up on a card or comes out of savings, and no other step can be paid for until it stops." : "The steps after this one need money each month, and there isn't any to spare yet."),
  act_spend_less: (m) => (noPay(m.state) ? "With no paycheck to save from, what you spend is the part you can still change." : "You've stopped working, so what you spend is the part you can change most."),
  act_savers: () => "It's money you don't have to earn or borrow, and it's only for the year you put yours in.",
  act_401k_max: (m) => `Your ${matchUnknown(m.state) ? "" : "match, "}cash, HSA and IRA are covered, and this is the largest tax-advantaged room left.`,
  act_fees: () => "Fees come out every year whatever markets do, and this is a one-time change.",
  act_spare: () => "The projection counts only what you've said you're saving, so this money isn't in it yet.",
  act_window: () => "It's a one-time setup, and it lowers the fees on your largest account every year after.",
  act_concentration: () => "One company's bad year shouldn't be able to set back your whole plan.",
  act_goals: () => "Your goals need more each month than you have left, so something has to move.",
  act_life: () => "Someone relies on your income, and cover costs less the younger and healthier you are.",
  act_disability: () => "Your pay is what funds everything else on this list.",
};
/* What an opened step says about itself. It's a line or two, since an opened step had too much to read, and the rest waits
   behind "Why, and the math". What decides whether a step fits someone, such as an income limit or who can't use it, stays in sight here. */
const BRIEF = {
  act_match: (m) => { const c = matchCents(m); return c === 100 ? "Your employer matches each extra dollar in full." : `Each extra dollar gets ${c > 100 ? `$${(c / 100).toFixed(2)}` : c + " cents"} from your employer.`; },
  act_partner_match: () => "Their employer's money starts as soon as they raise it.",
  act_starter_cash: () => "Without it, one surprise bill ends up on a card.",
  act_high_apr: (m) => `Paying it off is like earning ${pct(highRate(m), 1)} with no risk.`,
  act_emergency_cash: () => "It covers a lost job or a big repair without borrowing.",
  act_idle_cash: (m) => `If it's in checking now, it could earn about ${pct(m.liq.tbillPct, 2)}, and you can still reach it.`,
  act_savers: (m, item) => { const who = theirs(item.size) ? "your partner puts in" : "you put in"; return (m.tax.year > 2026 ? `The government adds up to half of the first $2,000 ${who}.` : `Up to half of the first $2,000 ${who} comes off your tax.`) + " It isn't for full-time students or anyone claimed as a dependent."; },
  act_hsa: (m, item) => { const past = item.size.short && pastMatch(m), full = m.tax.k401FullMatchPct, plan = C.planName(m.p); return (m.tax.state && C.STATE_TAX[m.tax.stateCode].noHsa ? `No federal tax going in, growing, or coming out for health costs. ${m.tax.stateName} does tax it.` : "No tax going in, growing, or coming out for health costs.") + (past ? full > 0 ? ` Only ${pct(full, 1)} of pay into your ${plan} is matched, so you could move some of the rest here.` : ` Your ${plan} has no match, so you could move some of it here.` : ""); },
  act_ira: (m, item) => { const way = iraWay(m.tax, m.state), taxed = taxedWhy(way, false, item.size.to), some = way.direct > 0 && way.direct < way.cap;
    if (way.label === "Traditional IRA") { const part = deducted(m, item.size); return `${part.charAt(0).toUpperCase() + part.slice(1)} is deductible at your income. ${deducts(m, item.size) < item.size.to ? "What you can't deduct isn't taxed again when you take it out, only its growth is." : "You pay tax when you take it out."}`; }
    if (goesIn(way, item.size.to) === "Backdoor Roth IRA") return `${some ? `Your income allows only ${money(way.direct)} straight in.` : "Your income is over the limit for a Roth IRA."} The backdoor has no income limit.${taxed ? ` It would be ${taxed}.` : ""}`;
    return some ? `Your income allows ${money(way.direct)} straight into a Roth IRA for ${m.tax.year}.` : "Growth is tax-free, and you can take out what you put in at any time."; },
  act_401k_max: (m) => `Your ${matchUnknown(m.state) ? "" : "match, "}cash, HSA and IRA are covered, so this is next.`,
  act_retire_gap: (m) => `You're on course for ${money(m.goal.projected)} of the ${money(m.goal.targetNestEgg)} you'd need at ${m.goal.retireAge}. Retiring later or spending less closes it too.`,
  act_fees: (m, item) => `You pay about ${pct(m.fee.pct, 2)} a year now. Broad index funds charge 0.03% to 0.05%.${/brokerage window would save/.test(item.detail) ? " This includes what a brokerage window would save." : ""}`,
  act_window: (m) => { const w = windowCase(m.state), at = w.fit === "strong" ? `That's at today's balance, after a ${money(w.winFee)} yearly fee${w.feeTyped ? "" : ", assumed"}.` : w.off >= 10 && w.single ? `${w.assumed ? "A typical target-date fund for your age holds" : "Your plan money holds"} about ${w.stocks}% stocks. ${!m.state.answered || m.state.answered["profile.risk"] ? "Your" : `A ${C.riskLabel(m.p.risk).toLowerCase()}`} risk level calls for ${w.target}%.` : "You'd choose the mix, and most broad index funds there cost under 0.10% a year.";
    return at + (w.status === "yes" ? "" : " Schwab calls it PCRA and Fidelity calls it BrokerageLink."); },
  act_concentration: () => "One company's bad year could set back your whole plan. A usual limit is 15% in one stock.",
  act_goals: () => "The goals due soonest come first.",
  act_life: (m, item) => `A term policy for ${(/about \d+ years/.exec(item.detail) || [])[0] || "the years they'd need it"} is the usual low-cost way.`,
  act_disability: () => "Social Security estimates 1 in 4 of today's 20-year-olds will be disabled before 67.",
  act_room: (m) => (!overspends(cashFlow(m)) && oversaves(cashFlow(m)) ? "If you put in part of that from cash you already have, skip this step." : "Check that your pay and spending are right first."),
  act_spend_less: () => "It counts your savings, Social Security and any pension, after tax and Medicare.",
  act_spare: () => "",
  act_estate_guardian: () => "",
  act_estate_benef: (m, item) => item.impact + ".",
};
const matchCents = (m) => { const t = m.tax, more = Math.min(t.k401Limit - t.k401EmployeeAnnual, t.yourIncome * t.k401NeedMoreDeferralPct / 100); return Math.round((t.matchGap / Math.max(1, more)) * 100); };
/* say: the lines in sight. more: what opens under them. */
export function reasons(state, item) {
  const m = model(state), next = nextMove(state), lead = !!next.item && next.item.id === item.id, brief = item.gone ? "" : BRIEF[item.id] ? BRIEF[item.id](m, item) : item.kind === "paper" ? `${item.impact}. ${item.id === "act_estate_will" ? "An attorney can write one, and a few states have a form of their own." : "Your state's own forms or an attorney can cover it."}` : item.detail || "";
  const more = item.kind === "paper" || brief === item.detail ? [] : [lead && FIRST[item.id] && FIRST[item.id](m), item.detail].filter(Boolean);
  return { say: [brief, ...(lead ? next.unsure : [])].filter(Boolean).join(" "), more };
}
const highDebts = (m) => m.state.debts.filter((d) => num(d.apr) >= 7 && num(d.balance) > 0 && d.id !== m.p.mortgageDebtId);
const highRate = (m) => { const list = highDebts(m), sum = list.reduce((a, d) => a + num(d.balance), 0); return sum > 0 ? list.reduce((a, d) => a + num(d.balance) * num(d.apr), 0) / sum : 0; };

/* What a step is worth: a figure, the words after it, and how it was worked out (core/explain.js shows that). A sum has a
   total its rows add up to. Falls back to words when a dollar figure would mislead. */
const part = (label, v, sub) => ({ label, v, sub }), fact = (label, show, sub) => ({ label, show, sub });
function worth(state, item, m) {
  const t = m.tax, l = m.liq, g = m.goal, p = m.p, is = (v, unit, title, rows, ...notes) => ({ figure: money(v), unit, how: { title, rows, notes, ...(rows.some((r) => r.show) ? {} : { total: v }) } });
  const cash = (goal, months) => [part(months > 1 ? `${months} months of essentials` : "One month of essentials", goal, `${money(l.essUsed)} a month`), part("Cash you have", -m.totals.cash), ...(l.forGoals > 0 ? [part("Of that, for your goals", l.forGoals)] : [])];
  switch (item.id) {
    case "act_match": return is(t.matchGap, "a year from your employer that you're not getting", "Match you're missing", [part("The full match", t.k401MaxMatch, `Putting in ${pct(t.k401FullMatchPct, 1)} of pay gets all of it`), part("What you get now", -t.k401EmployerMatch, `Putting in ${pct(p.k401DeferralPct, 1)}`)]);
    case "act_partner_match": return is(t.partnerMatchGap, "a year from their employer that you're not getting", "Match your partner is missing", [part("The full match", t.partnerMaxMatch), part("What they get now", -t.partnerMatch)]);
    case "act_savers": { const next = model(patched(state, item.patch)).tax, by = next.saver.match + next.saversCredit - t.saver.match - t.saversCredit; return by >= 1 ? is(by, "a year from the government", t.year > 2026 ? "Saver's Match" : "Saver's Credit", [part("With this step", next.saver.match + next.saversCredit, "Up to half of the first $2,000 each of you puts in"), part("What you get now", -(t.saver.match + t.saversCredit))], t.year > 2026 ? "It's paid into the account after you file, and fades out as income rises." : "It comes off your federal tax, so it can't be more than the tax you owe.") : null; }
    case "act_starter_cash": return is(Math.max(0, l.essUsed - l.cash), "to go for one month of essentials", "One month of cash", cash(l.essUsed, 1));
    case "act_emergency_cash": return is(l.cashGap, `to go for ${l.targetMonths} months of essentials`, "Emergency fund", cash(l.targetCash, l.targetMonths), "The goal is 4 to 6 months, depending on the risk level you picked.");
    case "act_high_apr": return is(m.totals.highAprDebt * highRate(m) / 100, "a year in interest until it's gone", "Interest above 7% APR", highDebts(m).map((d) => part(d.name || "Debt", num(d.balance) * num(d.apr) / 100, `${money(d.balance)} at ${pct(d.apr, 1)}`)), "One year's interest at today's balances. It falls as you pay them down.");
    case "act_idle_cash": return is(l.extraTbillYield, "a year more in interest, if it's in checking now", "Interest on idle cash", [fact("Cash past 1.5 months of essentials", money(l.idleCash)), fact("High-yield account or T-bills", pct(l.tbillPct, 2)), fact("Typical checking account", "0.10%")], "The first figure times the difference between the two rates.");
    case "act_room": { const f = cashFlow(m); return overspends(f) ? is(-f.left, "a month more going out than coming in", "The gap each month", [part("Spending", f.spend), part("Take-home pay", -f.home)]) : oversaves(f) ? is(-f.free, "a month more set aside than you have", "What you set aside each month", [part("Spending", f.spend), ...f.after.map(([k, v]) => part(k, v)), part("Take-home pay", -f.home)]) : null; }
    case "act_spend_less": return m.safe.spend > 0 ? is(m.safe.spend, "a year is what lasts in 85% of markets", "What your savings support", [fact("You plan to spend", money(p.goalAnnualSpend) + " a year", `${oddsPct(m.mc.successRatePct)} odds`), fact("At 85% odds", money(m.safe.spend) + " a year")], "Found by running the same 600 markets with different spending until 85% of them last. Rounded down to $500.") : null;
    case "act_retire_gap": { const add = item.size.to - item.size.from; return is(add, item.size.short ? `a month fits your budget. Closing the gap by ${g.retireAge} takes ${money(item.size.full - item.size.from)}` : `a month closes the gap by ${g.retireAge}`, "Closing the retirement gap", [fact(`Enough at ${g.retireAge}`, money(g.targetNestEgg)), fact("On course for", money(g.projected)), fact("Short by", money(g.shortfall)), fact("Time to save it", plural(g.years, "year"), `Growing ${pct(g.realReturnPct, 1)} a year after inflation`), fact("Each month until then", money(item.size.full - item.size.from))]); }
    case "act_spare": { const x = item.split.projected; return x.more >= 100 ? is(x.more, `more by ${g.retireAge} if you follow it, in today's dollars`, "What your spare money could add", [fact(`Projected at ${g.retireAge} now`, money(x.now)), fact("If you follow the split", money(x.then), item.split.next.length || item.split.later ? "Counting the months that go to cash, debt or goals first" : ""), fact("Typical growth after inflation", pct(g.realReturnPct, 1) + " a year")], `${money(item.split.total)} a month, down the usual order, every month until ${g.retireAge}.`, "Real markets won't be this steady.") : null; }
    case "act_hsa": case "act_401k_max": { const saves = taxBill(t) - taxBill(model(patched(state, item.patch)).tax), now = taxBill(t); return saves >= 1 ? is(saves, "a year less in tax", "Tax this saves", [part("Tax this year, as things are", now), part("Tax with this step", saves - now)], "Your whole return worked out twice, with and without it.") : null; }
    case "act_ira": {
      // One year's money, because that's what the step is. Doing it every year is a different, larger figure, so it's said apart.
      if (missing(state, "retirement").length || !g.years) return null;
      const add = item.size.to - item.size.from, grown = add * Math.pow(1 + g.realReturnPct / 100, g.years), yearly = model(patched(state, item.patch)).goal.projected - g.projected;
      return grown >= 100 ? is(grown, `by ${g.retireAge}, from one year's ${money(add)}, in today's dollars`, "One year in an IRA", [fact(item.size.from > 0 ? "Added to what you put in now" : "Put in this year", money(add)), fact("Time to grow", plural(g.years, "year")), fact("Typical growth after inflation", pct(g.realReturnPct, 1) + " a year")], `Doing the same every year until ${g.retireAge} would come to about ${money(yearly)}.`, "Real markets won't be this steady.") : null;
    }
    case "act_fees": case "act_window": { const v = /\$([\d,]+) more (by|within)/.exec(item.impact); return v ? { figure: "$" + v[1], unit: `more ${byThen(m)}, if fees are the only change`, how: feeMath(state, item, m) } : null; }
    default: return null;
  }
}
const feeMath = (state, item, m) => {
  if (item.id === "act_fees") return { title: "What lower fees leave you", rows: item.math.map(([k, v]) => fact(k, v)), notes: ["Fees compound: what goes to them each year also stops growing."] };
  const w = windowCase(state);
  return { title: "What lower fees leave you", rows: [fact(w.cap ? "What your plan lets you move" : "In your plan", money(w.moved)), fact("Fund fees now", `${pct(w.planFee, 2)} a year`, `${money(w.planYearly)} this year, and more as the balance grows`), fact("Fees in a window", `${money(w.winFee)} a year`, `A flat fee${w.feeTyped ? "" : ", assumed until you add your plan's own"}, plus ${pct(INDEX_FEE, 2)} for broad index funds`), fact(`Left in your plan by ${num(state.profile.retireAge)}`, money(w.endPlan)), fact("In a window by then", money(w.endWindow))], notes: [`The same balance grown both ways for ${plural(w.years, "year")}, with nothing added, in today's dollars. Fees compound: what goes to them each year also stops growing.`] };
};
/* The step to do now, or null when only questions are left. */
export function nextMove(state) {
  const list = checklist(state), m = model(state), item = list.first;
  if (!item) return { list, item: null };
  const all = item.patch && item.tries ? effect(state, item.patch) : [], spare = all.find((r) => r.why === "spare"), blind = missing(state, "cash").length > 0, over = spare && spare.value < -1;
  // Spare money moves with take-home pay, so one of the two is enough, unless only spare money moves or it runs out.
  const moved = all.filter((r) => r.why !== (over || !all.some((x) => x.why === "takehome") ? "takehome" : "spare")).slice(0, 3);
  // What would change the order, or whether it fits: in full for Pebble, and short for the page.
  const doubts = [
    over && [`It takes ${money(-spare.value)} a month more than you have left, so something else has to give.`, `It takes ${money(-spare.value)} a month more than you have left.`],
    item.size && item.size.short && !item.size.stuck && ["It's sized to what you have left each month."],
    item.kind === "move" && !/match|check_|act_room/.test(item.id) && matchUnknown(state) && ["If your employer matches what you put in, getting all of it comes before this. Cairn doesn't know yet if yours does.", "If your employer matches what you put in, get all of that first."],
    item.kind === "move" && item.id !== "act_room" && num(m.p.income) > 0 && m.p.planType === "none" && state.answered && !state.answered["profile.planType"] && ["A plan at work with a match would come before this. You haven't said yet if you have one.", "If you have a plan at work with a match, that comes first."],
    item.kind === "move" && blind && !/match|cash|check_/.test(item.id) && ["Cairn doesn't know what you spend yet, so it can't tell if you can afford this or if building a cushion should come first.", "Cairn doesn't know what you spend yet, so it can't tell if this fits."]].filter(Boolean);
  const why = [item.id in FIRST ? FIRST[item.id](m) : item.detail || "", ...doubts.map(([long]) => long)].filter(Boolean).join(" ");
  return { list, item, worth: worth(state, item, m), why, unsure: doubts.map(([long, brief]) => brief || long), effect: moved, after: list.open.filter((i) => i !== item).slice(0, 2) };
}
/* The question a step comes with, for Pebble. */
export const whyAsk = (item) => "Why should I " + item.title.charAt(0).toLowerCase() + item.title.slice(1) + "?";
