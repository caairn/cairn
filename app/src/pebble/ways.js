/* Other ways to put something. The pages say a thing once, so Pebble never reads it back: it says why in other words, then offers an everyday
   comparison, an example in round numbers, what happens if you don't, and when it's the wrong thing to do. A subject is one idea, such as
   the match. A step on Plan, a figure and a question can all lead to the same one. Every way is a line or two, made from the person's own
   numbers where that helps, and nothing at all where it wouldn't be true for them: a way that states a fact about someone checks it first. tests/pebble.mjs checks that none of it is on a page
   already, that no two are the same, and that every question Pebble answers is on one of the two lists at the end. */
import { C, num, money, short, pct, plural, months, model } from "../core/engine.js";
import { jobless, missing, noPay } from "../core/fields.js";
import { begun, cashFlow, taxBill, taxedOn } from "../core/extras.js";

/* The kinds of explanation, in the order they're given, and the question that asks for each. why has none, because it comes first. */
export const KINDS = { why: "", plain: "Put it in everyday terms", example: "Show me an example", skip: "What if I don't?", unfit: "When wouldn't this fit me?", good: "Is that good?", moves: "What would change it?" };
export const ANOTHER = "Explain it another way";
/* Only these explain. The rest answer a question of their own, so they wait until it's asked. */
const EXPLAIN = ["why", "plain", "example"], explains = (k) => EXPLAIN.includes(k);
const S = {}, subject = (id, ways, next = []) => { S[id] = { id, ways, next }; };
export const SUBJECTS = S;

const ok = (c, page) => !missing(c.s, page).length, cents = (v) => (v >= 99.5 ? `$${(v / 100).toFixed(2)}`.replace(".00", "") : `${Math.round(v)} cents`);
/* The sums behind the round-number examples: a loan paid down, and money put away every month. */
const months1 = (owed, apr, pay) => -Math.log(1 - (owed * apr) / 1200 / pay) / Math.log(1 + apr / 1200), payment = (owed, apr, n) => (owed * apr) / 1200 / (1 - (1 + apr / 1200) ** -n);
const saved = (each, years, rate = 5) => each * (((1 + rate / 1200) ** (years * 12) - 1) / (rate / 1200)), near = (v, by) => money(Math.round(v / by) * by);
export const SUMS = { payoff: months1, payment, saved };
/* What's true of someone: the years until they stop, whether they're old enough to take it out freely, whether everyone has claimed, and how long cash lasts. */
const ahead = ({ m }) => (begun(m) ? 0 : Math.max(0, num(m.p.retireAge) - num(m.p.age))), free = ({ m }) => num(m.p.age) >= 60, paid = ({ m }) => num(m.p.income) + num(m.p.seIncome) > 0;
const claimed = ({ m }) => !m.p.includeSS || (num(m.p.age) >= num(m.p.ssClaimAge) && (m.p.filingStatus !== "mfj" || !(num(m.p.partnerSsAt67) > 0) || num(m.p.partnerAge) >= num(m.p.partnerSsClaimAge)));
/* Nobody in the house has pay any more, so what's about a job isn't about them. */
const done = (c) => begun(c.m) && !paid(c) && !(num(c.m.p.partnerIncome) > 0), AT_WORK = new Set(["match", "partnermatch", "checkmatch", "fill401", "ira", "howmuch", "gap", "retireage", "disability", "spare", "order"]);
const lasts = (mo) => { const d = Math.round(mo * 30.4); return d < 2 ? "a day or so" : d < 14 ? `about ${d} days` : mo < 1 ? `about ${Math.round(d / 7)} weeks` : months(mo); };
const high = (c) => c.m.state.debts.filter((d) => num(d.apr) >= 7 && num(d.balance) > 0 && d.id !== c.m.p.mortgageDebtId), costs = (list) => list.reduce((a, d) => a + num(d.balance) * num(d.apr) / 100, 0);

