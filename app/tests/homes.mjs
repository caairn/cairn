/* One home for each number: a field can be typed on one page, or in the form (core/setup.js), and nowhere else. The monthly
   check-in is the one exception, since it records balances on a date. Reads the source, so no browser is needed. Sliders that
   only try a change don't save, so they don't count, and neither does a job offer, which is a second set of numbers. */
import { readFileSync, readdirSync } from "node:fs";
import { load, check, done } from "./core.mjs";

const M = await load(`export { FIELDS } from "./core/fields.js"; export { HOME } from "./core/setup.js"; export { HOME as PAGES } from "./core/ui.js";`);
const dir = new URL("../src/views/", import.meta.url), OUT = ["CheckIn.jsx", "Demo.jsx", "Offer.jsx"], read = (f) => readFileSync(new URL(f, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const views = readdirSync(dir).filter((f) => f.endsWith(".jsx") && !OUT.includes(f)), form = Object.entries(M.HOME).flatMap(([id, keys]) => keys.map((k) => [k, id])), inForm = new Map(form);
/* Where an input for a field is drawn: <Field name="cash" />, <Fields names={["cash"]} />, <Input>, <Q> and <Control>. <Shown> only shows one, with a link to the form. */
const drawn = (text) => { const names = new Set(); for (const [, tag] of text.matchAll(/<((?:Fields?|Input|Q|Control|StepField)\b(?:[^<>]|=>|<(?!\/?[A-Z]))*)/g)) for (const [, k] of tag.matchAll(/["'](\w+)["']/g)) if (M.FIELDS[k]) names.add(k); for (const [, k] of text.matchAll(/\bfield: "(\w+)"/g)) if (M.FIELDS[k]) names.add(k); return names; };   // field: how a line on Accounts names its box
const at = {}; for (const f of views) for (const k of drawn(read(f))) (at[k] ||= []).push(f);

check("every field has one home, in the form or on a page", Object.keys(M.FIELDS).filter((k) => !["name", "payPeriods", "partnerPayPeriods"].includes(k) && (inForm.has(k) ? 1 : 0) + (M.PAGES[k] ? 1 : 0) !== 1), []);   // your name is in Settings, and how often you're paid on the paycheck helper
check("the form has each field once", form.map(([k]) => k).filter((k, i, all) => all.indexOf(k) !== i), []);
const FORM = ["Setup.jsx", "PlanParts.jsx"];   // the match is drawn in PlanParts, for the form
check("nothing the form holds can be typed on a page", Object.entries(at).filter(([k]) => inForm.has(k)).map(([k, list]) => [k, list.filter((f) => !FORM.includes(f))]).filter(([, list]) => list.length).map(([k, list]) => k + " on " + list.map((f) => f.replace(".jsx", "")).join(", ")), []);
check("nor can anything else be typed on two pages", Object.entries(at).filter(([k, list]) => !inForm.has(k) && list.length > 1).map(([k, list]) => k + " on " + list.join(", ")), []);
/* The lists too: each editor is used in one place. */
const LISTS = { DebtRows: "Setup.jsx", ExtraRows: "Setup.jsx", MatchFields: "Setup.jsx", HoldingRows: "Accounts.jsx" };
check("each list has one editor", Object.entries(LISTS).flatMap(([tag, home]) => views.filter((f) => f !== home && new RegExp("<" + tag + "\\b").test(read(f))).map((f) => tag + " on " + f)), []);
check("no page draws whatever is missing as boxes", views.filter((f) => !FORM.includes(f) && f !== "Accounts.jsx" && /<Fields names=\{\w+\}/.test(read(f))), []);
check("and the form has the employer", views.filter((f) => f !== "Setup.jsx" && /<PlanPicker s=\{s\} \/>/.test(read(f))), []);
done("homes");
