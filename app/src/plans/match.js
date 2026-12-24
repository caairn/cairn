/* What an employer plan is, and how it turns into the numbers the engine uses.
   A plan: { id, name, type, tiers: [[matchPct, ofPayPct], ...], inDollars, max, auto, vesting, trueUp, catchUp, roth, afterTax,
             window, windowProvider, windowFee, windowCap, planFee, funds, ticker, sector, aliases, notes, source, checked, link, filed }
   Tiers stack: [[100, 3], [50, 2]] is "100% of the first 3% of pay, then 50% of the next 2%".
   A tier of [50, 100] matches half of everything you put in. With inDollars, [[100, 6000], [50, 11000]] is
   "100% of the first $6,000 you put in, then 50% of the next $11,000". */
import { C, num, money, pct } from "../core/engine.js";

export const PLAN_KINDS = C.PLAN_OPTIONS.filter(([k]) => k !== "none");
export const blankPlan = () => ({ id: "", name: "", type: "401k", tiers: [[0, 0]], inDollars: false, max: 0, auto: 0, vesting: "", trueUp: "unknown", catchUp: "unknown", roth: "unknown", afterTax: "unknown", window: "unknown", windowProvider: "", windowFee: "", windowCap: "", planFee: "", funds: [], ticker: "", sector: "", aliases: "", notes: "", source: "yours", checked: "", link: "" });
/* Whether we know how the match works. Labor Department filings only say that there is one, unless its notes spell it out;
   "checked" names the document a built-in match was read in. */
export const hasFormula = (plan) => plan.source === "yours" || !!plan.checked;

const cleanTiers = (tiers) => (tiers || []).map(([r, u]) => [num(r), num(u)]).filter(([r, u]) => r > 0 && u > 0).slice(0, 3);

/* The engine's match fields for a plan. */
export function tierFields(plan) {
  const [a, b, c] = cleanTiers(plan.tiers);
  return {
    k401MatchRatePct: a ? a[0] : 0, k401MatchCapPct: a ? a[1] : 0,
    k401Match2RatePct: b ? b[0] : 0, k401Match2CapPct: b ? b[1] : 0,
    k401Match3RatePct: c ? c[0] : 0, k401Match3CapPct: c ? c[1] : 0,
    k401MatchInDollars: a && plan.inDollars ? 1 : 0, k401MatchMaxDollars: num(plan.max), profitSharingPct: num(plan.auto),
  };
}

export function matchLabel(plan) {
  const has = cleanTiers(plan.tiers).length > 0, auto = num(plan.auto);
  if (!has && !auto) return !hasFormula(plan) ? "Match formula not in its filing" : plan.checked ? "No match" : "No match entered";
  return [has ? C.matchText(tierFields(plan)) : "", auto ? pct(auto, 1) + " of pay " + (has ? "on top" : "automatically") : ""].filter(Boolean).join(", plus ");
}

/* What the plan pays at your pay and age, through the same engine as everything else. */
export function planValue(plan, profile, deferralPct) {
  const p = Object.assign({}, profile, tierFields(plan), { planType: plan.type || "401k", k401MatchCatchUp: plan.catchUp || "unknown" });
  if (deferralPct != null) p.k401DeferralPct = deferralPct;
  const t = C.computeTaxProfile(p);
  return { now: t.k401EmployerMatch, full: t.k401MaxMatch, auto: t.profitSharing, gap: t.matchGap, fullPct: t.k401FullMatchPct, room: t.megaBackdoorRoom, limit: t.k401Limit, yours: t.k401EmployeeAnnual };
}

/* The changes that put a plan to work in your numbers. A plan without a formula clears a match that belonged to another
   employer, and keeps one you entered for this one. */
const first = (name) => String(name || "").toLowerCase().split(/[^a-z0-9&]+/).find((w) => w && w !== "the") || "";
export function planPatch(plan, state) {
  const moved = !!state.planName && first(state.planName) !== first(plan.name);
  const patch = { planId: plan.id, planName: plan.name, "profile.planType": plan.type || "401k", "profile.activeAccounts.k401": true };
  if (hasFormula(plan) || moved) for (const [k, v] of Object.entries({ ...tierFields(plan), k401MatchCatchUp: plan.catchUp || "unknown" })) patch["profile." + k] = v;
  if (plan.window && plan.window !== "unknown") patch["profile.planWindow"] = plan.window;
  else if (moved) patch["profile.planWindow"] = "unknown";
  if (plan.afterTax && plan.afterTax !== "unknown") patch["profile.planAfterTax"] = plan.afterTax;
  if (num(plan.planFee) > 0) patch["profile.feePct"] = num(plan.planFee);
  return patch;
}

