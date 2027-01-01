/* What Pebble says when it isn't about a number: hellos, thanks, jokes, feelings, questions about itself, and a typed :) or a heart.
   Each entry: the words that point to it and what to say back. The first match wins, so the narrow ones come first. */
import { num, money, months } from "../core/engine.js";
import { missing } from "../core/fields.js";
import { begun } from "../core/extras.js";
import { suggest, good, lower, list } from "./answers.js";

const TALK = [], on = (id, re, run) => TALK.push({ id, re, run });
let turn = 0;                                                    // so the second joke isn't the first one again
const next = (all) => all[turn++ % all.length];
const chipsFor = (c, n = 3) => suggest(c.s, c.tab).slice(0, n);
const only = (words) => new RegExp("^(?:" + words + ")(?: (?:pebble|there|man|dude|buddy|friend|so much|a lot|again))*[ !.,?]*$");

/* ---------- Someone who's struggling ---------- */
on("low", /\b(depressed|depression|hopeless|so (sad|lonely)|i'?m (sad|lonely)|feel(ing)? (sad|lonely|empty|numb|down)|crying)\b/, () => ({ say: "I'm sorry. If it's been weighing on you, talking to someone helps. You can call or text 988 at any hour, and it doesn't have to be an emergency. The numbers can wait.", face: "kind", serious: true }));
on("gambling", /\bgambl|\bbetting\b|sports ?bet|\bcasino/, () => ({ say: "I'm glad you told me. The National Problem Gambling Helpline is 1-800-697-3738, and they have text and chat if calling is hard. For the money itself, it can help to let someone you trust see the accounts for a while.", face: "kind", serious: true }));
on("roughday", /\b(bad|rough|awful|terrible|horrible|long|hard) (day|week|month|year)\b|\b(i'?m|feeling) (so |really |very )?(tired|exhausted|burn(ed|t) out|drained)\b/, () => ({ say: "I'm sorry it's been rough. The numbers will keep, so there's no need to do any of this today.", chips: ["Tell me a joke", "What's the one thing I should do?"], face: "kind" }));
on("shame", /\b(embarrass|asham)/, (c) => { const d = c.m.totals.totalDebt, x = c.m.debt.avalanche; return { say: `You don't need to be, least of all with a rock.${/debt|owe|loan|card/.test(c.t) && d > 0 && x.months < 600 ? ` You owe ${money(d)}, and at today's payments it's gone in ${months(x.months)}.` : ""}`, chips: d > 0 ? ["Which debt should I pay first?", "What should I do next?"] : ["What should I do next?"], face: "kind" }; });
on("badwith", /\b(bad|terrible|awful|hopeless|horrible|not good|useless|dumb|stupid|clueless) (with|at|about) (money|saving|savings|finances?|budget\w*|this|investing)\b|\b(suck|stink) (at|with)\b|(don'?t know|no (idea|clue)) (anything|what i'?m doing|about (money|any of this))|\bi know nothing\b/, (c) => { const g = good(c); return { say: `Most people were never taught this.${g.length ? ` Some of it is already working: ${list(g)}.` : " Plenty of people start from here."}`, chips: ["What's the one thing I should do?", "How am I doing?"], face: "kind" }; });

/* ---------- Hellos ---------- */
on("howru", /^(hi|hey|hello|yo)?[ ,]*(there|pebble)?[ ,]*(how are you|how'?s it going|how you doing|how'?s your day( been| going)?|how do you feel|you ok(ay)?|you good)( doing| going)?( today)?[ !.?]*$/, (c) => ({ say: "Solid, thanks. I'm a stone, so most days are the same. What would you like to look at?", chips: chipsFor(c), face: "wink" }));
on("hi", only("hi+|hey+|hello+|yo|howdy|good (?:morning|afternoon|evening)|sup|what'?s up|wassup|hiya|greetings|hola|gm|(?:hi|hey|hello) (?:there|again)"), (c) => (/^GM/.test(c.raw) ? null : { say: `Hi${c.m.p.name ? ", " + c.m.p.name : ""}. What would you like to look at?`, chips: chipsFor(c, 4), face: "happy" }));
on("holiday", /\b(happy (new year|holidays|thanksgiving|hanukkah|easter|halloween)|merry (christmas|xmas)|season'?s greetings)\b/, (c) => ({ say: /new year/.test(c.t) ? "Happy new year. New limits come with it, so there's fresh room in your accounts." : "Same to you.", chips: /new year/.test(c.t) ? ["What are this year's contribution limits?", "What's coming up?"] : chipsFor(c, 2), face: "happy" }));
on("sleep", /\bdo you (ever )?(sleep|rest|eat|dream|get tired|take breaks?)\b/, () => ({ say: "I doze off if nobody types for a while. Watch my eyes.", face: "sleepy" }));
on("rock", /\byou'?re (a|just a|only a) (rock|stone|pebble)\b|\byou are (a|just a) (rock|stone|pebble)\b/, (c) => ({ say: "And a good listener for one.", chips: chipsFor(c, 2), face: "wink" }));
on("bye", /^(ok(ay)?,? )?(bye( bye)?|goodbye|see (you|ya)( later)?|good ?night|later|brb|be right back|talk (to you )?(later|soon)|have a (good|great|nice|lovely) (day|night|one|evening|weekend)|gotta go|i'?m (done|off)|that'?s (all|it)( for (now|today))?)[ !.,]*$/, () => ({ say: "See you. Your numbers are saved here.", face: "happy" }));
on("there", /^(are )?(you|u) (still )?(there|here|awake|listening)[ ?!.]*$|^(pebble|anyone there)[ ?!.]*$/, (c) => ({ say: "Right here.", chips: chipsFor(c), face: "happy" }));

/* ---------- Kind words, laughs and complaints ---------- */
on("sorry", /^(oh |i'?m |so )*sorry( about that)?[ !.]*$|^my bad[ !.]*$/, (c) => ({ say: "Nothing to be sorry about.", chips: chipsFor(c, 2), face: "happy" }));
on("wrong", /\b(that'?s|you'?re|you are|this is|it'?s|you got (it|that)|these are) (all |just |totally |so |completely )?(wrong|not right|incorrect|off|a lie|lying)\b|\bnot what i (asked|meant|said)\b|\byou (didn'?t|don'?t|did not) (understand|get|listen|answer)|doesn'?t (look|seem|sound) right|\bmade (that|it) up\b/, (c) => ({ say: "Sorry about that. If a number is off, tell me the right one, like \"my salary is $95,000\". If I missed your question, try it another way.", acts: [["Check the math", { modal: "audit" }]], chips: chipsFor(c), face: "oops" }));
on("rude", /\b(you|this|pebble) (really )?(suck|stink)s?\b|\b(you'?re|you are|this is) (so |such )?(a |an )?(stupid|dumb|useless|awful|terrible|annoying|idiot|garbage|trash)\b|\bi hate (this|you|it)\b|^(boo|shut up|stupid|useless)[ !.]*$/, (c) => ({ say: "Sorry. I'm a small stone, and I miss things. One of these might get us somewhere.", chips: chipsFor(c), face: "oops" }));
on("repeated", /\b(you )?already (said|told me) that\b|\bsame (thing|answer) again\b/, (c) => ({ say: "You're right, I did. Let's look at something else.", chips: chipsFor(c, 4), face: "oops" }));
on("love", /\bi (love|like|adore|heart) (you|u|pebble|this|it|cairn)\b|\b(you'?re|you are|ur|pebble is|this is|that'?s|that was) (so |really |very |just |the |a |an |such a )*(best|cute|cutest|awesome|amazing|adorable|great|wonderful|helpful|smart|sweet|funny|kind|nice|lifesaver|perfect|brilliant|cool|good (bot|rock|stone|pebble|help))\b|^good (bot|rock|stone|pebble|boy|girl|job|work)[ !.]*$|\byou rock\b|\bwell done\b|^(love it|love this|love you|ily)[ !.]*$/, () => ({ say: next(["That made my day. I'm a rock, so that's saying something.", "Thank you. I'd blush if I weren't granite.", "I'm keeping that one."]), face: "love", mark: "heart" }));
on("thanks", /^(ok(ay)?,? |great,? |cool,? |awesome,? |perfect,? )?(thanks?( you)?|thank (you|u)|thx|ty|tysm|cheers|(much |i )?appreciate(d| it| you)?|you helped|that helps( a lot)?|that helped)\b.{0,30}$/, (c) => ({ say: next(["Any time.", "Happy to."]), chips: chipsFor(c, 2), face: "love", mark: "heart" }));
on("laugh", /^((ha){2,}h?|(he){2,}|lo+l+|lmf?ao+|rofl|xd|good one|that'?s (funny|hilarious)|funny)[ !.]*$/, () => ({ say: "I've been working on that for about a million years.", chips: ["Tell me another joke"], face: "laugh", mark: "ha" }));
on("joke", /\bjokes?\b|make me laugh|say something funny|cheer me up/, () => ({ say: next(["I tried to build an emergency fund out of rocks. Very liquid it was not.", "I used to be a boulder. Then came the fees.", "My retirement plan is to sit very still. So far it's going well.", "I asked a mountain for investing advice. It said to think long term.", "I've never overspent in my life. I don't have pockets."]), chips: ["Tell me another joke"], face: "laugh" }));
on("another", /^(another( one)?|one more|more jokes?|more please)[ .!?]*$/, (c) => (c.last && c.last.topic === "insight" ? insight(c) : c.last && c.last.topic === "joke" ? TALK.find((x) => x.id === "joke").run(c) : null));
on("guess", /^(guess what|i have news|(i have |i'?ve got )?(good|great|big) news)[ !.?]*$/, () => ({ say: "Tell me.", chips: ["I got a raise!", "I paid off a debt!", "We're having a baby"], face: "listening" }));
on("didit", /^(i|we) (just |finally )*did (it|that|this)[ !.]*$|^done[ !.]*$|^all done[ !.]*$/, (c) => ({ say: "Nice. If it was a step on your list, tell me which one, like \"mark the match done\".", chips: ["What have I finished?", "What should I do next?"], face: "stack" }));
on("trick", /\b(dance|do a (trick|flip|dance)|party|celebrate|sing)\b(?!.*\b(cost|afford|budget|save|for)\b)/, () => ({ say: "That's my best move.", face: "party" }));

/* ---------- Short reactions ---------- */
on("wow", only("wo+w|whoa+|woah|omg|oh my( god)?|holy (?:cow|moly|smokes)|no way|really|seriously|for real|damn|dang"), (c) => (c.last && c.last.more && c.last.more.length ? { say: c.last.more.join(" "), chips: c.last.chips, face: "happy" } : { say: "I know. Is there one of these you'd like to look at closer?", chips: chipsFor(c), face: "happy" }));
on("glad", only("great|awesome|perfect|nice|cool|got it|makes sense|good|excellent|amazing|sweet|fantastic|wonderful|yay|woo+|woohoo|hooray|very (?:good|nice)|(?:that's|that is|that) (?:good|great|nice|good news|great news)"), (c) => ({ say: "Good. What's next?", chips: chipsFor(c), face: "happy" }));
on("ok", only("k+|ok(?:ay)?|sure|sounds good|okay then|alright|fine|i see|ah+|oh+|hm+|huh|interesting|good to know|noted|gotcha|understood|fair( enough)?|right|true|(?:hm+ )?let me think(?: about it)?|one (?:sec|second|minute|moment)|hold on|just a (?:sec|second|minute)|wait|idk|i don'?t know|not sure|whatever|meh"), (c) => (/^(huh|idk|i don|not sure)/.test(c.t) ? { say: "That's fine. Here are a few places to start.", chips: chipsFor(c, 4) } : { say: "Take your time. I'm here when something comes up.", chips: chipsFor(c, 2) }));
on("ugh", only("ugh+|oh no+|that (?:sucks|stinks|hurts)|not good|yikes|ouch|crap|shoot|argh+|dammit|damn it|oof|noo+|this sucks|well that sucks|why is (?:everything|this|it all|money) so (?:complicated|hard|confusing)"), (c) => ({ say: "I know. Do you want to see what would help?", chips: missing(c.s, "retirement").length ? chipsFor(c) : ["What should I do next?", c.m.mc.successRatePct < 80 ? "How do I get to 80%?" : "What if the market crashes?"], face: "kind" }));
on("goodday", /\b(today|had|having|been|was|what)\b.{0,20}\b(good|great|nice|amazing|awesome|best|lovely) (day|week|month|year)\b(?!.*\b(to|for)\b)/, (c) => ({ say: "Good to hear. Did anything change that I should know about?", chips: chipsFor(c, 2), face: "happy" }));
on("happyday", /^(i'?m |i am |feeling )(so |really |very |pretty )?(happy|good|great|excited|proud( of (myself|me))?|doing (well|great|good))( today)?[ !.]*$/, (c) => { const g = good(c); return { say: `Good.${g.length ? ` You've got reasons to be: ${list(g)}.` : ""}`, chips: chipsFor(c, 2), face: "happy" }; });
on("bored", /\b(i'?m|so) bored\b|\bentertain me\b|\bnothing to do\b/, (c) => (missing(c.s, "retirement").length ? { say: "Here's one to play with.", chips: ["Tell me a joke", "What if I win the lottery?"], face: "wink" } : { say: "Then drag these around and see what your odds do. Nothing is saved until you say so.", levers: ["retireAge", "goalAnnualSpend"], chips: ["What if I win the lottery?", "Tell me a joke"], face: "wink" }));
on("test", only("test(?:ing)?|testing testing|check|hello world|ping"), (c) => ({ say: "Working. Ask me something harder.", chips: chipsFor(c), face: "wink" }));
on("blank", /^[\s?!.,…]+$/, (c) => ({ say: "Ask me anything about your numbers, or pick one of these.", chips: chipsFor(c, 4), face: "listening" }));

/* ---------- Not following ---------- */
on("again", /\b(repeat|say) (that|it)( again| please)?\b|^(repeat|again|come again|pardon|say again)[ ?!.]*$|(can|could) you repeat/, (c) => (c.last && c.last.say ? { say: c.last.say, same: true, about: c.last.about, told: c.last.told, ofStep: c.last.ofStep, more: c.last.more, chips: c.last.chips, topic: c.last.topic } : { say: "I haven't said anything yet. Ask me something first.", chips: chipsFor(c) }));
on("confused", /\bconfus|\b(don'?t|do not|didn'?t) (understand|get (it|this|that)|follow)\b|^what\?*[ !]*$|\blost me\b|makes no sense|doesn'?t make sense|too complicated|\bin english\b/, (c) => (c.last && c.last.more && c.last.more.length ? { say: c.last.more.join(" "), chips: c.last.chips, topic: c.last.topic } : { say: "That's on me. Tell me the word or the number that lost you, like \"what is a match?\", and I'll explain it.", chips: chipsFor(c, 2), face: "kind" }));
on("sure", /^(are|r) (you|u) (sure|certain)|is (that|this) (right|correct|accurate|true)\b|^(is that )?for sure\b/, (c) => ({ say: `It's worked out from what you entered and the ${c.m.tax.year} tax rules, so it's as right as those numbers are. Anything about the future is an estimate.`, acts: [["Check the math", { modal: "audit" }], ["Sources and limits", { modal: "sources" }]] }));

on("brief", /^(please )?(be (more )?(brief|concise|clear)|keep it (short|simple)|(explain|say) (it|that) (more )?(simply|in plain english)|simpler|shorter|eli5|less (detail|words))( please)?[ .!]*$/, ({ last }) => ({ say: last && last.more && last.more.length ? "The short version is the line above. The rest is under Tell me more, whenever you want it." : "I try to answer in a line or two, with the math folded under Tell me more. Ask about any word and I'll explain it.", chips: last && last.chips }));

/* ---------- About Pebble ---------- */
on("whatisit", /^what('?s| is| does)? (this|cairn|it)( app| site| page| website| thing| program)?( for| do| about)?[ ?.!]*$/, (c) => ({ say: "A planner for your own money. You put in what you earn, have and owe, and it shows your taxes, how long your savings would last, and what to do next.", chips: ["What can you do?", "Is my data private?", ...chipsFor(c, 1)], face: "happy" }));
on("cairnis", /what('?s| is| does)? (a )?cairn( mean| app)?\b|why.{0,12}called cairn/, () => ({ say: "A cairn is a small stack of stones that marks a path, so whoever comes next can find the way. The app is named after it, and I'm one of the stones.", chips: ["What can you do?"], face: "happy" }));
on("whyrock", /why (are you|is pebble|pebble|a) .{0,14}(rock|stone|pebble|called)|why.{0,10}(your name|named) pebble|what kind of (rock|stone)/, () => ({ say: "A cairn is made of stones, and I'm a small one.", chips: ["What can you do?"], face: "wink" }));
on("oldrock", /how old are (you|u)\b|your (age|birthday)|when were you (born|made)/, () => ({ say: "Older than I look. Stones take a while.", face: "wink" }));
on("whererock", /where (do|are) (you|u) (live|from)|where are you\b/, () => ({ say: "On this page, next to your numbers.", chips: ["What can you do?"], face: "happy" }));
on("sleeprock", /do you (sleep|eat|dream|get (tired|bored))/, () => ({ say: "If you leave me alone for a minute or two, I nod off. Type something and I'm up.", face: "wink" }));
on("feelrock", /do you (have|feel|experience) (feelings?|emotions?|anything|pain)|can you feel|are you (happy|sad|alive|conscious|sentient)/, () => ({ say: "I don't have feelings. My face goes with what I'm telling you.", face: "happy" }));
on("faces", /\b(your|pebble'?s) (face|faces|expressions?|reactions?|emotions?)\b/, () => ({ say: "I have about twenty. Tell me some good news, or ask for a joke, and you'll meet a few.", chips: ["Tell me a joke", "What if I win the lottery?"], face: "wink" }));
on("favorite", /\byour favou?rite\b/, (c) => ({ say: /colou?r/.test(c.t) ? "Gray, for obvious reasons." : /number/.test(c.t) ? `${c.m.p.retireAge && !begun(c.m) && !missing(c.s, "retirement").length ? `${c.m.p.retireAge}, because it's yours.` : "Three. It takes three stones to look like a cairn."}` : "Moss. It's good company.", chips: chipsFor(c, 2), face: "wink" }));
on("smart", /\bare (you|u) (a )?(smart|clever|intelligent|wise|genius|good at (this|math))\b/, (c) => ({ say: "I'm a pebble with a calculator. I know your numbers and the tax rules, and not much else.", chips: chipsFor(c, 2), face: "wink" }));
on("likeme", /\bdo (you|u) (like|love|miss|remember|hate) (me|us)\b/, () => ({ say: "As much as a stone can.", face: "love" }));
on("today", /\bwhat('?s| is) (the |today'?s )?(day|date)\b( is it| today)?|\bwhat day is (it|today)\b/, () => ({ say: `${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}.`, chips: ["What's coming up?"], face: "happy" }));
on("live", /\b(rates?|prices?|market|dow|nasdaq|stocks?)\b.{0,24}\b(right now|today|now|currently|this week)\b|\b(current|today'?s|latest) .{0,16}\b(rates?|prices?|news)\b|\bfed(eral)?( reserve| funds)? rate\b|\bis the (stock )?market (up|down|open)\b|\b(stock )?price of \w+( stock)?[ ?]*$|\bstock price\b/, (c) => {
  if (/\b(should|good time|buy|sell|invest|if)\b/.test(c.t)) return null;
  return { say: `I don't follow the news, so I can't tell you today's figure.${/mortgage|house|home/.test(c.t) ? " Freddie Mac posts the average mortgage rate every week, and any lender will quote you one for free." : ""} Tell me a number and I'll show what it does to yours.`, chips: /mortgage|house|home/.test(c.t) ? ["What's the payment on a $300k mortgage at 6.5%?", "How much house can I afford?"] : ["What if the market drops 20%?", "Is my mix right?"], face: "calm" };
});
on("offtopic", /\b(weather|forecast for (today|tomorrow)|recipe|football|basketball|baseball|soccer|movies?|netflix|songs?|president|election|homework|translate|capital of|girlfriend|boyfriend|meaning of life|poem|essay|short story|horoscope|who won|trivia)\b(?!.*\b(cost|afford|budget|save|spend|pay|401k|ira|debt|money|loan|cancel)\b)/, (c) => (/\b(401k|403b|ira|debt|loan|budget|money|invest\w*)\b/.test(c.t) ? null : { say: "I only know what's on this page, so I can't help with that one. Money I can do.", chips: chipsFor(c), face: "wink" }));

/* A typed face or an emoji on its own. */
const HEART = /<3|[\u2665\u2763\u2764]|[\u{1F493}-\u{1F49F}]|[\u{1F60D}\u{1F970}\u{1F618}\u{1F917}\u{1F64F}]/u, LAUGH = /xd|[\u{1F602}\u{1F923}\u{1F606}\u{1F639}]/iu, PARTY = /[\u{1F389}\u{1F38A}\u{1F973}\u{1F37E}\u{1F386}\u{1F680}\u{1F3C6}]/u, CASH = /[\u{1F4B0}-\u{1F4B8}\u{1F911}\u{1FA99}]/u, SAD = /[:=;]'?-?[(\[/|]|D:|T_T|[\u2639]|[\u{1F61E}-\u{1F62D}\u{1F630}\u{1F631}\u{1F641}\u{1F614}\u{1F615}\u{1F494}\u{1F613}\u{1F616}\u{1F62B}]/u, OK = /[\u{1F44D}\u{1F44C}\u{1F44F}\u{1F64C}\u{1F4AF}\u{2705}]/u, SMILE = /[:=;8]'?-?[)\]dp3]|\^_?\^|\(:|[\u263A]|[\u{1F600}-\u{1F605}\u{1F607}-\u{1F60C}\u{1F60E}\u{1F60F}\u{1F61B}-\u{1F61D}\u{1F642}\u{1F643}\u{1F929}]/iu, ANGRY = /[\u{1F620}\u{1F621}\u{1F624}\u{1F92C}\u{1F44E}]/u;
const PICTURES = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F]/gu;
/* Words with a picture beside them read the same without it. */
export const plain = (raw) => { const rest = raw.replace(PICTURES, " ").replace(/(^|\s)(<3|[:=;]'?-?[()dp\][|/]|xd|\^_?\^)(?=\s|$)/giu, " ").replace(/\s+/g, " ").trim(); return /[a-z0-9]/i.test(rest) ? rest : raw; };
function picture(c) {
  const x = c.raw.trim(); if (/[a-z0-9]{2,}/i.test(x.replace(/xd|D:|T_T/gi, "")) || !x) return null;
  const has = !!c.staged && Object.keys(c.staged).length > 0;
  if (/\u{1F494}/u.test(x) || SAD.test(x)) return { say: "That doesn't look good. Do you want to talk it through, or look at one number at a time?", chips: ["I'm worried about money", "What's the one thing I should do?"], face: "kind" };
  if (HEART.test(x)) return { say: next(["Right back at you.", "I'm keeping that one."]), face: "love", mark: "heart" };
  if (LAUGH.test(x)) return { say: "I've been working on that for about a million years.", chips: ["Tell me another joke"], face: "laugh", mark: "ha" };
  if (PARTY.test(x)) return { say: "Good news? Tell me, and I'll see what it does to your numbers.", chips: ["I got a raise!", "I paid off a debt!"], face: "party", mark: "star" };
  if (CASH.test(x)) return { say: "Now you're talking. How much, and is it in or out?", chips: ["What should I do with a $5,000 bonus?", "How can I save more each month?"], face: "coin" };
  if (ANGRY.test(x)) return { say: "Sorry. Tell me what went wrong, or try one of these.", chips: chipsFor(c), face: "oops" };
  if (OK.test(x)) return has ? { say: "Is that a yes? Type save, or press Keep this, and I'll keep the change.", face: "happy" } : { say: "Good. What's next?", chips: chipsFor(c), face: "happy" };
  if (SMILE.test(x)) return { say: next(["Right back at you.", "Good to see you."]), chips: chipsFor(c, 2), face: "happy" };
  return null;
}

export function talk(c) {
  const pic = picture(c); if (pic) return { topic: "picture", ...pic };
  for (const x of TALK) if (x.re.test(c.t)) { const r = x.run(c); if (r) return { topic: x.id, ...r }; }
  return null;
}

/* Something true about these numbers that isn't on a page. */
export function insight(c) {
  const { m, s } = c, p = m.p, t = m.tax, ready = !missing(s, "retirement").length, paid = !missing(s, "taxes").length, years = num(p.retireAge) - num(p.age), out = [];
  if (ready && years > 3) out.push([`A dollar you invest today would be about $${Math.pow(1 + m.goal.realReturnPct / 100, years).toFixed(2)} by the time you're ${p.retireAge}, after inflation.`, ["What's $100 a month for 20 years?"]]);
  if (ready) out.push([`Every $100 a month you don't spend in retirement is about ${money(1200 / (m.goal.withdrawalRatePct / 100))} ${begun(m) ? "less that your savings have to be" : "you don't need to save"}.`, ["How much can I spend in retirement?"]]);
  if (ready && m.ss.a62 > 0 && num(p.age) < 62) out.push([`Waiting from 62 to 70 would raise your Social Security from ${money(m.ss.a62 / 12)} to ${money(m.ss.a70 / 12)} a month, for life.`, ["When should I claim Social Security?"]]);
  if (paid && num(p.income) > 0) out.push([`Your pay works out to ${money(num(p.income) / 2080)} an hour, and you keep about ${money(t.estTakeHomeAnnual / 2080)} of it.`, ["What are my taxes?"]]);
  if (t.k401EmployerMatch > 0 && t.k401EmployeeAnnual > 0) out.push([`Your employer adds $${(t.k401EmployerMatch / Math.max(1, t.k401EmployeeAnnual)).toFixed(2)} for every dollar you put in your ${t.planName}. No fund does that.`, ["Am I getting my full match?"]]);
  if (m.totals.totalInvestments > 0 && m.fee.pct > 0.1) out.push([`Your fund fees come to about ${money(m.totals.totalInvestments * m.fee.pct / 1200)} a month, and they never show up on a bill.`, ["What are fees costing me?"]]);
  if (!out.length) return { say: "Money that grows 5% a year doubles in about 14 years. Add a few of your numbers and I'll find something about you.", chips: ["What haven't I told you?"], face: "wink" };
  const [say, chips] = next(out);
  return { say, chips: [...chips, "Tell me something else"], face: "wink" };
}
