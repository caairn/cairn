import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { num, money, short, pct } from "../core/engine.js";
import { cx } from "./kit.jsx";

/* Round steps for an axis: 0, 1, 2, 3 or 0, 5, 10, never 3.75. */
const axis = (most) => { const e = Math.pow(10, Math.floor(Math.log10(Math.max(1, most) / 4))), step = [1, 2, 5, 10].map((k) => k * e).find((x) => most / x <= 5), n = Math.ceil(most / step); return Array.from({ length: n + 1 }, (_, i) => i * step); };

/* Charts are drawn at their real width, so labels stay the same size on a phone. */
function useWidth(start) {
  const ref = useRef(null), [w, setW] = useState(start);
  useLayoutEffect(() => { const see = () => ref.current && setW(Math.max(280, Math.round(ref.current.clientWidth))), o = new ResizeObserver(see); see(); o.observe(ref.current); return () => o.disconnect(); }, []);
  return [ref, w];
}

/* Moves a list of numbers to new values in a quarter of a second, from wherever they are now, so a change reads as movement.
   A list of another length, a hidden page or reduced motion goes straight there. */
export function useGlide(to) {
  const [now, setNow] = useState(to), live = useRef(to), key = to.join();
  useEffect(() => {
    const from = live.current, put = (v) => { live.current = v; setNow(v); };
    if (from.join() === key) return;
    if (from.length !== to.length || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return put(to);
    let frame; const start = performance.now(), step = (t) => { const k = Math.min(1, Math.max(0, t - start) / 250), e = 1 - (1 - k) ** 3; put(k === 1 ? to : to.map((v, i) => from[i] + (v - from[i]) * e)); if (k < 1) frame = requestAnimationFrame(step); };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return now.length === to.length ? now : to;
}

const clear = { paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 4, strokeLinejoin: "round" };   // keeps a line from running through the words on a chart
/* The simulation: the middle run, the band 8 in 10 runs fall inside, and a readout for any age. was: what the dashed line is. */
export function FanChart({ mc, retireAge, mark = `Retire at ${retireAge}`, target = 0, compare, was = "As it is now", height = 270 }) {
  const [at, setAt] = useState(null), [box, W] = useWidth(700);
  const H = height, L = 48, R = 14, T = 18, B = 28, n = mc.ages.length;
  // The top tenth of runs can dwarf everything else, so the scale follows the middle and lets the band clip.
  const most = Math.max(...mc.p90), ticks = axis(Math.max(...mc.p50, target, ...(compare ? compare.p50 : [0]), most * 0.55) * 1.04), ri = mc.ages.indexOf(retireAge);
  const drawn = useGlide([...mc.p10, ...mc.p50, ...mc.p90, ticks[ticks.length - 1], target, ri]), [top, goal, stop] = drawn.slice(3 * n), [low, mid, high] = [0, 1, 2].map((k) => drawn.slice(k * n, (k + 1) * n));
  const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - R), y = (v) => T + (1 - Math.min(1, Math.max(0, v) / top)) * (H - T - B);
  const line = (a) => a.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("");
  const band = line(high) + [...low].map((v, i) => [v, i]).reverse().map(([v, i]) => "L" + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("") + "Z";
  const show = at == null ? null : Math.max(0, Math.min(n - 1, at));
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (n - 1))); };
  return (
    <figure ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" tabIndex={0} aria-label={`Savings by age. Middle result at ${retireAge}: ${money(mc.p50[ri] || 0)}. ${pct(mc.successRatePct)} of simulations last to ${mc.endAge}.`}
        onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt((show ?? ri) + (e.key === "ArrowRight" ? 1 : -1)); } }}>
        {ticks.filter((t) => t <= top * 1.001).map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border)" /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11.5" fill="var(--muted)">{short(t).replace(/\.0+(?=\D|$)|(\.\d*[1-9])0+(?=\D|$)/, "$1")}</text></g>)}
        {mc.ages.map((a, i) => (a % 10 === 0 || i === 0) && !(i > 0 && a - mc.ages[0] < 4) ? <text key={a} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11.5" fill="var(--muted)">{a}</text> : null)}
        <path d={band} fill="var(--accent)" fillOpacity=".15" />
        {target > 0 && <><line x1={L} x2={W - R} y1={y(goal)} y2={y(goal)} stroke="var(--warn)" strokeWidth="1.5" strokeDasharray="5 5" /><text x={L + 6} y={y(goal) - 6} fontSize="11.5" fill="var(--ink)" {...clear}>Target {short(target)}</text></>}
        {ri >= 0 && <><line x1={x(stop)} x2={x(stop)} y1={T} y2={H - B} stroke="var(--muted)" strokeDasharray="3 4" /><text x={x(stop) + 6} y={T + 10} fontSize="11.5" fill="var(--ink)" {...clear}>{mark}</text></>}
        {compare && <path d={line(compare.p50)} fill="none" stroke="var(--s2)" strokeWidth="2" strokeDasharray="6 4" />}
        <path d={line(mid)} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {show != null && <g><line x1={x(show)} x2={x(show)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity=".5" /><circle cx={x(show)} cy={y(mc.p50[show])} r="4.5" fill="var(--accent)" stroke="var(--card)" strokeWidth="2" /></g>}
      </svg>
      {show != null && (
        <div className="pointer-events-none absolute top-2 z-10 rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-lg" style={x(show) > W / 2 ? { right: (1 - x(show) / W) * 100 + 2 + "%" } : { left: (x(show) / W) * 100 + 2 + "%" }}>
          <div className="mb-1 text-muted">Age {mc.ages[show]}</div>
          {[["Good years", mc.p90[show]], ["Middle", mc.p50[show]], ["Bad years", mc.p10[show]]].concat(compare ? [["Middle, " + was.charAt(0).toLowerCase() + was.slice(1), compare.p50[show]]] : []).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><strong>{money(v)}</strong><span className="text-muted">{k}</span></div>)}
        </div>
      )}
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4 bg-accent" />Middle result</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-3 w-4 rounded-sm bg-accent opacity-20" />8 in 10 results{most > top ? ", and the best ones run off the top" : ""}</span>
        {compare && <span className="inline-flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed" style={{ borderColor: "var(--s2)" }} />{was}</span>}
      </figcaption>
    </figure>
  );
}