/* The match in short form for files: 100@3+50@2, or 100@$6000+50@$11000 for steps in dollars.
   "limit" stands for everything up to the yearly limit. */
export const writeTiers = (plan) => cleanTiers(plan.tiers).map(([r, u]) => r + "@" + (plan.inDollars ? "$" + u : u >= 100 ? "limit" : u)).join("+");
export function readTiers(text) {
  const s = String(text || "").trim();
  if (!s) return { tiers: [] };
  if (/^[\d.]+@/.test(s)) return { inDollars: s.includes("$"), tiers: cleanTiers(s.split("+").map((t) => { const [r, u] = t.split("@"); return [r, /limit/i.test(u) ? 100 : String(u).replace(/[$,]/g, "")]; })) };
  const read = parsePlanText(s);
  return read ? { tiers: read.tiers, inDollars: read.inDollars } : { tiers: [] };
}

/* ---------- Reading HR text ----------
   Takes a paragraph from an offer letter, benefits page or plan summary and picks out the rules.
   Returns the fields it found plus notes on anything it had to assume. */
const PCT = "(\\d{1,3}(?:\\.\\d+)?)\\s*(?:%|percent)";
export function parsePlanText(raw) {
  const text = String(raw || "").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const low = text.toLowerCase(), out = { tiers: [], notes: [], found: [] };
  const vestSafe = low.replace(/[^.;]*\bvest[^.;]*/g, " ");   // "20% vested each year" isn't a match rate

  // Half (or some percent) of everything, up to the yearly limit.
  const irs = vestSafe.match(new RegExp(PCT + "[^.;%]{0,60}?(?:irs|annual|yearly|402\\(g\\)|federal)\\s*(?:contribution |deferral )?(?:limit|max|cap)"));
  const range = new RegExp(PCT + "[^.;%$]{0,60}?(?:between|from)\\s*" + PCT + "\\s*(?:and|to|-)\\s*" + PCT, "g");
  const step = new RegExp(PCT + "\\s*(?:match(?:ing)?|on|of|for)?[^.;%$]{0,60}?(?:first|next|up to|on|of|to)\\s*(?:the )?(?:first |next |an additional )?" + PCT, "g");
  let m, rest = vestSafe;
  while ((m = range.exec(vestSafe))) { out.tiers.push({ at: m.index, r: num(m[1]), u: num(m[3]) - num(m[2]) }); rest = rest.replace(m[0], " ".repeat(m[0].length)); }
  if (irs && !/first|next/.test(irs[0])) { out.tiers.push({ at: irs.index, r: num(irs[1]), u: 100 }); rest = rest.replace(irs[0], " ".repeat(irs[0].length)); }
  while ((m = step.exec(rest))) {
    if (/automatic|non-?elective|profit/.test(m[0])) continue;
    out.tiers.push({ at: m.index, r: num(m[1]), u: num(m[2]) });
  }
  const words = [[/(?:dollar[\s-]+for[\s-]+dollar|100 ?cents|\$1(?:\.00)? (?:for|per) (?:every )?\$1)[^.;%]{0,50}?(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/, 100],
    [/(\d{1,3})\s*cents[^.;%]{0,50}?(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/, 0], [/\$0?\.(\d{2})\s*(?:for|per|on)[^.;%]{0,50}?(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/, 0]];
  if (!out.tiers.length) for (const [re, r] of words) { m = vestSafe.match(re); if (m) { out.tiers.push({ at: m.index, r: r || num(m[1]), u: num(r ? m[1] : m[2]) }); break; } }
  out.tiers.sort((a, b) => a.at - b.at);
  out.tiers = cleanTiers(out.tiers.filter((t) => t.u > 0 && t.r <= 300).map((t) => [t.r, t.u]));
  if (!out.tiers.length) {   // steps in dollars: 100% of the first $6,000 you put in, then 50% of the next $11,000
    out.tiers = cleanTiers([...vestSafe.matchAll(new RegExp(PCT + "[^.;%$]{0,60}?(?:first|next)\\s*\\$\\s?([\\d,]+)", "g"))].map((x) => [x[1], x[2].replace(/,/g, "")]));
    out.inDollars = out.tiers.length > 0;
  }

  const cap = text.match(/(?:up to|cap(?:ped)?(?: at)?|max(?:imum)?(?: of)?|limit(?:ed)? (?:to|of)|no more than)\s*(?:a (?:maximum|total) of )?\$\s?([\d,]+(?:\.\d+)?)\s*(k)?/i);
  if (cap) { const v = num(cap[1].replace(/,/g, "")) * (cap[2] ? 1000 : 1); if (v >= 100 && v <= 80000) out.max = Math.round(v); }

  // One lone percent next to "match": the usual meaning is dollar for dollar up to that percent of pay.
  if (!out.tiers.length) {
    m = vestSafe.match(new RegExp("match[^.;$]{0,40}?" + PCT)) || vestSafe.match(new RegExp(PCT + "[^.;$]{0,25}?match"));
    if (m && !/automatic|non-?elective|profit/.test(m[0])) {
      const n = num(m[1]);
      if (n <= 15) { out.tiers = [[100, n]]; out.notes.push(`Read as dollar for dollar up to ${n}% of pay. Check that with HR.`); }
      else if (out.max) out.tiers = [[n, 100]];
    } else if (out.max && /dollar[\s-]+for[\s-]+dollar|\$1(?:\.00)? (?:for|per) (?:every )?\$1/.test(vestSafe)) out.tiers = [[100, 100]];
  }
  const auto = vestSafe.match(new RegExp(PCT + "[^.;%]{0,40}?(?:automatic|non-?elective|profit[\\s-]?sharing|core contribution|regardless|whether or not)")) ||
    vestSafe.match(new RegExp("(?:automatic(?:ally)?|non-?elective|profit[\\s-]?sharing|core contribution|contributes? (?:an additional|another))[^.;%]{0,40}?" + PCT));
  if (auto && !/enrol/.test(auto[0]) && num(auto[1]) <= 25) out.auto = num(auto[1]);

  const cliff = low.match(/(\d|one|two|three|four|five|six)[\s-]*(?:year|yr)s?[\s-]*(cliff|graded)/), over = low.match(/(?:vest[^.;]{0,60}?(?:over|after)|(?:over|after))\s*(\d|one|two|three|four|five|six)\s*(?:year|yr)s?[^.;]{0,30}(?:vest|\.|$)/);
  const n = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, yr = (x) => n[x] || x;
  if (/immediate(?:ly)?\b[^.;]{0,30}vest|vest[^.;]{0,30}immediate|100% vested|fully vested (?:from|on) day/.test(low)) out.vesting = "Immediate";
  else if (cliff) out.vesting = yr(cliff[1]) + "-year " + cliff[2];
  else if (/vest/.test(low) && over) out.vesting = yr(over[1]) + " years" + (/20%|25%|33%|per year|each year/.test(low) ? ", in steps" : "");

  if (/true[\s-]?up/.test(low)) out.trueUp = /no (?:annual )?true[\s-]?up/.test(low) ? "no" : "yes";
  const late = low.match(/catch[\s-]?up[^.;]{0,60}\bmatch|\bmatch[^.;]{0,60}catch[\s-]?up/);
  if (late) out.catchUp = /\b(no|not|never|without|excluding|exclude[sd]?|except|ineligible)\b|n't/.test(low.split(/[.;]/).find((x) => x.includes(late[0])) || late[0]) ? "no" : "yes";
  if (/roth/.test(low)) out.roth = /no roth/.test(low) ? "no" : "yes";
  if (/after[\s-]?tax|mega[\s-]?backdoor/.test(low)) out.afterTax = /no after[\s-]?tax/.test(low) ? "no" : "yes";
  if (/brokerage ?link|personal choice retirement|\bpcra\b|self[\s-]?directed brokerage|brokerage window|brokerage account option|\bsdba\b/.test(low)) {
    out.window = /(?:no|not|without)(?: offer)?(?: a)? (?:self[\s-]?directed )?brokerage/.test(low) ? "no" : "yes";
    out.windowProvider = /brokerage ?link/.test(low) ? "Fidelity BrokerageLink" : /personal choice|pcra/.test(low) ? "Schwab PCRA" : "";
  }
  out.type = /\b403\s?\(?b/.test(low) ? "403b" : /\b457\s?\(?b/.test(low) ? "457b" : /\btsp\b|thrift savings plan/.test(low) ? "tsp" : /simple ira/.test(low) ? "simple" : /sep ira/.test(low) ? "sep" : "401k";

  if (out.tiers.length) out.found.push("the match");
  if (out.max) out.found.push("a yearly cap of " + money(out.max));
  if (out.auto) out.found.push("an automatic " + pct(out.auto, 1));
  if (out.vesting) out.found.push("vesting");
  if (out.window) out.found.push("a brokerage window" + (out.window === "no" ? " (not offered)" : ""));
  if (out.afterTax === "yes") out.found.push("after-tax contributions");
  return out.found.length ? out : null;
}
