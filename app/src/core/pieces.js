/* What you own and what you owe, one piece for each account and debt, for the bars on Overview and Accounts. The pieces add up to
   totals.grossAssets and totals.totalDebt. id: where it's said on Accounts. name: a word or two under it. says: the sentence it shows.
   to: the page it opens. color: by kind, so accounts of one kind sit together in one shade. */
import { C, num, money } from "./engine.js";
import { loan } from "./fields.js";

/* An account that isn't at work now. What it was called can be the employer, or already say what kind it is. */
export const extraName = (a) => (/401|403|457|\bira\b|roth/i.test(a.label || "") ? a.label.replace(/^Old\b/, "old") : (a.type === "k401" ? "old 401(k)" : a.type === "roth_ira" ? "Roth IRA" : "traditional IRA") + (a.label ? ` from ${a.label}` : ""));
const first = (t) => t.replace(/^./, (x) => x.toUpperCase());

export function owned(s, m) {
  const p = s.profile, t = m.totals, joint = p.filingStatus === "mfj", out = [];
  const add = (id, color, value, name, says, to = ["accounts", id]) => { if (num(value) > 0) out.push({ id, color: `var(--s${color})`, value: num(value), name, says: says(money(value)), to }); };
  const has = (id, color, value, name, theirs) => add((theirs ? "their-" : "your-") + id, color, value, theirs ? `Partner's ${name}` : first(name), (v) => `Your ${theirs ? "partner's " : ""}${name} has ${v}.`);
  const more = (types, color) => s.extraAccounts.filter((a) => types.includes(a.type) && (joint || a.owner !== "partner")).forEach((a) => add("x-" + a.id, color, a.balance, first(extraName(a)), (v) => `Your ${a.owner === "partner" ? "partner's " : ""}${extraName(a)} has ${v}.`));
  has("plan", 1, p.k401Balance, p.planType === "none" ? "plan from work" : C.planName(p)); has("457", 1, p.k457Balance, "457(b)");
  if (joint) has("plan", 1, p.partnerK401Balance, p.partnerPlanType === "none" ? "plan from work" : m.tax.partnerPlanName, true);
  more(["k401"], 1);
  has("roth", 2, p.iraRothBalance, "Roth IRA"); has("ira", 2, p.iraBalance, "traditional IRA");
  if (joint) { has("roth", 2, p.partnerIraRothBalance, "Roth IRA", true); has("ira", 2, p.partnerIraBalance, "traditional IRA", true); }
  more(["roth_ira", "trad_ira"], 2);
  has("hsa", 2, p.hsaBalance, "HSA"); if (joint) has("hsa", 2, p.partnerHsaBalance, "HSA", true);
  add("cash", 3, t.cash, "Cash", (v) => `You have ${v} in cash.`);
  add("brokerage", 4, t.brokerageVal, "Brokerage", (v) => `Your brokerage account has ${v}.`);
  add("home", 5, t.homeValue, "Home", (v) => `Your home is worth ${v}.`); add("vehicles", 5, t.vehicleValue, "Vehicles", (v) => `Your vehicles are worth ${v}.`);
  add("college", 5, t.college529, "College", (v) => `You have ${v} saved for college.`, ["goals", "college"]);
  return out;
}
export const owed = (s) => s.debts.filter((d) => num(d.balance) > 0).map((d) => ({ id: "debt-" + d.id, color: "var(--red)", value: num(d.balance), name: first(loan(d)), says: `You owe ${money(d.balance)} on your ${loan(d)}.`, to: ["accounts", "debt-" + d.id] }));

/* The pieces as they're drawn, in a bar where `whole` dollars take `room` pixels. Each is wide enough to press. That makes small ones look
   bigger than they are, so it may add a twentieth of the bar at most. Past that, the smallest share one piece, which opens on all of them.
   When the wide ones no longer fit beside them, those give up the room. */
export const LEAST = 24;
const PLACE = { brokerage: "brokerage-now", college: "college-now" };   // alone, these two open a page of their own
export function laid(list, whole, room) {
  const px = (v) => (v / whole) * room, wide = (x) => Math.max(LEAST, px(x.value)), small = list.filter((x) => px(x.value) < LEAST).sort((a, b) => a.value - b.value);
  const join = (n) => {
    if (n < 2) return list;
    const some = small.slice(0, n).reverse(), owe = /^debt-/.test(some[0].id), said = some.map((x) => `${x.name} ${money(x.value)}`), shown = said.length > 4 ? said.slice(0, 3) : said, value = some.reduce((a, x) => a + x.value, 0);
    return [...list.filter((x) => !some.includes(x)), { id: "small", color: owe ? "var(--red)" : "var(--s5)", value, name: "", says: `${n} smaller ${owe ? "debts" : "accounts"} come to ${money(value)}: ${shown.join(", ")}${said.length > 4 ? ` and ${said.length - 3} more` : ""}.`, to: ["accounts", some.map((x) => PLACE[x.id] || x.id).join(" ")] }];
  };
  let out = list;
  for (let n = 2; n <= small.length && out.reduce((a, x) => a + wide(x) - px(x.value), 0) > room / 20; n++) out = join(n);
  let k = 1, big = out.filter((x) => px(x.value) > LEAST);
  while (big.length) {
    k = Math.min(1, (room - LEAST * (out.length - big.length)) / big.reduce((a, x) => a + px(x.value), 0));
    const still = big.filter((x) => px(x.value) * k > LEAST); if (still.length === big.length) break; big = still;
  }
  return out.map((x) => ({ ...x, width: big.includes(x) ? px(x.value) * k : LEAST }));
}
