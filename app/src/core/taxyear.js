/* The tax year moves on by itself: once each January, as soon as that year has tables (engine/data.ts).
   A year picked in Settings stays until the January after. `yearAt` is the calendar year it was last settled in. */
import { C, num, model } from "./engine.js";

/* Steps toward a yearly limit. A new year brings new room, so a finished one opens again if there is any. */
const ROOM = { act_hsa: (t) => t.hsaEligible && t.hsaGap > 0, act_ira: (t, p) => num(p.iraAnnualContrib) < t.iraLimit, act_401k_max: (t) => t.k401Limit - t.k401EmployeeAnnual > 1 }, TICKS = ["completedActions", "planDone", "planSteps"];

/* The save with this year's tax rules, or the same save when there's nothing to move. */
export function onYear(s, now = new Date()) {
  const to = C.thisTaxYear(now), from = num(s.profile.taxYear), at = now.getFullYear();
  if (from >= to || num(s.yearAt) >= at) return s;
  const next = { ...s, profile: { ...s.profile, taxYear: to }, yearAt: at, yearNote: null };
  // What was sold last year stays in last year. Interest and dividends tend to come again, so they're kept.
  const sold = ["shortGains", "longGains"].filter((k) => num(s.profile[k]));
  if (sold.length) { for (const k of sold) next.profile[k] = 0; if (s.answered) next.answered = Object.fromEntries(Object.entries(s.answered).filter(([k]) => !sold.includes(k.slice(8)))); }
  if (!s.onboarded || s.isDemo) return next;
  const m = model(next), again = Object.keys(ROOM).filter((id) => (s.completedActions || {})[id] && ROOM[id](m.tax, next.profile));
  for (const k of TICKS) if (again.length && s[k]) next[k] = Object.fromEntries(Object.entries(s[k]).filter(([id]) => !again.includes(id)));
  next.yearNote = { from, to, again: m.plan.actions.filter((a) => again.includes(a.id)).length };   // the 401(k) step waits for the ones before it
  return next;
}
/* A year chosen by hand, which also puts the note away. */
export function pickYear(s, year, now = new Date()) { s.profile.taxYear = year; s.yearAt = now.getFullYear(); s.yearNote = null; }