/* Parts of a whole. Every part is also written out below, so color never carries the meaning alone. */
/* plain: just the bar, where a table beside it has the numbers. */
export function StackBar({ parts, total, format = short, share = true, plain }) {
  const list = parts.filter((p) => num(p.value) > 0), sum = total || list.reduce((s, p) => s + p.value, 0);
  const [on, setOn] = useState(null);
  if (!list.length) return null;
  return (
    <div>
      <div className="flex h-3.5 gap-[2px] overflow-hidden rounded-full" onMouseLeave={() => setOn(null)}>
        {list.map((p) => <div key={p.name} title={`${p.name}: ${format(p.value)}`} onMouseEnter={() => setOn(p.name)} style={{ width: (p.value / sum) * 100 + "%", background: p.color, opacity: on && on !== p.name ? 0.45 : 1 }} />)}
      </div>
      {!plain && <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
        {list.map((p) => <span key={p.name} className={cx("inline-flex items-center gap-1.5", on && on !== p.name && "opacity-50")} onMouseEnter={() => setOn(p.name)} onMouseLeave={() => setOn(null)}><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} /><span className="text-muted">{p.name}</span><strong className="font-semibold">{format(p.value)}</strong>{share && <span className="text-muted">{pct((p.value / sum) * 100)}</span>}</span>)}
      </div>}
    </div>
  );
}

/* Where taxable income falls in the federal brackets. */
export function BracketBar({ tax }) {
  let from = 0;
  const rows = [];
  for (const [cap, rate] of tax.brackets) {
    const inIt = Math.max(0, Math.min(tax.taxableIncome, cap) - from);
    if (inIt > 0 || !rows.length) rows.push({ rate, inIt, full: tax.taxableIncome >= cap, room: Number.isFinite(cap) ? cap - Math.max(from, tax.taxableIncome) : 0, width: Number.isFinite(cap) ? cap - from : inIt });
    if (tax.taxableIncome < cap) break;
    from = cap;
  }
  const most = Math.max(...rows.map((r) => r.width));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.rate} className="flex items-center gap-3 text-xs" title={`${money(r.inIt)} taxed at ${pct(r.rate * 100)}`}>
          <span className="w-9 shrink-0 text-right font-semibold">{pct(r.rate * 100)}</span>
          <div className="h-3.5 flex-1"><div className="h-full overflow-hidden rounded bg-track" style={{ width: Math.max(4, (r.width / most) * 100) + "%" }}><div className="h-full rounded-r bg-accent" style={{ width: (r.inIt / r.width) * 100 + "%" }} /></div></div>
          <span className="w-40 shrink-0 text-right text-muted"><strong className="font-semibold text-ink">{money(r.inIt)}</strong>, {money(r.inIt * r.rate)} tax</span>
        </div>
      ))}
    </div>
  );
}

export const Meter = ({ value, max = 100, label, tone }) => <div className="h-2 overflow-hidden rounded-full bg-track" role="img" aria-label={label}><div className="h-full rounded-full" style={{ width: Math.max(0, Math.min(100, (num(value) / Math.max(1e-9, max)) * 100)) + "%", background: tone === "warn" ? "var(--warn)" : "var(--accent)" }} /></div>;

