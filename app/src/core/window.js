/* The brokerage window: a self-directed account inside a 401(k), 403(b) or 457(b). Schwab calls its version the
   Personal Choice Retirement Account (PCRA) and Fidelity calls its BrokerageLink.
   Works out whether one fits these numbers, on fees and on mix. Sources are in Sources and limits. */
import { C, model, num, money, pct, clamp } from "./engine.js";
import { byThen } from "./extras.js";

export const INDEX_FEE = 0.05;    // broad index funds; many charge less (Morningstar, 2026)
export const WINDOW_FEE = 100;    // top of the usual $40 to $100 yearly range (ERISA Advisory Council, 2021)
export const canHaveWindow = (p) => ["401k", "403b", "457b"].includes(p.planType);

export function windowCase(state) {
  const m = model(state), p = state.profile, bal = num(p.k401Balance), status = p.planWindow || "unknown";
  const mix = m.port.accounts.k401 && m.port.accounts.k401.mix, plan = (state.plans || []).find((x) => x.id === state.planId) || {};
  const typedFee = !state.answered || state.answered["profile.feePct"];
  const planFee = num(plan.planFee) || (mix && mix.er != null && mix.erCoverage >= 0.5 ? mix.er : typedFee ? num(p.feePct) : 0);
  const feeTyped = plan.windowFee !== "" && plan.windowFee != null, winFee = feeTyped ? num(plan.windowFee) : WINDOW_FEE;   // dollars a year, never a share of the balance
  const years = Math.max(1, num(p.retireAge) - num(p.age)), by = byThen(m), cap = num(plan.windowCap) || 0;
  const moved = bal * (cap ? Math.min(1, cap / 100) : 1);
  const grown = planFee > 0 && moved > 0 ? within0(state, () => C.computeWindowGain(moved, planFee, INDEX_FEE, winFee, years, C.planReturn(p) * 100)) : null;
  const gain = grown ? grown.gain : 0, breakEven = grown ? grown.paysFrom : 0, paysNow = !!grown && moved >= breakEven;   // this year's cheaper funds already cover the fee
  const planYearly = moved * planFee / 100, yearly = moved * INDEX_FEE / 100 + winFee;   // dollars this year, each way
  const stocks = mix ? Math.round((mix.us + mix.intl + (mix.crypto || 0)) * 100) : 0, target = m.port.target.stocks, off = Math.abs(stocks - target);
  const single = !!mix && (mix.kind === "tdf" || mix.kind === "assumed");
  const held = p.acctMix && p.acctMix.k401 && (p.acctMix.k401.window || []).reduce((s, h) => s + num(h.value), 0);

  let fit = "none";
  if (canHaveWindow(p) && status !== "no") {
    if (bal <= 0) fit = "later";
    else if (gain >= 1000 && paysNow) fit = "strong";
    else if (bal >= 25000 && (off >= 10 || !planFee)) fit = "good";
    else if (planFee > 0 && planFee <= 0.1) fit = "cheap";   // the plan's own funds already cost very little
    else fit = "small";
  }
  const verdict = {
    strong: `It fits you well. At today's balance it could leave you about ${money(gain)} more ${by}, after a ${money(winFee)} yearly window fee.`,
    good: off >= 10 && single ? `It fits you well. ${mix.kind === "assumed" ? `A typical target-date fund for your age holds about ${stocks}% stocks` : `Your plan money sits at about ${stocks}% stocks`} and ${!state.answered || state.answered["profile.risk"] ? "your" : `a ${C.riskLabel(p.risk).toLowerCase()}`} risk level calls for ${target}%. A window lets you set the mix yourself.` : "It's worth opening. You'd choose the mix, and most broad index funds there cost under 0.10% a year.",
    cheap: `Your plan already costs about ${pct(planFee, 2)}, so fees alone don't make the case. Open one if you want a mix or a sector your plan's menu doesn't have.`,
    small: breakEven > moved && Number.isFinite(breakEven) ? `Worth knowing about, but wait. Below about ${money(Math.ceil(breakEven / 1000) * 1000)}, a ${money(winFee)} yearly fee costs more than the cheaper funds save.${gain >= 1000 ? ` Past that it pays off: even today's balance could end up about ${money(gain)} ahead ${by}.` : ""}` : "Worth a look as your balance grows.",
    later: "Worth a look once you have a balance. Check now if your plan offers one.",
    none: "",
  }[fit];
  // The step's "Show the math". The same fee, cap and dates as the verdict, so the two always agree.
  const math = fit === "strong" ? [[cap ? "What your plan lets you move" : "In your plan", money(moved)], ["Fund fees now", `${pct(planFee, 2)}, ${money(planYearly)} this year`], ["Fees in a window", `${money(winFee)} a year${feeTyped ? "" : ", assumed"}, plus ${pct(INDEX_FEE, 2)} in index funds`], ["Years to retirement", m.goal.years ? String(years) : "0, so this is one year"], [`Difference ${by}`, money(gain)]] : null;
  return { fit, verdict, status, bal, moved, planFee, winFee, feeTyped, planYearly, yearly, gain, endPlan: grown ? grown.endPlan : 0, endWindow: grown ? grown.endWindow : 0, by, math, stocks, target, off, single, assumed: !!mix && mix.kind === "assumed", held: held || 0, years, breakEven, cap, provider: plan.windowProvider || "", known: !!planFee };
}
const within0 = (state, fn) => { const live = C.state; C.state = state; try { return fn(); } finally { C.state = live; } };