/* ---------- Steps on Plan ---------- */
const JAR = "Picture a jar at work. When you drop in a dollar, your boss drops some in too, up to a point. Stop short of that point and the rest of their money stays with them.";
const MATCH_EXAMPLE = "Say someone earns $60,000 and their plan adds half of the first 6%. Putting in 6% is $3,600, and the employer adds $1,800. Putting in 3% brings $900, and the other $900 is gone once the year ends.";
const VESTS = "When a bill can't wait, or when you'll leave soon and their money isn't yours yet. Some plans take part of it back if you go in the first few years. That's called vesting.";
subject("match", {
  why: ({ m: { tax: t }, s }) => (missing(s, "taxes").length || !(t.k401EmployeeAnnual >= 1) ? "It's money some jobs add to a retirement plan when the person puts some in too." : t.matchGap >= 1 ? `It's part of your pay that only turns up when you put money in first. About ${money(t.matchGap / 12)} a month of it isn't reaching you.` : t.k401EmployerMatch >= 1 ? `It's extra pay that skips your bank account and goes straight into your plan. You're getting about ${cents((t.k401EmployerMatch / Math.max(1, t.k401EmployeeAnnual)) * 100)} for each dollar you put in.` : "It's money some jobs add to a retirement plan when the person puts some in too."),
  plain: () => JAR, example: () => MATCH_EXAMPLE,
  skip: (c) => { const gap = c.m.tax.matchGap, y = Math.min(10, ahead(c)); return gap >= 1 && `Your paychecks stay a little bigger, and you pass up ${money(gap / 12)} of pay each month.${y >= 2 ? ` ${y === 10 ? "Ten years of that is" : `Over the ${y} years until you stop, that's`} ${money(gap * y)}, before any growth.` : ""}`; },
  unfit: () => VESTS,
}, ["What is vesting?", "Why does my employer match?", "How much should I put in my 401(k)?"]);
subject("partnermatch", {
  why: ({ m: { tax: t } }) => (t.partnerMatchGap >= 1 ? `It's a raise that takes a form to get. Your partner puts in a bit more from each check, and about ${money(t.partnerMatchGap / 12)} a month comes in from work beside it.` : "It's a raise that takes a form to get. Your partner puts in a bit more from each check, and their job adds some beside it."),
  plain: () => JAR.replace("a jar at work", "a jar at your partner's work").replace("When you drop in a dollar, your boss drops", "When they drop in a dollar, their boss drops"), example: () => MATCH_EXAMPLE,
  skip: ({ m: { tax: t } }) => t.partnerMatchGap >= 1 && `Nothing looks different at home, which is why it's easy to miss. Every year of leaving it is ${money(t.partnerMatchGap)} your partner's job would have paid.`,
  unfit: () => VESTS.replace("you'll leave", "they'll leave").replace("yours yet", "theirs yet").replace("if you go", "if someone goes"),
}, ["Am I getting my full match?", "What is vesting?"]);
subject("checkmatch", {
  why: () => "One line in your plan's papers settles how much is worth putting in. Until I have it right, every figure about that plan leans on a guess.",
  plain: () => JAR, example: () => MATCH_EXAMPLE,
  skip: () => "I carry on with what I have. You could be putting in too little to get all of it, and I wouldn't know to say so.",
}, ["What should I ask my employer?", "Why does my employer match?"]);
subject("starter", {
  why: () => "It breaks a loop. A surprise goes on a card, the card charges interest, and the interest eats the money you'd have saved for the next surprise.",
  plain: () => "It's a spare tire. You hope you never use it, and on the day you need one nothing else will do.",
  example: () => `A $900 car repair costs $900 if you have the cash. On a 24% card, paid off over a year, it's about ${near(payment(900, 24, 12) * 12, 10)}.`,
  skip: ({ m, s }) => (!missing(s, "cash").length && m.totals.cash >= 100 ? `Most weeks, nothing. Then something breaks that costs more than the ${money(m.totals.cash)} you have, and the rest has to be borrowed.` : "Most weeks, nothing. Then something breaks, and all of it has to be borrowed."),
  unfit: () => "Hardly ever. The one thing that goes ahead of it is a match at work, because that money can't be claimed later.",
}, ["How big should my emergency fund be?", "Where should I keep my emergency fund?"]);
const owes = ({ m }) => m.totals.totalDebt > 0;
subject("highrate", {
  why: (c) => { const top = high(c).sort((a, b) => num(b.apr) - num(a.apr))[0]; return owes(c) && (top ? `What you owe at ${pct(top.apr, 1)} grows faster than money you invest usually does. Every $100 you clear saves about ${money(num(top.apr))} for each year you'd have carried it.` : "None of yours costs more than investing might earn, so there's no fire to put out. Every dollar you pay early still earns that loan's rate, for certain."); },
  plain: (c) => high(c).length > 0 && "It's bailing out a boat with a hole in it. You can keep bailing, but once the hole is fixed, every bucket counts.",
  example: (c) => { const [a, b] = [150, 250].map((pay) => { const n = months1(5000, 22, pay); return [months(Math.round(n)), near(n * pay - 5000, 50)]; }); return owes(c) && `Owe $5,000 at 22% and pay $150 a month, and it takes ${a[0]} and about ${a[1]} of interest. Pay $250 and it's ${b[0]} and about ${b[1]}.`; },
  skip: (c) => { const y = costs(high(c)); return y >= 1 && `It costs you about ${C.fmtMoney(y / 365, 2)} a day, weekends included. None of that buys anything.`; },
  unfit: (c) => owes(c) && "When a match at work is still going unclaimed, or you have no cash at all. A true 0% offer can wait too, as long as you clear it before the offer ends.",
}, ["Pay off debt or invest?", "Avalanche or snowball?", "Should I consolidate my debt?"]);
/* Who the cash stands in for: someone's own pay, a partner's, or no pay at all. That goes by the pay and not by the date they plan to stop. */
subject("cushion", {
  why: (c) => {
    if (begun(c.m)) return "A new roof or a hospital bill can land in a year when your investments are down. With cash, you don't have to sell them to pay for it.";
    if (missing(c.s, "cash").length) return "It buys time. With it you can turn down a bad job offer, and without it you may have to take the first one.";
    const mo = c.m.liq.runwayMonths, long = mo < 1 ? "less than a month" : months(mo);
    if (noPay(c.s)) return `There's no paycheck to fill it back up, so each month of it counts for more. Right now it covers ${long} of the bills you can't skip.`;
    if (jobless(c.s)) return `If your partner's pay stopped tomorrow, your cash would get you both through ${long}. The aim is long enough to wait for good work and not the first offer.`;
    return `If your pay stopped tomorrow, your cash would get you through ${long}. The aim is long enough to ${num(c.m.p.income) + num(c.m.p.partnerIncome) > 0 ? "find the right job and not the first one" : "sit out a slow stretch without taking just any work"}.`;
  },
  plain: (c) => (begun(c.m) || noPay(c.s) ? "It's an umbrella by the door. Most days you walk past it, and once it's raining it's too late to go and buy one." : "It's time, stored as money. With it, a layoff is a few hard months. Without it, it's a few hard months and then a debt."),
  example: (c) => (begun(c.m) ? "Say the bills you can't skip are $3,000 a month, and Social Security covers $2,000 of them. Six months of the rest is $6,000." : "Say the bills you can't skip are $3,000 a month. Four months of them is $12,000. At $500 a month that takes two years, and a tax refund or two gets there sooner."),
  skip: () => "Most years, nothing. In the bad one you'd sell investments while they're down or borrow at card rates, and either costs more than the interest you gave up by holding cash.",
  unfit: (c) => (begun(c.m) ? "If a pension and Social Security cover the bills by themselves, you can aim for less. If most of your month comes out of investments, aim for more." : noPay(c.s) ? "If something else covers the bills, such as a pension or rent you collect, you can aim for less. If it all comes out of savings, aim for more." : jobless(c.s) ? "If your partner's work is very steady, you can aim for less. If that pay jumps around, aim for more." : "If your job is very steady, or a second paycheck covers the bills, you can aim for less. If your pay jumps around, aim for more."),
  good: (c) => { const { m, s } = c; return !missing(s, "cash").length && (m.liq.runwayMonths >= m.liq.targetMonths ? "Yes. More than that is fine too, though past a point the extra could be doing something else." : m.liq.runwayMonths >= 1 ? `It covers a broken car or a vet bill. It wouldn't yet cover ${begun(m) || noPay(s) ? "a year when everything goes wrong at once" : "a long search for work"}.` : "Not yet. Right now a single bad week could end up on a card."); },
}, ["Where should I keep my emergency fund?", "How big should my emergency fund be?", "How long would my cash last?"]);
subject("idle", {
  why: () => "Prices creep up, so money that sits still buys a little less each year. This part of yours has nothing to do soon, and it could at least keep up.",
  plain: () => "It's the same cash in a better drawer. You can get at it in a day or two, and you're paid while it sits there.",
  example: () => "$20,000 in a checking account at 0.1% earns $20 a year. In an insured savings account at 4%, it earns $800.",
  skip: ({ m, s }) => !missing(s, "cash").length && m.liq.extraTbillYield >= 12 && `Nothing breaks. You'd miss out on about ${money(m.liq.extraTbillYield / 12)} a month, and no statement would ever mention it.`,
  unfit: () => "When you're about to spend it, on a closing or a tax bill, or when your bank already pays a good rate. Look at your own rate first.",
}, ["Where should I keep my emergency fund?", "Are CDs a good idea?", "Should I save or invest?"]);
subject("savers", {
  why: () => "It's help with saving for people whose income is on the modest side, and it's only paid for years when you save something.",
  plain: () => "Think of it as a small match from Washington. You go first, and they add to it.",
  example: ({ m }) => (m.tax.year > 2026 ? "Someone in the full range puts $1,000 in an IRA. After they file, $500 more is paid into an account for them." : "Someone in the top range puts $1,000 in an IRA and owes $900 of tax. They get $500 back, so they owe $400."),
  skip: () => "You'd have the cash to use now. This year's help would be gone, because it can't be claimed for a year you didn't save.",
  unfit: () => "If you'd need the money back soon. Taking retirement money out in the years around it can shrink what you get.",
}, ["Do I get the Saver's Match?", "401(k) or IRA?"]);
const old = ({ m }) => num(m.p.age) >= 65;   // on Medicare, when nothing more can go into an HSA
subject("hsa", {
  why: (c) => !old(c) && "You'll spend money on doctors sooner or later. This lets you do it before tax takes its share, and whatever is left at 65 can be spent on anything, taxed like a 401(k).",
  plain: (c) => !old(c) && "Think of a wallet kept for doctors, dentists and the pharmacy. Whatever you don't spend this year is still in there next year.",
  example: (c) => !old(c) && `A $200 dentist bill paid from a normal paycheck in the 22% bracket takes about ${near(200 / (1 - 0.22 - 0.0765), 5)} of pay, once tax is out. From an HSA filled at work, it takes $200.`,
  skip: (c) => !old(c) && `You'd pay for the same doctors with money that's been taxed. ${c.m.tax.year}'s room closes at the tax deadline in April ${c.m.tax.year + 1}, and you can't go back for it.`,
  unfit: (c) => !old(c) && "If a plan with a lower deductible suits your health better, don't choose the plan for the account. If a few thousand dollars of bills would hurt, build cash first.",
}, ["Does my HSA roll over?", "How do I pick a health plan?", "What are this year's contribution limits?"]);
subject("ira", {
  why: () => "It's a retirement account that has nothing to do with your job. It comes with you when you leave, and you choose what goes in it.",
  plain: () => "A plan at work is a cafeteria with a set menu. An IRA is the grocery store down the road, and there's a tax break at both.",
  example: () => `$500 a month for 25 years, growing 5% a year after inflation, comes to about ${near(saved(500, 25), 1000)}. Only $150,000 of that is what you put in.`,
  skip: () => "Nothing happens right away, and that's the trouble with it. Each year's room closes at the tax deadline the next April, and you can't go back for it.",
  unfit: (c) => (free(c) ? "If a match at work or a high-rate card is still waiting for the money, or if you'll be spending it within a year or two." : "If you'd need the growth before 59½, or if a match at work or a high-rate card is still waiting for the money."),
}, ["Roth or pre-tax?", "401(k) or IRA?", "Can I use a Roth IRA?"]);
subject("fill401", {
  why: () => "It comes out before you ever see it, so you decide once and not every month. Few people with a job get a bigger tax break than this one.",
  plain: () => "Tax usually takes its cut before you get to invest. In here the whole dollar goes to work first, and with pre-tax money the tax waits until you take it out.",
  example: () => "In the 22% bracket, $1,000 more going in before tax makes your take-home pay about $780 smaller over the year. All $1,000 is invested.",
  skip: ({ m }) => `You'd have more to spend now. What you give up is ${m.tax.year}'s room, which doesn't carry over to next year.`,
  unfit: (c) => (free(c) ? "If the budget is tight, or a high-rate card is waiting. Take care of those first." : "If the budget is tight, or you'll want the money before 59½. A brokerage account has no such break, but you can take from it any day."),
}, ["How much should I put in my 401(k)?", "Roth or pre-tax?", "What are this year's contribution limits?"]);
subject("gap", {
  why: (c) => { const { m, s } = c, y = ahead(c), some = !missing(s, "retirement").length && m.goal.fundedPct > 0 && m.goal.fundedPct < 100 ? `What you're building would cover about ${pct(m.goal.fundedPct)} of enough. ` : ""; return begun(m) ? "" : y >= 8 || !some ? some ? some + "Months are the cheap way to make up the rest, because each one has years to grow." : "Money you add now has years to grow, so a small amount each month does what a large one would have to do later." : some + "There isn't long left for growth to do the work, so what you add and the day you pick matter more."; },
  plain: () => "It's a long walk. Set off a little sooner or walk a little faster, and you get to the same place.",
  example: () => `$200 a month for 30 years, growing 5% a year after inflation, comes to about ${near(saved(200, 30), 1000)}. Start ten years later and it takes about ${near((saved(200, 30) / saved(200, 20)) * 200, 5)} a month to get there.`,
  skip: ({ m }) => !begun(m) && "You'd get there with less. That can mean a smaller budget, a few more years of work or a part-time job early on, and plenty of people choose one of those.",
  unfit: () => "If the money would have to come off a card or out of your emergency cash. Moving your date by a year can do the same job.",
}, ["How do I get to 80%?", "How can I save more each month?", "How much do I need to retire?"]);
subject("fees", {
  why: ({ m, s }) => { const y = missing(s, "networth").length ? 0 : m.totals.totalInvestments * m.fee.pct / 100; return y >= 12 ? `Nobody sends you a bill for this one. It's taken out of your funds a little every day, about ${money(y / 12)} a month at today's balance.` : "Nobody sends you a bill for this one. It's taken out of the fund a little every day, before you see the return."; },
  plain: () => "Two buses follow the same route, and one charges more every year you ride. Broad index funds own nearly the same companies, so the cheap seat gets you there with more left.",
  example: () => { const [a, b] = [0.05, 0.75].map((f) => near(1e5 * (1 + (5 - f) / 100) ** 25, 1000)); return `$100,000 left alone for 25 years at 5% grows to about ${a} with a 0.05% fee. With a 0.75% fee it's about ${b}.`; },
  skip: ({ m }) => (begun(m) ? "It keeps coming out in good years and bad ones, on top of whatever you spend." : "It takes the same share of a bigger pile each year, so the dearest years are the last ones before you stop."),
  unfit: () => "If selling would bring a big tax bill in an account that isn't for retirement. Inside a 401(k) or an IRA, switching isn't taxed.",
}, ["What are fees costing me?", "Should I open a brokerage window?", "How do I choose funds?"]);
subject("window", {
  why: () => "The menu in your plan was picked for everyone who works there. A window lets you shop outside that menu while the money stays inside the plan.",
  plain: () => "It's being allowed to bring your own lunch to the company cafeteria. You choose what's in it and it often costs less, but nobody cooks it for you.",
  example: () => "On $200,000, funds at 0.60% cost $1,200 a year. Index funds at 0.05% cost $100, and with $100 for the window that makes $200.",
  skip: () => "You stay with the funds your plan offers. That's fine if they're cheap, or if you like having someone else choose the mix.",
  unfit: () => "If you'd rather not look after it. Nothing in there adjusts itself unless you buy a fund that does. With a small balance, the flat fee can cost more than it saves.",
}, ["What are the downsides of a window?", "What does a window cost?", "What would I hold in a window?"]);
subject("onestock", {
  why: (c) => done(c) ? "Good companies have bad years too, and there's no pay coming in to make up for one." : "Good companies have bad years too. If this one is also where you work, the same bad year could reach your job and your savings together.",
  plain: () => "It's a table with one thick leg. It stands up very well until something happens to that leg.",
  example: () => "Half of $100,000 is in one company, and it falls 60%. That's $30,000 gone. With a tenth in it, the same fall costs $6,000.",
  skip: () => "You might do very well. You'd be leaning on one company's luck for money you mean to live on.",
  unfit: () => "If selling now would bring a large tax bill, spread it over a few years, or leave it alone and send new money elsewhere.",
}, ["Should I sell my RSUs?", "How are capital gains taxed?", "Is my mix right?"]);
const tight = ({ m }) => m.goals.monthlyTotal > Math.max(0, m.totals.monthlySurplus) + 25;   // the step's own test
subject("goals", {
  why: (c) => tight(c) && `Everything you're saving up for${c.m.goals.monthlyTotal - c.m.goals.goalsMonthly >= 1 ? ", college included," : ""} wants a piece of the same leftover money, and all together that's more than there is.`,
  plain: (c) => tight(c) && "It's friends sharing one pizza. Somebody waits for the next one, or the slices get thinner.",
  example: () => "$12,000 due in a year takes $1,000 a month. Give it two years and it takes $500.",
  skip: (c) => tight(c) && "They all run a little late, or the nearest one ends up on a card.",
  unfit: (c) => tight(c) && "If more money is on its way, from a raise or a loan that's about to end, you can leave the dates where they are.",
}, ["How are my goals going?", "How can I save more each month?"]);
subject("life", {
  why: (c) => (paid(c) ? "This one isn't for you. It's for whoever would have to keep the lights on without your pay." : "This one isn't for you. It's for whoever would have less to live on without you."),
  plain: (c) => (paid(c) ? "It's hiring an understudy for your paycheck, until the day nobody needs one." : "It's a bridge for the people you'd leave behind, for as long as they'd need one."),
  example: () => "Someone brings home $60,000 a year, and their children need another ten years. $600,000 would stand in for that pay until they're grown.",
  skip: () => "Most likely nothing, and that's why cover for a set number of years is fairly cheap. If the worst did happen, your household would have to manage on what you've saved.",
  unfit: (c) => (paid(c) ? "If nobody lives on your pay, or they could already manage on what you've saved." : "If they could already manage on what you'd leave behind."),
}, ["Do I need life insurance?", "Should I get whole life insurance?", "What happens if I die early?"]);
subject("disability", {
  why: (c) => { const p = c.m.p, y = ahead(c), pay = num(p.income) + num(p.seIncome), sum = pay * y; return missing(c.s, "retirement").length || y < 2 || !pay ? "Most of what a working household lives on is pay that hasn't come in yet, and that's the part nobody thinks to insure." : `You have about ${plural(y, "year")} of pay ahead of you, something like ${short(sum)}. ${sum > c.m.totals.grossAssets ? "That's more than everything you own today, and it's easy to forget to insure." : "Your plan counts on all of it coming in."}`; },
  plain: () => "Life insurance is for when you're gone. This is for when you're still here and can't work.",
  example: () => "On $6,000 a month of take-home pay, cover for 60% of it pays $3,600. Rent and food might fit in that. Saving probably wouldn't.",
  skip: ({ m, s }) => (jobless(s) ? "" : num(m.p.partnerIncome) > 0 ? "You'd both be living on your partner's pay, with your cash filling in and Social Security's disability checks if you qualified." : num(m.p.age) >= 67 ? "You'd live on Social Security and what you've saved. Cover for lost pay is hard to buy at this age, and what's left to protect is a few years of it." : missing(s, "cash").length ? "You'd live on your cash for as long as it held out, and then on Social Security if you qualified." : `You'd live on your cash, which covers ${lasts(m.liq.runwayMonths)} of the bills you can't skip, and then on Social Security if you qualified.`),
  unfit: () => "If you could stop working today and be all right, or if your job already covers most of your pay.",
}, ["What if I get sick?", "Do I need life insurance?"]);
subject("room", {
  why: () => "A month that ends near zero leaves nothing to build with, however good the rest of the list is. This step is the one that pays for the others.",
  plain: () => "It's a bucket with a leak. You can pour faster or patch the hole, and patching is usually quicker.",
  example: () => "Going from a $60 phone plan to a $25 one and dropping a $15 app is $50 a month, or $600 a year. A new quote for car insurance can do as much.",
  skip: () => "It comes out of cash first and lands on a card later. From then on the interest makes every month a little harder.",
  unfit: () => "If last month was a one-off, or if the pay or spending I have for you is wrong. Fix those before you cut anything.",
}, ["Where does my money go?", "How can I save more each month?", "How do I stick to a budget?"]);
subject("spendless", {
  why: ({ m, s }) => { const y = missing(s, "retirement").length ? 0 : m.mc.endAge - num(m.p.age); return y >= 5 ? `What you have needs to cover about ${plural(Math.round(y), "more year")}. A smaller bite now leaves more behind to grow for the later ones.` : "A smaller bite now leaves more behind for the later years."; },
  plain: () => "It's the same cake with more guests than you planned for. Slightly thinner slices and everybody gets some.",
  example: () => { const last = (each) => Math.floor(-Math.log(1 - (5e5 * 0.03) / each) / Math.log(1.03)); return `$500,000 growing 3% a year after inflation lasts about ${last(30000)} years at $30,000 a year. At $25,000, it lasts about ${last(25000)}.`; },
  skip: () => "Nothing changes this year. The risk is running low late in life, when it's hardest to do anything about it.",
  unfit: () => "If your spending will drop by itself, say when a loan ends, or if you'd sell your home later. I only know what you've entered.",
}, ["How much can I spend?", "When would I run out of money?", "Which account should I withdraw from first?"]);
subject("spare", {
  why: ({ m, s }) => { const v = missing(s, "cash").length ? 0 : cashFlow(m).free; return v >= 10 ? `About ${near(v, 10)} a month of yours has nowhere to be. Money like that tends to get spent without anyone deciding to.` : "Money with nowhere to be tends to get spent without anyone deciding to."; },
  plain: () => "It's water running past the garden. All this does is point the hose.",
  example: () => `$300 a month for 20 years, growing 5% a year after inflation, comes to about ${near(saved(300, 20), 1000)}. Left in a checking account, it's $72,000 that buys less every year.`,
  skip: () => "Nothing goes wrong. It piles up in checking or drifts into spending, and your plan stays where it is.",
  unfit: () => "If a big cost is coming that I don't know about, or you sleep better with more in the bank. Keep some back.",
}, ["What should I do with my spare money each month?", "Should I save or invest?", "Where should my next $500 go?"]);
subject("will", {
  why: () => "If you don't say who gets what, your state has a list and goes down it. Someone from a court then runs the whole thing.",
  plain: () => "It's a note to the people you leave behind, written so that a court has to follow it.",
  example: () => "Two people live together for twenty years and never marry. One dies with no will. In most states, the other one inherits nothing.",
  skip: () => "It won't matter until the day it does. Then it's your family's job to sort out, and that can take months.",
  unfit: () => "If nearly everything you own already passes to someone by name, a will has less left to do. It's still where parents name a guardian.",
}, ["What paperwork do I need?", "Do I need a trust?", "Who should be my beneficiary?"]);
subject("guardian", {
  why: () => "If both parents are gone, a judge chooses who raises the children. This is how you tell the judge who you'd want.",
  plain: () => "It's the emergency contact form from school, for the biggest emergency there is.",
  skip: () => "A court decides, usually among relatives, and they may not agree with each other or with you.",
}, ["What paperwork do I need?", "Do I need life insurance?"]);
subject("beneficiary", {
  why: () => "These forms win. If an old one still has an ex or a parent on it, that's who gets the account, whatever you've written since.",
  plain: () => "It's the name on the envelope. The letter inside can say anything, but the envelope decides where it goes.",
  example: () => "Someone divorces, marries again and writes a new will, but the form on an IRA still names the first spouse. The first spouse may well get the IRA.",
  skip: () => "An account with nobody named on it can end up in court. That's slower, and it can leave your family with fewer choices about the tax.",
  unfit: () => "If you've looked at them since the last marriage, divorce, birth or death in the family, there's nothing to do.",
}, ["Who should be my beneficiary?", "What paperwork do I need?"]);
subject("poa", {
  why: () => "If you're in a hospital bed, the mortgage is still due, and your bank won't talk to your family about it without this.",
  plain: () => "It's a spare key to your finances, given to one person you trust.",
  skip: () => "Your family would have to ask a court for permission to act for you, while the bills keep coming.",
  unfit: () => "If nobody comes to mind that you'd trust with all of it, don't rush. You can limit what it covers.",
}, ["What paperwork do I need?"]);
subject("directive", {
  why: () => "It answers what a doctor would otherwise have to ask your family on the worst day of their lives, so nobody has to guess.",
  plain: () => "It's your voice, saved for a day when you can't use it.",
  skip: () => "State rules decide who speaks for you, and that person may not know what you'd have wanted.",
}, ["What paperwork do I need?"]);
subject("rate", {
  why: () => "A loan at 0% and a loan at 25% call for opposite moves, and I can't tell which kind this is.",
  plain: () => "It's the price tag. I can see how much you're carrying, just not what it costs to carry.",
  skip: () => "I can't rank it against the rest, so a costly one could be sitting there and I'd never bring it up.",
}, ["How much interest am I paying?", "Which debt should I pay first?"]);
subject("blank", {
  why: () => "I'd rather ask than make something up. Anything that leans on a blank stays blank until you fill it in.",
  plain: () => "It's asking for directions without saying where you are.",
  skip: () => "The rest keeps working. The parts that need it just stay quiet.",
}, ["What haven't I told you?", "Is my data private?"]);

