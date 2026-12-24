/* Finding a plan. Three sources, searched together: plans you added, large employers whose match was read in their own
   filing (data/employer-matches.csv), and every other 401(k) and 403(b) plan with 100 or more people that filed with the
   Labor Department (data/plan-directory.tsv.gz). The files are packed into the page as data; adding plans changes no code. */
import { num } from "../core/engine.js";
import { plansFromCsv } from "./csv.js";
import { blankPlan, hasFormula, tierFields } from "./match.js";

const text = (id) => { const el = typeof document !== "undefined" && document.getElementById(id); return el ? el.textContent.trim() : ""; };
const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const NOISE = /\b(inc|incorporated|corp|corporation|co|company|companies|llc|llp|lp|ltd|plc|the|and|of|holdings?|group|usa|us|plan|savings|retirement|401 k|401k)\b/g;
export const bare = (s) => fold(s).replace(NOISE, " ").replace(/\s+/g, " ").trim() || fold(s);

let reported = null;
export function reportedPlans(csv) {
  if (!reported || !reported.length) reported = plansFromCsv(csv || text("data-matches"), "reported").plans.map(index);
  return reported;
}
function index(p) {
  return Object.assign(p, { key: bare(p.name), words: bare(p.name + " " + p.aliases + " " + p.ticker).split(" ") });
}

/* One line per plan, written by tools/build-directory.py: employer, city, state, plan name, people, flags,
   employer dollars per person, employer cents per employee dollar, plan year. */
let filings = null, loading = null;
const unpack = (packed) => fetch("data:application/gzip;base64," + packed).then((r) => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text());
function readLine(line, into) {
  const c = line.split("\t");
  if (c.length < 9) return;
  if (!c[5].includes("L")) { const key = bare(c[0]); into.push({ c, key, words: (c[3] ? key + " " + bare(c[3]) : key).split(" ") }); return; }
  const listed = reportedPlans().find((p) => p.name === c[0]);   // one of the large employers: add what its filing shows
  if (listed) listed.filed = facts(c);
}
export function readFilings(tsv) { const all = []; for (const line of tsv.split("\n")) readLine(line, all); return (filings = all); }
/* The same a few milliseconds at a time, so the page never stalls while 55,000 plans are read. */
async function readInTurns(tsv) {
  const all = []; let turn = performance.now();
  for (const line of tsv.split("\n")) {
    readLine(line, all);
    if (performance.now() - turn > 8) { await new Promise((next) => setTimeout(next)); turn = performance.now(); }
  }
  return (filings = all);
}
/* Starts once the page that asked for it is drawn: reading a megabyte of text would hold it up. */
export function loadFilings() {
  if (filings) return Promise.resolve(filings);
  if (typeof document === "undefined" || typeof DecompressionStream === "undefined") return Promise.resolve((filings = []));
  return loading || (loading = new Promise((drawn) => setTimeout(drawn, 50)).then(() => unpack(text("data-directory"))).then(readInTurns).catch(() => (filings = [])));
}
let has = null;
export const hasFilings = () => (has ??= text("data-directory").length > 0);
/* What a filing shows. each: employer dollars per person that year, match and automatic money together. */
const facts = (c) => ({ people: +c[4], matches: c[5].includes("M"), window: c[5].includes("B"), enrolls: c[5].includes("A"), each: +c[6], cents: c[7] === "" ? null : +c[7], year: "20" + c[8] });
const asPlan = ({ c, key }) => { const filed = facts(c), type = c[5].includes("3") ? "403b" : "401k"; return Object.assign(blankPlan(), {
  id: "dol-" + fold(c[0] + " " + c[3] + " " + c[2]).replace(/ /g, "-"), key, name: c[0], place: [c[1], c[2]].filter(Boolean).join(", "), planName: c[3] || (type === "403b" ? "403(b) plan" : "401(k) plan"), type, tiers: [], window: filed.window ? "yes" : "unknown", filed, source: "dol",
}); };

/* How well a name fits what was typed: 0 for no match. Tolerates one slip in words of five letters or more. */
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, slips = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++slips > 1) return false;
    if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return slips + (a.length - i) + (b.length - j) <= 1;
}
function score(q, toks, key, words, loose) {
  if (key === q || words.includes(q)) return 100;
  if (key.startsWith(q)) return 85 - Math.min(20, key.length - q.length) / 2;
  if (toks.every((t) => words.some((w) => w.startsWith(t)))) return 65 - Math.min(20, key.length) / 4;
  if (loose && toks.every((t) => words.some((w) => w.startsWith(t) || (t.length > 4 && (near(t, w) || near(t, w.slice(0, t.length))))))) return 40;
  return 0;
}