/* Net worth over time, once there are two or more month-end marks. */
export function TrendLine({ points }) {
  const [at, setAt] = useState(null), [box, W] = useWidth(500);
  const H = 120, vs = points.map((p) => p.nw), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
  const x = (i) => 6 + (i / (points.length - 1)) * (W - 12), y = (v) => H - 22 - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 34), i = at ?? points.length - 1;
  return (
    <figure ref={box} onMouseLeave={() => setAt(null)}>
      <div className="flex justify-between text-xs"><strong>{money(points[i].nw)}</strong><span className="text-muted">{points[i].d}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Net worth from ${money(vs[0])} to ${money(vs[vs.length - 1])}`} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1))))); }}>
        <path d={points.map((p, k) => (k ? "L" : "M") + x(k) + "," + y(p.nw)).join("")} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx={x(i)} cy={y(points[i].nw)} r="4.5" fill="var(--accent)" stroke="var(--card)" strokeWidth="2" />
        <text x="6" y={H - 5} fontSize="11.5" fill="var(--muted)">{points[0].d}</text><text x={W - 6} y={H - 5} textAnchor="end" fontSize="11.5" fill="var(--muted)">{points[points.length - 1].d}</text>
      </svg>
    </figure>
  );
}

/* What you had at each check-in, over the line the plan drew. points: { at, day, you, plan }. next: where the plan goes from here. */
export function ProgressChart({ points, next, height = 170 }) {
  const [at, setAt] = useState(null), [box, W] = useWidth(460), H = height, L = 44, R = 12, T = 12, B = 22, n = points.length, show = Math.max(0, Math.min(n - 1, at ?? n - 1)), p = points[show];
  const vs = [...points.flatMap((k) => [k.you, k.plan]), next.plan], low = Math.min(...vs), high = Math.max(...vs), e = 10 ** Math.floor(Math.log10(Math.max(1, high - low))), step = [0.2, 0.5, 1, 2, 5].map((k) => k * e).find((k) => (high - low) / k <= 3.5) || 10 * e, bottom = Math.floor(low / step) * step, top = Math.max(bottom + step, Math.ceil(high / step) * step);
  const x = (t) => L + ((t - points[0].at) / (next.at - points[0].at)) * (W - L - R), y = (v) => T + (1 - (v - bottom) / (top - bottom)) * (H - T - B), line = (list) => list.map(([t, v], i) => (i ? "L" : "M") + x(t).toFixed(1) + "," + y(v).toFixed(1)).join(""), last = points[n - 1];
  const move = (ev) => { const r = ev.currentTarget.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W; setAt(points.reduce((a, k, i) => (Math.abs(x(k.at) - px) < Math.abs(x(points[a].at) - px) ? i : a), 0)); };
  return (
    <figure ref={box}>
      <figcaption className="mb-1 flex flex-wrap justify-between gap-x-4 text-xs"><span className="text-muted">{p.day}</span><span className="flex gap-4">
        <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4 bg-accent" /><span className="text-muted">You</span><strong className="font-semibold">{money(p.you)}</strong></span>
        <span className="inline-flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed" style={{ borderColor: "var(--s2)" }} /><span className="text-muted">Your plan</span><strong className="font-semibold">{money(p.plan)}</strong></span></span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" tabIndex={0} aria-label={`Your investments at each check-in next to your plan. On ${p.day} you had ${money(p.you)} and the plan had ${money(p.plan)}.`}
        onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={(ev) => { if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { ev.preventDefault(); setAt(show + (ev.key === "ArrowRight" ? 1 : -1)); } }}>
        {Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={L - 7} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{short(v)}</text></g>)}
        <text x={x(points[0].at)} y={H - 5} fontSize="11" fill="var(--muted)">{points[0].day}</text><text x={Math.min(x(last.at), W - R - 20)} y={H - 5} textAnchor="middle" fontSize="11" fill="var(--muted)">{last.day}</text>
        {at != null && <line x1={x(p.at)} x2={x(p.at)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity=".35" />}
        <path d={line([...points.map((k) => [k.at, k.plan]), [next.at, next.plan]])} fill="none" stroke="var(--s2)" strokeWidth="2" strokeDasharray="6 4" />
        <path d={line(points.map((k) => [k.at, k.you]))} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((k, i) => (n <= 14 || i === show) && <circle key={k.at} cx={x(k.at)} cy={y(k.you)} r={i === show ? 5 : 3.5} fill="var(--accent)" stroke="var(--card)" strokeWidth="2" />)}
      </svg>
    </figure>
  );
}