/* ---------- Figures ---------- */
subject("networth", {
  why: ({ m, s }) => { const w = m.totals.netWorth; return !missing(s, "networth").length && w < 0 ? `Sell everything you own today, put it all toward what you owe, and there'd still be ${money(-w)} left to pay.` : "Sell everything you own today and pay back everyone you owe. This is about what you'd be holding, less any tax that came due."; },
  plain: ({ m }) => (begun(m) ? "It's a photo, and a photo can't show which way you're walking. Once you live on savings, a slow walk down is what they're for." : "It's a photo, and a photo can't show which way you're walking. Whether the next one is higher matters more than this one."),
  example: () => "A $300,000 home with $220,000 still owed on it adds $80,000. A $25,000 car with a $28,000 loan takes away $3,000.",
  good: ({ m, s }) => (missing(s, "networth").length ? "" : m.totals.netWorth < 0 ? "Below zero is common early on, with student loans or a new mortgage. What you want to see is it climbing." : "There's no pass mark. Against other people it depends a lot on age, so your own last figure is the fairer test."),
  moves: () => "Paying down a debt lifts it just as much as saving the same amount. Markets push it around too, and that part isn't up to you.",
}, ["How do I compare to other people?", "How much should I have saved by now?"]);
subject("odds", {
  why: () => "It isn't a grade for how well you've done. It's how often this one plan would hold up if everything about you stayed the same and only the markets were different.",
  plain: () => "It's a weather forecast for your money. A forecast can't promise you a dry day, but it does tell you whether to pack a coat.",
  example: () => "Two people retire with the same savings. One gets three bad years first and the other gets three good ones. The first can run short while the second never does, and the average return can be the same.",
  good: (c) => { if (!ok(c, "retirement")) return ""; const o = c.m.mc.successRatePct, out = begun(c.m); return o >= 95 ? "It's about as safe as a plan gets. You may have room to spend more or give some away." : o >= 80 ? "Yes. A few of those futures still run short, and you'd see one coming in time to trim a little." : o >= 55 ? "It's in between. The plan holds up in ordinary markets and not yet in rough ones." : o >= 30 ? "Not yet. Too many of those futures run short, so something in the plan has to give." : `No. Most of those futures run out, so a small change won't do it. ${out ? "It would take living on a good deal less, or more money coming in." : "It would take stopping later, living on a good deal less, or some of both."}`; },
  moves: (c) => (begun(c.m) ? `What you spend each year moves it most now. After that it's ${claimed(c) ? "" : "when Social Security starts and "}how much you hold in stocks.` : "Usually when you stop and what you'll spend after that. How much you save counts for more the further off it is."),
}, ["How do I get to 80%?", "What if the market crashes?", "Why are my odds so low?"]);
/* What a month leaves (left), and what's still free after the saving and extra payments already planned (free). They're two figures, so each goes by its own. */
const over = (key) => {
  const v = (c) => (missing(c.s, "cash").length ? null : cashFlow(c.m)[key]), under = (c) => v(c) !== null && v(c) < 0;
  return {
    why: (c) => (!under(c) ? "It's how much you could move somewhere else tomorrow without living any differently." : done(c) ? "It's how much a month takes out of what you've saved." : "It's how much has to be cut, or earned on top, before a month pays for itself."),
    plain: (c) => `Each month's money passes along a row of hands: tax, rent, food, fun and savings. ${!under(c) ? "This is what the last hand is still holding." : done(c) ? "The last hand comes up empty, so it reaches into your savings." : "The last hand comes up empty, so it reaches into your savings or for a card."}`,
    good: (c) => { const x = v(c), home = x === null ? 0 : cashFlow(c.m).home; return x === null || done(c) ? "" : x < 0 ? "No. You're behind by that much each month, and it's coming from somewhere, usually cash or a card." : home > 0 && `It's about ${pct((x / home) * 100)} of what you take home. Any steady amount is worth having, and where it goes counts for more than its size.`; },
    moves: () => "Housing, cars and debt payments are the big ones. It takes a lot of small cuts to match one of those.",
  };
};
const MONTH = ["What should I do with my spare money each month?", "How can I save more each month?", "Where does my money go?"];
subject("leftover", over("left"), MONTH); subject("free", over("free"), MONTH);
subject("takehome", {
  why: (c) => { const { m, s } = c, t = m.tax, all = t.householdGross + t.pensionNowAnnual + t.taxFreeAnnual; return !missing(s, "taxes").length && t.householdGross > 0 ? `Of every $100 ${paid(c) ? "you earn" : "that comes in"}, about ${money(Math.min(100, (t.estTakeHomeAnnual / all) * 100))} reaches your bank account. Tax and what you chose to set aside take the rest.` : "It's the part of your income that reaches your bank account."; },
  plain: () => "What comes in is the price on the menu. This is what you have left once the tip and the tax are on the bill.",
  example: () => "Two people both earn $70,000. One puts $7,000 in a pre-tax plan and takes home less, but by well under $7,000, because their tax falls too.",
  moves: (c) => paid(c) && "Saving before tax lowers it by less than you put in. A new W-4 only changes when you pay, and not how much you owe for the year.",
}, ["Why is my take-home pay so low?", "How do I change my W-4?", "What are my taxes?"]);
subject("tax", {
  why: (c) => { const { m, s } = c, y = m.tax, all = taxedOn(y).amount, share = all > 0 ? taxBill(y) / all : 0; return !missing(s, "taxes").length && share > 0.01 && share < 1 ? `If you paid it all first, every dollar that comes in until about ${new Date(y.year, 0, 1 + Math.round(share * 365)).toLocaleDateString("en-US", { month: "long", day: "numeric" })} would go to tax. After that, the year would be yours.` : done(c) ? "It's what the year's income costs you. With no pay, that's mostly what you take out of pre-tax accounts." : noPay(c.s) ? "It's what the year's income costs you. With no pay coming in, there may be little to tax." : "It's the income tax on a year of pay, with Social Security and Medicare on top."; },
  plain: (c) => (done(c) ? "It's a toll at one gate. Money from a pension or a pre-tax account goes through it, and cash you already have walks around." : "It's a few bills in one envelope. The part for Social Security and Medicare starts with your first dollar, and income tax only starts once you're past your deduction."),
  example: (c) => (done(c) ? "Take $30,000 out of a pre-tax account, and it's income that year. Take it out of a savings account or a Roth, and it isn't." : "Give someone a $1,000 raise in the 22% bracket. Federal income tax takes $220 and Social Security and Medicare take about $77. They keep around $700, before any state tax."),
  moves: (c) => (done(c) ? "Where the money comes from. Taking less from pre-tax accounts in a year brings it down." : "Money that goes into a pre-tax plan or an HSA brings it down this year. A raise pushes it up, but always by less than the raise."),
}, ["Why do I pay so much tax?", "Roth or pre-tax?", "Should I itemize?"]);
subject("bracket", {
  why: ({ m, s }) => { const r = m.tax.combinedMarginalPct; return !missing(s, "taxes").length && r > 0 ? `Earn another $100 and about ${money(r)} of it goes to income tax. That's the price of your next dollar, and most of the ones before it cost less.` : "It's the price of your next dollar, and most of the ones before it cost less."; },
  plain: () => "Pour your income into a row of buckets. The first is taxed lightly and each one after it a bit more. Only what reaches the last bucket pays its rate.",
  example: () => "Go $1,000 over the line into the 22% bracket, and that $1,000 is taxed $220. Every dollar under the line is taxed just as it was.",
  moves: () => "Your income and how you file. Saving before tax can pull your last dollars back into a lower bracket.",
}, ["Why do I pay so much tax?", "Roth or pre-tax?", "How is my bonus taxed?"]);
subject("pretax", {
  why: (c) => !done(c) && "You asked the IRS to look away from part of this year's income. This is what that kept in your pocket.",
  plain: () => "It's a tax bill with a later due date, and the money gets to grow while you wait.",
  example: () => "In the 22% bracket, $5,000 saved before tax cuts this year's bill by $1,100. If you're in the 12% bracket when it comes out, the tax on that $5,000 is $600.",
  moves: () => "More into a 401(k) or an HSA raises it. Going Roth lowers it, because that money is taxed today and never again.",
}, ["Roth or pre-tax?", "How will my retirement income be taxed?"]);
subject("projected", {
  why: () => "It's where a smooth road would take you, with the same growth every single year. Real years bounce around it.",
  plain: () => "It's the arrival time on a map when you set off. Traffic will change it, so it's worth checking again now and then.",
  example: () => "$100,000 growing 5% a year is about $163,000 after ten years. If those same years go up 20% and down 10% by turns, you land somewhere else, and that's why I run hundreds of versions as well.",
  good: (c) => { const g = c.m.goal; if (!ok(c, "retirement") || begun(c.m)) return ""; return g.projected >= g.targetNestEgg ? "Yes. It's past what your spending calls for, so you have some slack." : `It gets you about ${pct((g.projected / Math.max(1, g.targetNestEgg)) * 100)} of the way to what your spending calls for.`; },
  moves: (c) => { const g = c.m.goal, x = g.projected > 0 ? 100 - (c.m.totals.totalInvestments / g.projected) * 100 : 0; return ok(c, "retirement") && !begun(c.m) && x >= 5 ? `Time, mostly. ${x >= 99 ? "Nearly all" : `About ${pct(x)}`} of it isn't there yet, and it comes from growth and from what you keep adding.` : "How much you hold, how long it grows and what you add or take out."; },
}, ["How much do I need to retire?", "What if I stop saving?", "What return do you assume?"]);
subject("range", {
  why: ({ m, t }) => (/poor/.test(t) ? "Line up every ending from worst to best. Nine in ten of them beat this one, so it's a rough draw and not the end of the world." : `Line up all ${m.mc.runs} endings from worst to best. This is the one standing in the middle.`),
  plain: () => "It's like asking how long a drive takes. There's a usual answer and a bad-traffic answer, and you plan so that the second one is still all right.",
  example: () => "Ten people invest the same amount for 20 years in ten different stretches of history. The fifth or sixth from the top is the middle, and the last one had the poor markets.",
  moves: () => "A calmer mix brings the good and bad endings closer together. It usually pulls the middle one down a bit too.",
}, ["What if the market crashes?", "Is my mix right?", "What are my odds?"]);
subject("enough", {
  why: (c) => (ok(c, "retirement") && c.m.goal.lateDraw > 0 ? `It's a pile big enough to hand you about ${money(c.m.goal.lateDraw / 12)} a month without shrinking too fast. Social Security and any pension come on top.` : "It's a pile big enough to pay for what your other income won't, without shrinking too fast."),
  plain: () => "Think of a fruit tree. You live on the fruit, and this is how big the tree has to be.",
  example: () => "Say you'd need $40,000 a year from savings. At 4% a year, that takes $1,000,000. If Social Security paid $20,000 of it, you'd need half as much.",
  good: (c) => { const g = c.m.goal; return !ok(c, "retirement") ? "" : g.projected >= g.targetNestEgg ? "You're on the right side of it, so the pressure is off." : `You're about ${short(g.targetNestEgg - g.projected)} away from it${begun(c.m) ? "" : " on today's course"}. It's a guide and not a cliff.`; },
  moves: (c) => { if (!ok(c, "retirement")) return ""; const p = c.m.p, less = num(p.goalAnnualSpend) - 1200, off = less > 0 ? c.m.goal.targetNestEgg - model({ ...c.s, profile: { ...p, goalAnnualSpend: less } }).goal.targetNestEgg : 0; return off >= 1000 && `Your spending. Living on $100 a month less takes about ${near(off, 1000)} off it.`; },
}, ["How much can I spend in retirement?", "Is $1 million enough to retire?", "How will my retirement income be taxed?"]);
subject("draw", {
  why: () => "Once pay stops, some of each year is covered by checks that arrive on their own. Your savings pick up whatever those don't reach.",
  plain: () => "It's how much you take from the well each year. Rain fills it back up a little, so the trick is not to drink faster than it rains.",
  good: (c) => { const g = c.m.goal, r = g.projected > 0 ? (g.netSpendFromPortfolio / g.projected) * 100 : 0; return !ok(c, "retirement") || !(r > 0.05) ? "" : `It's about ${pct(r, 1)} of your savings in the first year. Around 4% is the usual comfort zone. ${r > 4.5 ? "Yours is over it, which can work for a few years if more income is about to start." : "Yours is inside it."}`; },
  moves: (c) => (claimed(c) ? "What you spend. Having the house paid off helps too, because that payment never comes back." : "A later start for Social Security makes it smaller for good. So does having the house paid off."),
}, ["When should I claim Social Security?", "Which account should I withdraw from first?", "How much can I spend?"]);
subject("spend", {
  why: (c) => (ok(c, "retirement") ? `Live on that much, and in about 85 of 100 stretches of markets there's still money at ${c.m.mc.endAge}. Live on more, and there are fewer.` : "It's the most you could live on and still have good odds of never running out."),
  plain: () => "It's a speed limit and not a target. You can go slower, and you can go over for a while if you ease off later.",
  example: () => "Take a $1,000,000 pile. At 4% that's $40,000 a year, or about $3,300 a month, with Social Security added on top.",
  moves: (c) => (begun(c.m) ? `Markets, mostly, so look at it again each year.${claimed(c) ? "" : " Claiming Social Security later raises it too, because that check lasts as long as you do."}` : claimed(c) ? "Stopping later raises it, because there are fewer years to pay for. Markets move it too, so look at it again each year." : "Stopping later raises it, and so does claiming Social Security later, because that check lasts as long as you do."),
}, ["What are my odds?", "Which account should I withdraw from first?", "What about inflation?"]);