export const WINDOW_PROS = [
  ["Lower fees", "Broad index funds averaged 0.09% a year in 2025 and many charge under 0.05%. Plan menus can cost several times that."],
  ["A mix that fits your risk", "A target-date fund sets stocks and bonds by its year alone. A window lets the mix follow your own risk level."],
  ["Parts of the market your plan skips", "Small companies, real estate, health care, energy, technology and others, by asset class or sector."],
  ["Still tax-sheltered", "It stays inside your plan, so trades and rebalancing there don't create a tax bill."],
];
export const WINDOW_CONS = [
  ["You do the upkeep", "Rebalance at least yearly and ease toward bonds as retirement nears. A target-date fund does both for you."],
  ["Nobody reviews your picks", "The plan's fiduciaries don't monitor what you buy in the window."],
  ["Fees and rules", "Windows often cost $0 to $100 a year, and some plans cap them, often at half your balance."],
  ["Sector bets cut both ways", "One sector can trail the whole market for a decade or more. The Nasdaq Composite took 15 years to pass its March 2000 peak."],
];
export const WINDOW_STEPS = [
  ["ask", "Find out if your plan has one", "Search your plan's website for \"brokerage\", \"PCRA\", \"BrokerageLink\" or \"self-directed\", or ask HR."],
  ["rules", "Check the fee, any cap and what you can buy", "All three are in the plan's yearly fee disclosure, the 404a-5 notice."],
  ["open", "Open the window", "You start it from your plan's website. It opens under your plan, not as a separate account at a bank."],
  ["core", "Keep future contributions in the plan's funds", "Payroll money almost always lands there first. Many plans want a small minimum left in the core funds."],
  ["move", "Move money across and set your mix", "Match it to your target below. Moving money inside the plan isn't a withdrawal and isn't taxed."],
  ["repeat", "Set a yearly reminder to rebalance", "Once a year is enough for most people. Bring it back to target and move newer contributions over."],
];
export const HR_NOTE = "Hi, I have a question about our retirement plan. Does it offer a self-directed brokerage option (a brokerage window, such as Schwab PCRA or Fidelity BrokerageLink)? If so, could you tell me: 1) the yearly fee and any trading fees, 2) whether there is a limit on how much of my balance I can move there, 3) what I can buy in it, and 4) how to open it? Thank you.";

/* A window mix: broad core at your target, with an optional tilt taken from the stock part. */
export const TILTS = [["tech", "Technology"], ["health", "Health care"], ["energy", "Energy"], ["reit", "Real estate"], ["fin", "Financials"], ["util", "Utilities"], ["small", "Small-company value"], ["em", "Emerging markets"], ["div", "Dividend payers"]];
export function windowMix(state, amount) {
  const t = model(state).port.target, w = state.windowPlan || {}, total = num(amount);
  const tilts = Object.entries(w.tilts || {}).filter(([k, v]) => num(v) > 0 && TILTS.some(([id]) => id === k)).map(([k, v]) => [TILTS.find(([id]) => id === k)[1], clamp(num(v), 0, 10)]);
  const tilt = Math.min(t.stocks, tilts.reduce((s, [, v]) => s + v, 0)), left = t.stocks - tilt, usShare = t.stocks > 0 ? t.usStock / t.stocks : 0;
  const rows = [["Broad US stocks", left * usShare], ["Broad international stocks", left * (1 - usShare)], ["Bonds", t.bonds], ...tilts].filter(([, v]) => v > 0.05);
  return { tilt, rows: rows.map(([name, share]) => ({ name, share, dollars: total * share / 100 })) };
}