export function searchPlans(query, mine = [], opts = {}) {
  const q = bare(query), toks = q.split(" ").filter(Boolean), limit = opts.limit || 40;
  const own = mine.map((p) => index(Object.assign({}, p)));
  const pool = own.concat(reportedPlans());
  const fits = (p) => !opts.window || p.window === "yes";
  if (!q) return pool.filter((p) => fits(p) && (!opts.sector || p.sector === opts.sector || p.source === "yours")).slice(0, 400);
  const hits = [];
  for (const p of pool) { const s = fits(p) && score(q, toks, p.key, p.words, true); if (s) hits.push([s + (p.source === "yours" ? 30 : 10), p]); }
  const look = (loose) => { for (const f of filings || []) { if (opts.window && !f.c[5].includes("B")) continue; const x = score(q, toks, f.key, f.words, loose); if (x) hits.push([x + Math.min(8, Math.log10(+f.c[4] + 1) * 1.6), f]); } };
  look(false);
  if (!hits.length) look(true);
  hits.sort((a, b) => b[0] - a[0]);
  return hits.slice(0, limit).map(([, h]) => (h.c ? asPlan(h) : h));
}
export const reportedPlan = (id) => (id && reportedPlans().find((p) => p.id === id)) || null;
/* Whether the match in use needs a look: the plan's filing doesn't give the formula, or it says something different.
   Ticking the step on Plan settles it either way. */
export function matchDoubt(state) {
  const id = state.planId, used = reportedPlan(id), p = state.profile;
  if (!id || p.planType === "none" || (state.completedActions || {})["check_" + id]) return null;
  if (/^dol-/.test(id) || (used && !hasFormula(used))) return { id, name: state.planName, link: used && used.link };
  return used && Object.entries(tierFields(used)).some(([k, v]) => num(p[k]) !== v) ? { id, name: used.name, plan: used } : null;
}
/* What the match comes to when a plan works it out on each paycheck and never trues it up, if that's less than on the whole
   year. null when it makes no difference, or the plan is known to true up. */
export function paycheckMatch(state, tax) {
  const id = state.planId, used = id && ((state.plans || []).find((x) => x.id === id) || reportedPlan(id));
  return tax.k401EmployerMatch - tax.k401MatchByPaycheck > Math.max(25, tax.k401EmployerMatch / 100) && (!used || used.trueUp !== "yes") ? tax.k401MatchByPaycheck : null;
}
/* What a plan's own document says about matching catch-up money, for numbers saved before Cairn asked. Your own answer stays,
   and so does a match you changed. The marks behind "What changed" get it too, since nothing changed. */
export function withPlanRules(state) {
  const used = reportedPlan(state.planId), said = (v) => v === "yes" || v === "no";
  if (!used || !said(used.catchUp) || said(state.profile.k401MatchCatchUp)) return state;
  const same = (p) => p && p.planType === used.type && Object.entries(tierFields(used)).every(([k, v]) => num(p[k]) === v), fill = (x) => ({ ...x, profile: { ...x.profile, k401MatchCatchUp: used.catchUp } });
  return !same(state.profile) ? state : { ...fill(state), ...(state.marks ? { marks: state.marks.map((k) => (same(k.profile) ? fill(k) : k)) } : {}) };
}
/* Whether there's a plan that may have a match nobody has told Cairn about. Then "no match" would be a guess. */
export function matchUnknown(state) {
  if (["none", "sep"].includes(state.profile.planType) || num(state.profile.k401MatchRatePct)) return false;
  const doubt = matchDoubt(state);
  return doubt ? !doubt.plan : !!state.answered && !state.answered["profile.k401MatchRatePct"] && !state.planId;
}
export const sectors = () => [...new Set(reportedPlans().map((p) => p.sector))];
/* The plan someone means by a name in a sentence. With 55,000 filings nearly any word starts somebody's name, so those
   need the whole name, two words of it, or one word of a large employer's. */
export function findPlan(name, mine) {
  const q = bare(name), hit = searchPlans(name, mine, { limit: 1 })[0];
  if (!hit || hit.source !== "dol") return hit || null;
  return hit.key === q || (hit.key.startsWith(q + " ") && (q.includes(" ") || hit.filed.people >= 1000)) ? hit : null;
}