/* ---------- Questions people ask ---------- */
subject("roth", {
  plain: () => "It's the same money growing the same way. All you're choosing is which year you'd like to be taxed in.",
  example: () => "$1,000 of pay grows to four times its size. Before tax, that's $4,000, and 12% off the end leaves $3,520. As Roth, 22% comes off first, and the $780 left grows to $3,120. Swap the two rates and Roth wins.",
  unfit: () => "Roth fits when you expect a higher rate later. Before tax fits a high-paying year. If you can't tell, half and half means you're never completely wrong.",
}, ["Should I convert to Roth?", "How will my retirement income be taxed?", "What tax bracket am I in?"]);
subject("socialsecurity", {
  plain: (c) => !claimed(c) && "It's a paycheck that gets bigger the longer you leave it alone, up to 70, and then it keeps coming for as long as you do.",
  example: (c) => !claimed(c) && "Say the check would be $2,000 at 67. It's $1,400 if you start at 62 and $2,480 at 70. By about 80 both have paid out the same, and from there the later one is ahead.",
  unfit: (c) => !claimed(c) && "Starting early is fair if your health is poor or you need the money. In a couple, the bigger check is the one worth waiting on, because whoever lives longer keeps it.",
}, ["How much Social Security will I get?", "Will Social Security run out?", "Is Social Security taxed?"]);
subject("mix", {
  plain: () => "Stocks are the engine and bonds are the brakes. How much of each you want depends on how soon you need to stop.",
  example: () => { const fell = (us, bond) => near(1e5 + C.stressTest({ us, intl: 0, bond, cash: 0, crypto: 0 }).find((x) => x.id === "y2008").dollars, 1000); return `Put $100,000 through a year like 2008. All in US stocks, it ends near ${fell(1e5, 0)}. With half in bonds, it ends near ${fell(5e4, 5e4)}.`; },
  unfit: () => "If a big drop would make you sell, hold fewer stocks than the target says. A mix you can sit through beats one that only looks good on paper.",
}, ["What if the market crashes?", "Why do I need bonds?", "Am I taking too much risk?"]);
subject("crash", {
  plain: () => "Falling prices are a sale if you're still buying. They're only a problem if you have to sell that week.",
  example: () => "Fall 30% and you need to climb 43% to get back. $100,000 becomes $70,000, and $70,000 has to grow by $30,000. That's why money you need soon stays out of stocks.",
  moves: () => "Time and cash. With a few years of spending kept out of stocks, you never have to sell at the bottom.",
}, ["Should I sell when markets drop?", "Is my mix right?", "How much could I lose?"]);
subject("inflation", {
  plain: () => "It's a slow leak. At 3% a year, what costs $100 today costs about $134 in ten years.",
  example: () => "A household that lives on $4,000 a month today would need about $7,200 a month in 20 years to live the same way, with prices up 3% a year.",
  moves: () => "You can't, but you can own things that tend to rise with it, such as stocks and a home with a fixed loan. Social Security goes up with prices too.",
}, ["What return do you assume?", "Should I save or invest?"]);
subject("investing", {
  plain: () => "You buy a small piece of thousands of businesses, and they go to work while you do something else.",
  example: () => `$200 a month for 30 years, growing 5% a year after inflation, comes to about ${near(saved(200, 30), 1000)}. You'd have put in $72,000.`,
  unfit: () => "If you'll need the money within about five years, or there's a high-rate card to clear. Stocks can stay down for years at a time.",
}, ["Should I save or invest?", "Is my mix right?", "401(k) or IRA?"]);
subject("loan", {
  plain: () => "Every extra dollar earns exactly your loan's rate, guaranteed. Investing might beat that, and it might not.",
  example: () => "An extra $1,000 on a 6% loan saves about $60 for each year it would have been owed. On a 3% loan, it saves $30.",
}, ["Pay off debt or invest?", "Which debt should I pay first?", "When will I be debt-free?"]);
const owesHome = ({ m }) => m.totals.mortgageBalance > 0;
subject("mortgage", {
  plain: (c) => owesHome(c) && S.loan.ways.plain(),
  example: (c) => { const pay = payment(25e4, 6, 360), n = months1(25e4, 6, pay + 200); return owesHome(c) && `On $250,000 at 6% for 30 years, an extra $200 a month ends the loan about ${Math.round((360 - n) / 12)} years early and saves about ${near(pay * 360 - (pay + 200) * n, 1000)} of interest.`; },
  unfit: (c) => owesHome(c) && "If your rate is low, if it would drain your cash, or if there's still a match to claim. Money in the walls is slow to get back out.",
}, ["15 or 30 year mortgage?", "Pay off debt or invest?", "Will my mortgage be gone when I retire?"]);
subject("house", {
  plain: () => "The loan payment is where it starts. Property tax, insurance and repairs come along with it, and you never get those back.",
  example: () => `A $350,000 home with 10% down leaves $315,000 to borrow. At 6.5% for 30 years, that's about ${near(payment(315e3, 6.5, 360), 10)} a month before tax, insurance and repairs.`,
  unfit: () => "If you might move within about five years, renting often comes out ahead, because the costs of buying and selling eat the gain.",
}, ["How much do I need for a down payment?", "Should I rent or buy?", "15 or 30 year mortgage?"]);
subject("car", {
  plain: () => "A car is a thing you use up, like shoes. The less it costs you to get around, the more there is for everything else.",
  example: () => { const f = (n) => { const x = payment(3e4, 7, n); return `${money(x)} a month and about ${near(x * n - 3e4, 100)} of interest`; }; return `$30,000 at 7% over six years is ${f(72)}. Over four years it's ${f(48)}.`; },
  unfit: () => "If the old one is unsafe or keeps leaving you stranded, a repair bill isn't the cheap choice any more.",
}, ["Should I lease or buy a car?", "Pay cash or finance a car?", "Should I keep my old car?"]);
subject("college", {
  plain: () => "It's a jar with a label on it. What grows in there isn't taxed as long as it pays for school. Use it for something else, and the growth is taxed with 10% on top.",
  example: () => `$200 a month from birth to 18, growing 5% a year after inflation, comes to about ${near(saved(200, 18), 1000)} toward it.`,
  unfit: () => "If a high-rate card is waiting. A school can cost less than its price tag, and plenty of families cover a year or two and not all four.",
}, ["Save for college or retirement?", "How much should I save for college?", "What is a Trump account?"]);
subject("before65", {
  plain: ({ m }) => num(m.p.age) < 65 && "Medicare opens its doors at 65. If you stop before that, you buy the health plan your job used to give you.",
  example: ({ m }) => num(m.p.age) < 65 && num(m.p.preMedicareYearly) > 0 && `Stop at 62 and there are three years to cover. At ${money(m.p.preMedicareYearly)} a year, that's ${money(num(m.p.preMedicareYearly) * 3)} a person before any help with the price.`,
  moves: ({ m }) => num(m.p.age) < 65 && "Your income on paper. The lower it is, the more help you get with the price, and living on cash or Roth money for those years keeps it low.",
}, ["When can I get Medicare?", "How much does Medicare cost?"]);
subject("care", {
  plain: () => "It's help with everyday things, like dressing or getting around. Family does a lot of it, and about half of people never pay for any.",
  example: () => `Three years in assisted living at the 2025 median is about ${near(C.CARE.cost * 3, 1000)} in today's dollars, on top of the usual spending. Many people need less, and some need more.`,
  unfit: () => "Insurance for it suits people in the middle. With a lot saved you can pay for care yourself, and with very little, Medicaid may step in.",
}, ["What if I get sick?", "What are my odds?"]);
subject("rmd", {
  plain: () => "The tax break on pre-tax money was a delay, and not a gift. In your seventies the IRS starts to collect.",
  example: () => `At 75, you divide your balance by ${C.IRS_TABLE_III[75]}. For $500,000 that's about ${near(5e5 / C.IRS_TABLE_III[75], 100)} to take out that year, and it's taxed as income.`,
  moves: () => "Moving some to Roth in low-income years leaves less for the rule to work on later.",
}, ["Should I convert to Roth?", "How will my retirement income be taxed?"]);
subject("withdraw", {
  plain: () => "Picture three jars: taxed already, taxed when you open it, and never taxed again. Dipping into more than one lets you choose how much income shows up each year.",
  example: () => "Someone needs $60,000. All of it from a pre-tax account is $60,000 of income. Half from there and half from a Roth is $30,000 of income, for the same groceries.",
  unfit: () => "If this is an unusually low-income year, it can pay to take pre-tax money first, while it's taxed lightly.",
}, ["How will my retirement income be taxed?", "When do required withdrawals start?", "Should I convert to Roth?"]);
subject("retireage", {
  plain: ({ m }) => !begun(m) && "One more year of work does three jobs at once. There's another year going in, another year of growth and one year less to pay for.",
  example: ({ m }) => !begun(m) && "Spend $50,000 a year and work one more. That's $50,000 your savings don't have to pay, before counting what you add that year.",
  moves: ({ m }) => !begun(m) && "Spending less moves it twice, because you need a smaller pile and you have more left to build it with.",
}, ["What's a good age to retire?", "How much do I need to retire?", "What about health cover before 65?"]);
subject("credit", {
  plain: () => "A score is a stranger's guess at whether you'll pay them back. Paying on time is the biggest part of it, and leaving most of your limit unused comes next.",
  example: () => "On a $5,000 limit, a $500 balance on the day the statement closes looks relaxed and $4,500 looks stretched, even if you pay both in full.",
  moves: () => "On-time payments, slowly. Paying a balance down shows up within a month or two, and a missed payment can stay for seven years.",
}, ["How do I improve my credit score?", "Should I close my credit card?", "How do I freeze my credit?"]);
const CASHOUT = "Cash out $20,000 at 40 in the 22% bracket, and $4,400 goes to income tax and $2,000 to the penalty. You'd have $13,600 left, before any state tax.";
subject("oldplan", {
  plain: (c) => !free(c) && "It's money with a lock on it that opens at 59½. You can break the lock early, and the IRS charges you for the damage.",
  example: (c) => !free(c) && CASHOUT,
  unfit: (c) => !free(c) && "Some doors open sooner. Leaving the job at 55 or later is one, and what you put into a Roth IRA is another.",
}, ["What should I do with my old 401(k)?", "When can I take money out of my 401(k)?", "Can I borrow from my 401(k)?"]);
subject("rollover", {
  plain: () => "It's a suitcase left at an old job. You can leave it there, carry it to the next one or move it to a closet of your own. Just don't open it on the way.",
  example: (c) => (free(c) ? "Move $20,000 straight across and all $20,000 arrives. Have the check made out to you, and the old plan has to hold back $4,000 of it for tax." : CASHOUT),
}, ["When can I take money out of my 401(k)?", "Can I have two 401(k)s?", "What are fees costing me?"]);
subject("gains", {
  plain: () => "The IRS likes patience. Hold something for more than a year, and its growth is taxed at a lower rate.",
  example: () => "Sell with a $5,000 gain in the 22% bracket. Within a year of buying, the federal tax is $1,100. After a year it's usually $750.",
  unfit: () => "None of this matters inside a 401(k) or an IRA. You can switch funds there without any tax.",
  moves: () => "You do, since nothing is due until you sell. Waiting out the last few weeks of a year, or selling in a year with less income, can cut it.",
}, ["What is tax-loss harvesting?", "How are dividends taxed?", "Should I open a brokerage account?"]);
subject("deduct", {
  plain: () => "You get to subtract one of two things: a flat amount anyone can take, or a list of your own. The bigger one wins.",
  example: () => "If the flat amount is $16,100 and your list adds up to $12,000, the list does nothing for you. At $20,000, only the last $3,900 of it helps.",
  moves: () => "A mortgage, high state and property taxes and large gifts are what push most lists over the line.",
}, ["How much should I give to charity?", "What are my taxes?"]);
subject("budget", {
  plain: () => "A budget is deciding once, so that you don't have to decide again at every checkout.",
  example: () => "On $5,000 a month, 50/30/20 is $2,500 for needs, $1,500 for wants and $1,000 for saving and debt.",
  unfit: () => "If rent alone takes half of what comes in, a rule like that will only make you feel bad. Start from what's left after the bills you can't change.",
}, ["Where does my money go?", "How do I stick to a budget?", "How can I save more each month?"]);
subject("windfall", {
  plain: () => "It's a year of progress that arrives in one day. Decide where it's going before it lands in your checking account.",
  example: () => "$5,000 put on a 24% card saves about $1,200 in the first year. The same $5,000 in the market might make a few hundred, or lose some.",
  unfit: () => "Spending some of it is allowed. Plenty of people set a tenth aside for something they want, and send the rest where it's needed.",
}, ["Pay off debt or invest?", "Invest it all at once or spread it out?"]);
subject("annuity", {
  plain: () => "You hand over a pile of money and get a paycheck that can't run out. The catch is that you usually can't have the pile back.",
  example: () => "Two people pay the same for the same yearly check. One lives to 72 and the other to 97. The first got back less than they paid and the second got far more.",
  unfit: () => "If you'd want that money for an emergency or to leave behind, or if Social Security already covers the basics.",
}, ["Pension or lump sum?", "How much can I spend in retirement?"]);

