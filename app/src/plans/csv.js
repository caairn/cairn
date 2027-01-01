/* Plans in and out as CSV: the built-in employer file and your own lists use the same columns. */
import { blankPlan, readTiers, writeTiers } from "./match.js";
import { num } from "../core/engine.js";

export const COLUMNS = ["employer", "type", "match", "max_match", "automatic_pct", "vesting", "true_up", "catch_up_match", "roth", "after_tax", "brokerage_window", "window_provider", "window_fee", "window_cap_pct", "plan_fee_pct", "ticker", "sector", "aliases", "notes", "checked", "source_url"];
const FIELD = { employer: "name", max_match: "max", automatic_pct: "auto", true_up: "trueUp", catch_up_match: "catchUp", after_tax: "afterTax", brokerage_window: "window", window_provider: "windowProvider", window_fee: "windowFee", window_cap_pct: "windowCap", plan_fee_pct: "planFee", source_url: "link" };
const NUMBERS = { max: 1, auto: 1, windowFee: 1, windowCap: 1, planFee: 1 }, CHOICES = { trueUp: 1, catchUp: 1, roth: 1, afterTax: 1, window: 1 };
// Headings people are likely to use in their own sheets.
const ALIAS = { company: "employer", name: "employer", plan: "employer", sponsor: "employer", plan_type: "type", match_formula: "match", employer_match: "match", formula: "match", cap: "max_match", match_cap: "max_match", max: "max_match", automatic: "automatic_pct", nonelective: "automatic_pct", profit_sharing: "automatic_pct", window: "brokerage_window", brokerage: "brokerage_window", pcra: "brokerage_window", fee: "plan_fee_pct", expense_ratio: "plan_fee_pct", after_tax_roth: "after_tax", mega_backdoor: "after_tax" };

export function parseCsv(text) {
  const rows = [[""]], s = String(text || "").replace(/^\uFEFF/, "").trim();
  const sep = (s.split("\n")[0].match(/\t/g) || []).length > 1 ? "\t" : ",";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], row = rows[rows.length - 1];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; } else row[row.length - 1] += c; }
    else if (c === '"') quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

const yesNo = (v) => (/^(y|yes|true|1)$/i.test(v) ? "yes" : /^(n|no|false|0)$/i.test(v) ? "no" : "unknown");
const kind = (v) => { const k = String(v || "").toLowerCase().replace(/[^a-z0-9]/g, ""); return k.startsWith("403") ? "403b" : k.startsWith("457") ? "457b" : k.startsWith("tsp") ? "tsp" : k.startsWith("simple") ? "simple" : k.startsWith("sep") ? "sep" : "401k"; };
export const planId = (name) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/* {plans, problems}: a row without an employer, or with a match nobody can read, is reported by line. */
export function plansFromCsv(text, source = "yours") {
  const rows = parseCsv(text);
  if (!rows.length) return { plans: [], problems: ["The file is empty."] };
  const keys = rows[0].map((h) => { const k = h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""); return ALIAS[k] || k; });
  if (!keys.includes("employer")) return { plans: [], problems: ["The first line needs column names, including one called employer."] };
  const plans = [], problems = [];
  rows.slice(1).forEach((r, i) => {
    const row = Object.fromEntries(keys.map((k, j) => [k, r[j] || ""]));
    if (!row.employer) return problems.push(`Line ${i + 2} has no employer name.`);
    const plan = Object.assign(blankPlan(), { id: source === "yours" ? "my-" + planId(row.employer) : planId(row.employer), source, type: kind(row.type) }, readTiers(row.match));
    for (const col of COLUMNS) {
      const f = FIELD[col] || col;
      if (col === "type" || col === "match" || !(col in row)) continue;
      plan[f] = CHOICES[f] ? yesNo(row[col]) : NUMBERS[f] ? (row[col] === "" ? (f === "max" || f === "auto" ? 0 : "") : num(row[col].replace(/[$,%]/g, ""))) : row[col];
    }
    if (row.match && !plan.tiers.length) problems.push(`${row.employer}: couldn't read the match "${row.match}". Added without it.`);
    plans.push(plan);
  });
  return { plans, problems };
}

const cell = (v) => { const s = v === "unknown" || v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : /^[=+@-]/.test(s) ? "'" + s : s; };
export const plansToCsv = (plans) => [COLUMNS.join(",")].concat(plans.map((p) => COLUMNS.map((c) => cell(c === "match" ? writeTiers(p) : p[FIELD[c] || c] || "")).join(","))).join("\n");
export const TEMPLATE = COLUMNS.join(",") + "\nExample Co,401k,100@3+50@2,,,3-year cliff,yes,no,yes,no,yes,Schwab PCRA,50,95,0.35,,,,,,\nAnother Co,403b,50% of the first 6%,5000,2,Immediate,,,,,,,,,,,,,,,\n";