subject("howmuch", {
  plain: () => "It's a trade with yourself. Each 1% is a bit less on payday, and a bit more every month for the rest of your life once you stop.",
  example: () => "On $60,000, each 1% is $50 a month. Put in before tax in the 22% bracket, it makes your take-home pay about $39 smaller.",
}, ["Am I getting my full match?", "How much more can I put in my 401(k)?", "Roth or pre-tax?"]);
subject("order", {
  plain: () => "Send it where a dollar does the most. A half match adds 50 cents on the day, clearing a 24% card saves 24 cents a year, and stocks might make 5 or so.",
  example: () => "$500 into a plan with a half match is $750 that day. The same $500 on a 24% card saves $120 over a year. Growing at 5%, it makes $25.",
}, ["What should I do with my spare money each month?", "Pay off debt or invest?", "Should I save or invest?"]);
subject("payoff", {
  plain: () => "One pulls the biggest weed first and the other pulls the easiest. The garden gets cleared either way, as long as you keep going.",
  example: () => "Say you owe $5,000 at 24% and $1,000 at 10%. An extra $100 saves about $24 a year on the first and $10 on the second, but the second is gone much sooner.",
}, ["When will I be debt-free?", "Pay off debt or invest?", "Should I consolidate my debt?"]);
subject("apr", {
  plain: () => "It's the rent on borrowed money. You pay it every month you keep the money, whether or not you ever notice the line on the bill.",
  example: () => "Carry $1,000 on a 24% card for a year, and it costs about $240.",
}, ["Which debt should I pay first?", "Pay off debt or invest?"]);
subject("saveinvest", {
  plain: () => "Savings are for things with a date on them. Investments are for the person you'll be in twenty years, who can wait out a bad stretch.",
  example: () => `Put $10,000 in US stocks right before a year like 2008, and about ${near(1e4 + C.stressTest({ us: 1e4, intl: 0, bond: 0, cash: 0, crypto: 0 }).find((x) => x.id === "y2008").dollars, 100)} is left at the end of it. That's hard to take if the rent was in there, and easier with twenty years to go.`,
}, ["How do I start investing?", "Where should I keep my emergency fund?", "What if the market crashes?"]);
subject("livingtrust", {
  plain: () => "A will is a letter that a court opens and reads. A trust is a box you've already put things in, so nobody has to ask a court for the key.",
  example: () => "Someone owns a home in Ohio and a cabin in Michigan. With only a will, their family may have to go through a court in each state. If both homes are in a trust, they usually don't.",
}, ["What paperwork do I need?", "Who should be my beneficiary?"]);

/* ---------- What leads where ---------- */
const STEP = { act_match: "match", act_partner_match: "partnermatch", act_starter_cash: "starter", act_high_apr: "highrate", act_emergency_cash: "cushion", act_idle_cash: "idle", act_savers: "savers", act_hsa: "hsa", act_ira: "ira", act_401k_max: "fill401", act_retire_gap: "gap", act_fees: "fees", act_window: "window", act_concentration: "onestock", act_goals: "goals", act_life: "life", act_disability: "disability", act_room: "room", act_spend_less: "spendless", act_spare: "spare", act_estate_will: "will", act_estate_guardian: "guardian", act_estate_benef: "beneficiary", act_estate_poa: "poa", act_estate_health: "directive", check_rate: "rate" };
export const ofStep = (i) => (i.kind === "mine" ? "" : STEP[i.id] || (i.kind === "info" ? "blank" : i.match ? "checkmatch" : ""));
/* The figures in core/explain.js. move is the next step's own, so it goes to that step. */
export const ofFigure = { draw: "draw", networth: "networth", odds: "odds", leftover: "leftover", takehome: "takehome", tax: "tax", incometax: "bracket", marginal: "bracket", pretax: "pretax", spare: "free", match: "match", projected: "projected", middle: "range", poor: "range", enough: "enough", spend: "spend", cushion: "cushion" };
/* Every question Pebble answers is here or in SAYS_ITSELF below, so a new one can't be left without a decision. A question belongs to a subject
   only if the subject answers that question. After a colon come the only ways that do, for one that shares just part of it, or whose first answer has said the rest. */
const TOPIC = { match: "match employeradds whymatch:plain,example", fill401: "maxing", howmuch: "much401 saverate", ira: "rothira openira iraor401 noplan", highrate: "debtinvest debt:example howout okdebt minimum:example interest:why,example", payoff: "strategy whichdebt:example", cushion: "cash:plain,example,good whyfund howmuchcash nojob:why,example", idle: "wherecash:plain,example", savers: "saverhelp", hsa: "hsa", room: "saving:plain,example", gap: "nosave:plain,example startsave:plain,example", fees: "fees", window: "window windowCons", onestock: "rsu ipo", goals: "goals", life: "insurance wholelife:plain,example", spare: "spare", order: "nextdollar", livingtrust: "trust", beneficiary: "benef:plain,example", networth: "worth", odds: "odds lowodds knowwhen everretire", takehome: "hourly", tax: "tax whytax", bracket: "bonustax", projected: "future", range: "haveat:plain,example,moves runout:plain,example", enough: "enough enoughsum:plain,example withsum:plain,example", spendless: "lastsum:example", spend: "spend retinc", roth: "rothpre convert", socialsecurity: "ss", mix: "mix riskfit share rebalance whybonds acctfit fundyear", crash: "crash drop worst losehalf crashatretire panic whydown trustmarket", inflation: "inflation", investing: "invest whyinvest sp500 choosefunds rich:plain,example", saveinvest: "saveorinvest", mortgage: "mortgage payhouse", loan: "payearly", house: "house houseon rent:plain,example downpay:example buynow:plain,example", car: "buycar:plain,example howmuchcar:plain,example lease:plain cashorloan:example keepcar:plain toomuchcar:plain,example", college: "college savecollege:example,unfit", before65: "health earlyhealth", care: "longcare", rmd: "rmd", withdraw: "withdrawfirst:plain,example rettax:plain,example acctax:plain", retireage: "when goodage whenmatters:example,moves", credit: "score:example,moves", oldplan: "cashout whenout:example,unfit", rollover: "old401", gains: "gains:unfit,moves", deduct: "itemize", budget: "fiftythirty stickbudget:plain", free: "flow:plain,moves spendnow:plain,moves", windfall: "windfall", annuity: "annuity pensionlump:example" };
const spec = (text) => { const [id, only] = text.split(":"); return [id, only ? Object.keys(KINDS).filter((k) => !only.split(",").includes(k)) : []]; };
const TOPICS = Object.fromEntries(Object.entries(TOPIC).flatMap(([to, list]) => list.split(" ").map((x) => { const [id, hide] = spec(x); return [id, [to, hide]]; })));
export const ofTopic = Object.fromEntries(Object.entries(TOPICS).map(([id, [to]]) => [id, to]));
/* Answers with nothing to explain twice: a look at your numbers, news about your life, somewhere to go or call, a yes or no, how Cairn works,
   or a question none of the subjects really answers. They have no "Explain it another way". */
export const SAYS_ITSELF = new Set("death jobloss illness divorce bills paycheck2 fights combine surprisebill raise paycut business gotin retiresoon newjob paidoff debtfree milestone retiredme engaged baby birthday graduated boughthouse soldcar quit lottery worry status next order paycheck ahead offer done employer how privacy prices who help goodpay moreincome askraise roommate movingout freeze familymoney collectors bankrupt forgive howmuchdebt selfemp brokers cashcounts refund w4 taxday ctc beststate notax statetax alone abroad premiums kidcost teachkids well wrong2 problem grade onething motivate insight summary plan myjob whenpaid start changed checkin missing know myage mystate myname callme invested investing myspend single bank file add remove change free maker notadvice phone deletedata darkhow printhow onebill didstart checkoften askhr companysold planbankrupt jobsafe kidage whichacct oweperson theirjob degree needscare kidgrown theirwedding singleparent student benefits inherithome scammed accident ticket whereborrow sayno skipmonth trybaby movetax checkless taken okay latefile telldebt denied foodhelp gifttax dotaxes lowesttax explainplan anythingdue moveplace solar myplan limits changerate toomuch401 matchstopped rothout debtdate cards payday consolidate dti nosavings safeplaces moneysafe havein hsaroll healthplan advisor trip affordany getathing dieearly getsick estate trustyou peers byage homeworth reach howodds lowpay taxon joint ssamount ssyears sscut sstax pensioncola returns lump dividend daytrade realestate startnow houseretire fifteen points rentcost renting sellhome sellcar collegeorretire trumpacct medicareage medicarecost coast yearsleft whenplan never yearoff parttime closecard usecard missed loan401 loanleave two401 harvest earnedtax taxable soldhome charity homeoffice trackspend foodbudget expensive subscription overspend pensionsafe".split(" "));
/* The glossary's words, by the first of each entry, and the subject each one is a name for. One that isn't here has none. */
const WORD = { "match:plain,example": "employer match", fill401: "457b,tsp,401k", window: "brokerage window", "fees:plain,example": "expense ratio", investing: "index fund,etf,stock,mutual fund,stock market", roth: "roth and traditional,roth,traditional,roth conversion", hsa: "hsa", ira: "ira", bracket: "marginal rate", tax: "effective rate", deduct: "standard deduction", odds: "odds", "odds:example": "sequence of returns", "enough:plain,example": "4% rule", "rmd:example,moves": "rmd", cushion: "emergency fund", "goals:example": "sinking fund", apr: "apr", "payoff:example": "avalanche,snowball method", mix: "rebalance,asset allocation,bond", "onestock:plain,example": "diversification", inflation: "inflation", "investing:example": "compound interest", networth: "net worth", poa: "power of attorney", "beneficiary:plain,example": "beneficiary", "college:example": "529", "life:plain,example": "term life", annuity: "annuity", "gains:unfit,moves": "short-term gain,long-term gain", socialsecurity: "social security", "idle:plain,example": "high-yield savings account", "idle:plain": "money market fund", "credit:example": "credit utilization", livingtrust: "trust", will: "a will", rollover: "direct rollover" };
const WORDS = Object.fromEntries(Object.entries(WORD).flatMap(([to, list]) => list.split(",").map((w) => [w, spec(to)])));
/* What a word or a question is about, for the answer to carry: the subject, and the ways that don't fit it. */
export const ofWord = (first) => { const [about, hide] = WORDS[first] || []; return about ? { about, hide } : {}; };
export const wordsHeld = Object.keys(WORDS);

/* ---------- Giving one ---------- */
const kinds = Object.keys(KINDS);
export const said = (c, id, kind) => { const f = S[id] && S[id].ways[kind]; if (!f || (AT_WORK.has(id) && done(c))) return ""; try { return f(c) || ""; } catch { return ""; } };
/* What's still to be told about a subject. "What if I don't?" only follows a step, since a question has nothing to do or leave. */
export const left = (c, id, told, step) => kinds.filter((k) => !told.includes(k) && (k !== "skip" || step) && said(c, id, k));
/* The questions to follow with: another way to put it, then an example or the like, then somewhere else to go. */
export function onward(c, id, told, step, own = []) {
  const rest = left(c, id, told, step), named = rest.filter((k) => KINDS[k]), pick = step ? ["skip", "example", "unfit"] : ["good", "moves", "example", "unfit"], direct = pick.filter((k) => named.includes(k)).slice(0, own.length ? 1 : 2), more = rest.some((k) => explains(k) && !direct.includes(k));
  const next = [...own, ...(S[id].next || [])].filter((q, i, all) => all.indexOf(q) === i && q !== c.raw), chips = [more && ANOTHER, ...direct.map((k) => KINDS[k])].filter(Boolean);
  return [...chips, ...next].slice(0, Math.max(4, Math.min(5, chips.length + own.length)));
}
/* One way of putting it, with what's left to ask. kind picks one, or else it's the next that hasn't been told. Once they've all been, it says so. */
export function way(c, id, { told = [], step = "", kind = "" } = {}) {
  const rest = left(c, id, told, step), k = kind && !told.includes(kind) && said(c, id, kind) ? kind : rest.find(explains), all = k ? [...told, k] : told;
  return { say: k ? said(c, id, k) : "I'm out of ways to put that one. These come at it from another side.", about: id, told: all, ofStep: step, chips: k ? onward(c, id, all, step) : S[id].next, face: k === "example" ? "numbers" : k === "skip" ? "watch" : "calm" };
}
/* What's known about a subject from the last thing said, so nothing is told twice in a row. */
export const heard = (last, id) => (last && last.about === id ? { told: last.told || [], step: last.ofStep || "" } : {});
/* An answer to a question, with another way to put it on offer when there is one. The same question twice in a row gets the next way and not the same words. */
export function alsoAnother(c, r) {
  const { last } = c, [id, hide] = r.about ? [r.about, r.hide || []] : TOPICS[r.topic] || [];
  if (!id || r.told || r.lost || r.run || r.patch || r.trying || (r.fields && r.fields.length)) return r;
  const told = [...new Set([...(heard(last, id).told || []), ...hide])], some = left(c, id, told);
  if (last && r.say === last.say && !r.same && some.some(explains)) return { ...way(c, id, { told }), topic: r.topic };
  return { ...r, about: some.length ? id : "", told, chips: onward(c, id, told, "", r.chips || []) };
}

/* "I don't get it", "say it another way", "for example?", or one of the questions above. */
const THIS = "(?:it|that|this|me|you)", TELL = `(?:explain|say|put|describe|try|give|tell|show|get|hear|have|word|write)(?: ${THIS})?(?: to me)?`, ASK = "(?:(?:ok(?:ay)?|so|and|but|please|sorry|well|hmm+),? )*(?:(?:can|could|would|will) (?:you|i|we) )?(?:please )?";
/* All of these are the whole message, so "Is there another way to lower my taxes?" is a question of its own. */
const AGAIN = [`${ASK}(?:is there |are there |do you have |got |what'?s |${TELL} )?(?:in |with )?(?:an?|any|some|the)? ?(?:another|different|other) (?:ways?|explanations?|words)(?: (?:to|of) (?:say|put|explain|describe|see|look at|think about|think of)(?:ting|ing)? ${THIS})?(?: please)?`,
  `${ASK}(?:explain|describe) ${THIS}(?: to me)? again(?: please)?`, `${ASK}(?:explain|say|put|describe) ${THIS}(?: to me)? (?:differently|simply|simpler|more simply|more clearly|better|like i'?m\\b.*)(?: please)?`, `${ASK}(?:${TELL} |what (?:does|do) ${THIS} mean )?in (?:plain|simple|simpler|everyday|layman'?s|normal) (?:english|words|terms|language)(?: please)?`,
  "(?:but )?(?:why|how come|how so|explain|explain (?:it|that|this|more)|more|tell me more|more detail|details?|go on|simpler|simplify(?: it| that| this)?|eli5|what do you mean|what does (?:that|this|it) mean|(?:i'?m |i am )?(?:still )?(?:confused|lost)|that (?:makes no|doesn'?t make) sense|(?:sorry,? )?(?:i )?(?:still )?(?:really )?(?:don'?t|do not|didn'?t) (?:really )?(?:understand|get|follow)(?: it| this| that| you)?)"].map((x) => new RegExp(`^${x}[ ?.!]*$`));
const ONE = [[/^((can|could) (you|i) (give|have|show|see) (me )?|give me |show me )?(for |an )?example[ ?.!]*( please)?[ ?.!]*$|^(like what|such as)[ ?.!]*$/, "example"], [/^(and |so |but )?what (happens )?if i (don'?t|do nothing|skip (it|this)|ignore (it|this))( do (it|this|that))?[ ?.!]*$/, "skip"]];
export function rephrase(c) {
  const q = c.raw.trim().toLowerCase(), chip = kinds.find((k) => KINDS[k] && KINDS[k].toLowerCase() === q), kind = chip || (ONE.find(([re]) => re.test(c.t)) || [])[1], again = q === ANOTHER.toLowerCase() || AGAIN.some((re) => re.test(c.t)), { last } = c;
  if (!kind && !again) return null;
  if (last && last.about) { const { told, step } = heard(last, last.about); return kind === "good" && !said(c, last.about, kind) ? null : { ...way(c, last.about, { told, step, kind }), topic: last.topic }; }
  if (!chip && q !== ANOTHER.toLowerCase()) return null;
  return last && last.say ? { say: "I only have the one way to put that. What would you like to look at closer?", chips: ["How is this worked out?", "What should I do next?"] } : { say: "Ask me about something first, and I'll put it as many ways as I can.", chips: ["What are my odds?", "What should I do next?"], face: "listening" };
}
/* A figure someone pressed, or the step it belongs to. */
export function aboutFigure(c, name, first) {
  const id = name === "move" ? (first ? ofStep(first) : "") : ofFigure[name]; if (!id) return null;
  return { ...way(c, id, { ...heard(c.last, id), step: name === "move" ? first.id : "" }), topic: { networth: "worth", odds: "odds", enough: "enough", spend: "spend", match: "match", projected: "future" }[name] };
}
