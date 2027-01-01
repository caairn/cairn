import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { num, money, short, pct } from "../core/engine.js";
import { laid } from "../core/pieces.js";
import { go } from "../core/ui.js";
import { cx } from "./kit.jsx";

/* Round steps for an axis: 0, 1, 2, 3 or 0, 5, 10, never 3.75. */
const axis = (most) => { const e = Math.pow(10, Math.floor(Math.log10(Math.max(1, most) / 4))), step = [1, 2, 5, 10].map((k) => k * e).find((x) => most / x <= 5), n = Math.ceil(most / step); return Array.from({ length: n + 1 }, (_, i) => i * step); };

/* Charts are drawn at their real width, so labels stay the same size on a phone. */
function useWidth(start) {
  const [el, ref] = useState(null), [w, setW] = useState(start);   // the element as state, since a picture with nothing in it yet isn't on the page
  useLayoutEffect(() => { if (!el) return undefined; const see = () => setW(Math.max(280, Math.round(el.clientWidth))), o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, [el]);
  return [ref, w, el];
}
/* The same for a chart that takes the height its page has left for it. */
function useSize(start, tall) {
  const [ref, w, el] = useWidth(start), [h, setH] = useState(tall);
  useLayoutEffect(() => { if (!el) return undefined; const see = () => setH(Math.max(120, Math.round(el.clientHeight) || tall)), o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, [el]);
  return [ref, w, h];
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

/* How wide words are on the page, to tell if there's room for them. */
let pen; const long = (words, size = 15, weight = 400) => { pen = pen || document.createElement("canvas").getContext("2d"); pen.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; return pen.measureText(words).width; };
/* How much of a box, [left, right, top, bottom], these lines run through. lines: lists of [x, y]. */
const crossed = ([l, r, t, b], lines) => { let n = 0; for (const a of lines) for (let i = 1; i < a.length; i++) { const [[x0, y0], [x1, y1]] = [a[i - 1], a[i]]; for (let x = Math.max(l, x0); x <= Math.min(r, x1); x += 3) { const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1); if (y > t && y < b) n++; } } return n; };
/* Where the words for a dotted line at `y` go: over it or under it, at an end or else anywhere along it, as long as nothing's in the way. cost: how much is in the way of a box. */
const beside = (y, w, px, edge, W, cost, right) => { const ends = [edge, W - edge - w]; return [...(right ? ends.reverse() : ends), ...Array.from({ length: 11 }, (_, i) => edge + ((W - 2 * edge - w) * (i + 1)) / 12)].flatMap((x) => [[x, y - 10], [x, y + px + 7]]).find(([x, base]) => !cost([x - 3, x + w + 3, base - px, base + 5])); };
const clear = { paintOrder: "stroke", stroke: "var(--bg)", strokeWidth: 5, strokeLinejoin: "round" };   // keeps a line from running through the words on a chart
/* The same words at the top of a chart, after a bit of the dotted line, for when there's no clear spot beside it. */
const Key = ({ x, px, children }) => <><line x1={x + 1} x2={x + 19} y1={px - 4} y2={px - 4} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="1.5 5" strokeLinecap="round" /><text x={x + 26} y={px} fontSize={px} fill="var(--muted)" {...clear}>{children}</text></>;
/* The simulation: the middle run, the band 8 in 10 runs fall inside, and a readout for any age. was: what the gray line is. */
export function FanChart({ mc, retireAge, mark = `${short(mc.p50[mc.ages.indexOf(retireAge)] || 0)} when you stop`, target = 0, compare, was = "As it is now", height = 300 }) {
  const [at, setAt] = useState(null), [box, W] = useWidth(700);
  const H = W < 640 ? Math.min(height, 240) : height, L = 0, R = 0, T = 26, B = 28, px = W < 640 ? 14 : 15, n = mc.ages.length;
  // The best tenth of markets can dwarf everything else, so the scale fits the plan: the middle line, what's enough, and the band up to the age that's marked. Past that the band runs off the top.
  const most = Math.max(...mc.p90), ri = mc.ages.indexOf(retireAge), ticks = axis(Math.max(...mc.p50, target, ...[mc, compare].filter(Boolean).flatMap((a) => [...a.p50, a.p90[Math.max(0, ri)]])) * 1.04);
  const drawn = useGlide([...mc.p10, ...mc.p50, ...mc.p90, ticks[ticks.length - 1], target, ri]), [top, goal, stop] = drawn.slice(3 * n), [low, mid, high] = [0, 1, 2].map((k) => drawn.slice(k * n, (k + 1) * n));
  const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - R), y = (v) => T + (1 - Math.min(1, Math.max(0, v) / top)) * (H - T - B);
  const line = (a) => a.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("");
  const band = line(high) + [...low].map((v, i) => [v, i]).reverse().map(([v, i]) => "L" + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("") + "Z";
  const edge = 4;
  // What "enough" is goes beside its own line where nothing runs through it, or else at the top with a bit of the dotted line before it.
  const enough = `Enough is about ${short(target)}`, room = long(enough, px), rest = (v) => T + (1 - Math.min(1, Math.max(0, v) / ticks[ticks.length - 1])) * (H - T - B), lines = [mc.p50, ...(compare ? [compare.p50] : [])].map((a) => a.map((v, i) => [x(i), rest(v)])), spot = target > 0 && beside(rest(target), room, px, edge, W, (b) => (b[3] > H - B ? 1e3 : crossed(b, lines)), true), keyed = target > 0 && !spot, [enoughX, enoughBase] = spot || [0, 0], enoughY = enoughBase - rest(target);
  const midY = y(mid[Math.round(Math.max(0, Math.min(n - 1, stop)))]), big = W < 640 ? 16 : 18, wide = mark.length * big * 0.52, right = x(ri) - 12 - wide < edge, from = right ? Math.min(x(stop) + 14, W - edge - wide) : x(stop) - 12 - wide, above = Math.min(...[mid, ...(compare ? [compare.p50] : [])].flatMap((a) => a.filter((_, i) => x(i) > from - 6 && x(i) < from + wide + 6).map(y))) - 12, over = Math.min(above, midY - 18), sit = target > 0 && over > y(goal) - 5 && over - big < y(goal) ? y(goal) - 9 : over, markY = Math.max(T, spot && from < enoughX + room + 8 && from + wide > enoughX - 8 && sit > y(goal) + enoughY - px - 5 && sit - big < y(goal) + enoughY + 5 ? y(goal) + enoughY - 6 - px : sit);   // over the other label where they'd run into each other, and over any line that runs through the words
  // The age by which the poorest tenth have nothing left, named beside its dot where no line runs through the words, or else under the chart.
  const gone = mc.p10.findIndex((v) => v < 1), out = gone > 0 && `1 in 10 run out by ${mc.ages[gone]}`, outW = out ? long(out, px, 600) : 0, outY = H - B - 9, outX = out && [x(gone) + 10, x(gone) - 10 - outW].find((from) => from >= 0 && from + outW <= W && !crossed([from - 3, from + outW + 3, outY - px, outY + 5], lines) && (keyed || !target || from > enoughX + room + 8 || from + outW < enoughX - 8 || enoughBase < outY - px - 5));
  const keyX = from < room + 40 && markY - big < px + 6 ? W - edge - room - 26 : edge;
  const show = at == null ? null : Math.max(0, Math.min(n - 1, at));
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (n - 1))); };
  return (
    <figure ref={box} className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" tabIndex={0} aria-label={`Savings by age. Middle result at ${retireAge}: ${money(mc.p50[ri] || 0)}. ${pct(mc.successRatePct)} of simulations last to ${mc.endAge}.${out ? ` ${out}.` : ""}`}
        onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt((show ?? ri) + (e.key === "ArrowRight" ? 1 : -1)); } }}>
        <path className="draws" d={band} fill="var(--accent-soft)" />
        {target > 0 && <line x1={L} x2={W - R} y1={y(goal)} y2={y(goal)} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="1.5 5" strokeLinecap="round" />}
        {compare && <path d={line(compare.p50)} fill="none" stroke="var(--edge)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        <path className="draws" d={line(mid)} fill="none" stroke="var(--line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {spot && <text x={enoughX} y={y(goal) + enoughY} fontSize={px} fill="var(--muted)" {...clear}>{enough}</text>}{keyed && <Key x={keyX} px={px}>{enough}</Key>}
        <line x1="0" x2={W} y1={H - B} y2={H - B} stroke="var(--rim)" strokeWidth="1" />
        {mc.ages.map((a, i) => ((a % 10 === 0 && Math.abs(a - retireAge) > (W < 640 ? 5 : 2)) || a === retireAge) && x(i) > 14 && x(i) < W - 14 ? <text key={a} x={x(i)} y={H - 7} textAnchor="middle" fontSize={px} fontWeight={a === retireAge ? 600 : 400} fill={a === retireAge ? "var(--ink)" : "var(--muted)"}>{a}</text> : null)}
        {out && <><circle cx={x(gone)} cy={H - B} r="5" fill="var(--danger)" stroke="var(--bg)" strokeWidth="2" />{outX != null && <text x={outX} y={outY} fontSize={px} fontWeight="600" fill="var(--danger)" {...clear}>{out}</text>}</>}
        {ri >= 0 && <><circle cx={x(stop)} cy={midY} r="6" fill="var(--line)" stroke="var(--bg)" strokeWidth="2.5" /><text x={right ? from : x(stop) - 12} y={markY} textAnchor={right ? "start" : "end"} fontSize={big} fontWeight="600" fill="var(--ink)" {...clear}>{mark}</text></>}
        {show != null && <g><line x1={x(show)} x2={x(show)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity=".3" /><circle cx={x(show)} cy={y(mc.p50[show])} r="5" fill="var(--line)" stroke="var(--bg)" strokeWidth="2" /></g>}
      </svg>
      {show != null && (
        <div className="readout" style={x(show) > W / 2 ? { right: (1 - x(show) / W) * 100 + 2 + "%" } : { left: (x(show) / W) * 100 + 2 + "%" }}>
          At {mc.ages[show]} you'd have <strong>{money(mc.p50[show])}</strong> in the middle market, <strong>{money(mc.p90[show])}</strong> in a good one and <strong>{money(mc.p10[show])}</strong> in a poor one.{compare && <> {was}: <strong>{money(compare.p50[show])}</strong>.</>}
        </div>
      )}
      <figcaption className="chart-says">The line is the middle market, and 8 in 10 land inside the band.{out && outX == null ? ` ${out}.` : ""}{most > top ? " The best ones run off the top." : ""}{compare ? ` The gray line is ${was.charAt(0).toLowerCase() + was.slice(1)}.` : ""} Hypothetical.</figcaption>
    </figure>
  );
}

/* Parts of a whole, as wide as the text, each named under it. When one is too thin for its name, they're all named in a line instead, so color
   never carries the meaning alone. parts: { name, value, color } */
const inside = (name) => name.replace(/^(International|Bonds|Cash|Brokerage|Vehicles|Plan|Home|Crypto|College|Property|Everything)/, (x) => x.toLowerCase()), listed = (names) => names.map((n, i) => (i ? (i === names.length - 1 ? " and " : ", ") + inside(n) : n)).join("");
export function Bar({ parts, label }) {
  const list = parts.filter((p) => num(p.value) > 0), sum = list.reduce((a, p) => a + p.value, 0), [box, W] = useWidth(1100);
  if (!list.length) return null;
  const fits = (p) => { const w = (p.value / sum) * W, words = p.name.split(" "); return w > p.name.length * 8.6 + 2 || (w > 110 && w * 2.5 > p.name.length * 8.6 && Math.max(...words.map((x) => x.length)) * 9 < w); }, all = list.every(fits);   // on up to three lines
  return <div ref={box} role="img" aria-label={`${label}: ${list.map((p) => `${p.name} ${pct((p.value / sum) * 100)}`).join(", ")}`}><div className="bar">{list.map((p) => <div key={p.name} title={p.name} style={{ flex: `${p.value} 1 0` }}><i style={{ background: p.color }} />{all && <span aria-hidden="true">{p.name}</span>}</div>)}</div>{!all && <p className="d !mt-2" aria-hidden="true">From the left: {listed(list.map((p) => p.name)).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}.</p>}</div>;
}
/* Two mixes, one over the other, on the same scale. When a name doesn't fit on its piece, they're all written out over the bar. rows: [["Now", [{ name, value, color, light }]]] */
export function Mixes({ rows }) {
  const [box, W] = useWidth(1100), room = W < 600 ? W : W - 100, on = ([, parts]) => parts.filter((p) => p.value >= 0.5), all = rows.every((r) => on(r).every((p) => (p.value / 100) * room > (p.name.length + 5) * 7.4 + 12));
  return <div ref={box} className={cx("mixes", !all && "mixes-over")}>{rows.map((r) => <div key={r[0]} role="img" aria-label={`${r[0]}: ${on(r).map((p) => `${p.name} ${pct(p.value)}`).join(", ")}`}><b aria-hidden="true">{r[0]}{!all && <span className="font-normal">: {listed(on(r).map((p) => `${p.name} ${pct(p.value)}`))}</span>}</b><div aria-hidden="true">{on(r).map((p) => <i key={p.name} style={{ flex: `${p.value} 1 0`, background: p.color, color: p.light ? "var(--on-accent)" : "var(--ink)" }}><span>{all ? `${p.name} ${pct(p.value)}` : "\u00a0"}</span></i>)}</div></div>)}</div>;
}
/* Accounts or debts side by side, each as wide as its share of `whole` dollars, on a scale that fills the space. Pointing at one or tabbing
   to it says what it is and how much is in it, and a press opens it where it's written out. list: from core/pieces.js. names: under the ones
   with room for it. */
export function Pieces({ list, whole, label, names, below }) {
  const [box, W] = useWidth(700), [at, setAt] = useState(""), parts = whole > 0 ? laid(list, whole, W) : [], used = Math.min(W, parts.reduce((a, x) => a + x.width, 0)), now = parts.findIndex((x) => x.id === at);
  if (!parts.length) return null;
  const mid = now < 0 ? 0 : (parts.slice(0, now).reduce((a, x) => a + x.width, 0) + parts[now].width / 2) / W * 100;
  return (
    <span ref={box} role="group" aria-label={label} className="pieces" onPointerLeave={() => setAt("")}>
      <span className="pieces-row" style={{ width: (used / W) * 100 + "%" }}>{parts.map((x) => <button key={x.id} type="button" aria-label={x.says} className={at === x.id ? "on" : undefined} style={{ flex: `${x.width} 1 0`, "--c": x.color }}
        onPointerEnter={(e) => e.pointerType !== "touch" && setAt(x.id)} onFocus={(e) => e.target.matches(":focus-visible") && setAt(x.id)} onBlur={() => setAt("")} onKeyDown={(e) => e.key === "Escape" && setAt("")} onClick={() => go(...x.to)}>
        <i />{names && <span>{x.name && long(x.name) + 2 < x.width ? x.name : "\u00a0"}</span>}</button>)}</span>
      {now >= 0 && <span className={cx("tag", below && "tag-below")} aria-hidden="true" style={{ left: mid + "%", "--x": mid + "%" }}>{parts[now].says.split(/(\$[\d,]*\d)/).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x))}</span>}
    </span>
  );
}
export const Pill = ({ value, label }) => <span className="pill" role="img" aria-label={label}><i style={{ width: Math.max(0, Math.min(100, value)) + "%" }} /></span>;

/* Where the investments are heading. now: the middle market as things are. then: the same with Plan's steps done, in green over a gray line, with the
   gap filled. low: for someone no step moves, the poor markets under a green line. words: what each line comes to, the upper one first. goal: what's enough,
   with a dot where the upper line gets there. */
export function Paths({ ages, now, then, low, goal = 0, words, label }) {
  const [at, setAt] = useState(null), [box, W, H] = useSize(640, 190), B = 26, n = ages.length, px = W < 520 ? 14 : 15, enough = `Enough is about ${short(goal)}`, enoughW = long(enough, px), wide = [long(words[0], px + 1, 600), long(words[1], px)], T = enoughW + wide[0] + 44 > W ? 50 : 30, up = then || now, down = then ? now : low, high = Math.max(...up, ...down, goal, 1) * 1.02;
  const x = (i) => 4 + (i / Math.max(1, n - 1)) * (W - 10), y = (v) => T + (1 - Math.max(0, v) / high) * (H - T - B), on = (a) => a.map((v, i) => [x(i), y(v)]), path = (a) => a.map(([l, t], i) => (i ? "L" : "M") + l.toFixed(1) + "," + t.toFixed(1)).join("");
  const lines = [on(up), on(down)], ends = lines.map((a, k) => a.filter(([l], i) => i === n - 1 || l > W - wide[k] - 12).map(([, t]) => t)), dots = y(goal);
  // Each line's words sit at its end, clear of the dotted line: the upper one's over it, and the lower one's under it, or over it when it ends near the bottom.
  const over = Math.min(...ends[0]) - 11, upper = goal > 0 && over + 4 > dots && over - px < dots + 2 ? Math.max(px + 2, dots - 8) : over, box2 = (base) => [W - wide[1] - 14, W, base - px, base + 5], under = [Math.max(...ends[1]) + px + 7, dots + px + 7, Math.min(...ends[1]) - 9].find((base) => base < H - B - 4 && !crossed(box2(base), goal > 0 ? [...lines, [[0, dots], [W, dots]]] : lines) && base - px > upper + 6);
  const taken = [[W - wide[0] - 8, W, upper - px - 2, upper + 6], under && box2(under)].filter(Boolean), cost = (b) => (b[3] > H - B || b[2] < 0 ? 1e3 : crossed(b, lines) + taken.filter((k) => k[0] < b[1] && k[1] > b[0] && k[2] < b[3] && k[3] > b[2]).length * 100);
  const gap = then && under < Math.min(...ends[1]), spot = goal > 0 && beside(dots, enoughW, px, 2, W, cost), cross = goal > 0 && up[0] < goal ? up.findIndex((v) => v >= goal) : -1;
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round(((((e.clientX - r.left) / r.width) * W - 4) / (W - 10)) * (n - 1))))); };
  return (
    <div ref={box} className="chart fills">
      <svg viewBox={`0 0 ${W} ${H}`} className="touch-pan-y" role="img" tabIndex={0} aria-label={label} onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt((k) => Math.max(0, Math.min(n - 1, (k ?? n - 1) + (e.key === "ArrowRight" ? 1 : -1)))); } }}>
        <path className="draws" d={path(lines[0]) + path([...lines[1]].reverse()).replace("M", "L") + "Z"} fill={then ? "var(--gap)" : "var(--accent-soft)"} />
        <line x1="0" x2={W} y1={H - B} y2={H - B} stroke="var(--rim)" />
        {goal > 0 && <line x1="2" x2={W - 2} y1={dots} y2={dots} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="1.5 5" strokeLinecap="round" />}
        {then && <path className="draws" d={path(lines[1])} fill="none" stroke="var(--edge)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        <path className="draws" d={path(lines[0])} fill="none" stroke="var(--line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {spot ? <text x={spot[0]} y={spot[1]} fontSize={px} fill="var(--muted)" {...clear}>{enough}</text> : goal > 0 && <Key x={2} px={px}>{enough}</Key>}
        <text x={W - 2} y={upper} textAnchor="end" fontSize={px + 1} fontWeight="600" fill="var(--ink)" {...clear}>{words[0]}</text>
        {under && <text x={W - (gap ? 10 : 2)} y={under} textAnchor="end" fontSize={px} fill="var(--muted)" {...clear} stroke={gap ? "var(--gap)" : clear.stroke}>{words[1]}</text>}
        {cross > 0 && <circle cx={x(cross)} cy={y(up[cross])} r="6" fill="var(--line)" stroke="var(--bg)" strokeWidth="2.5" />}
        {at != null && <><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity=".3" />{[down, up].map((a, k) => <circle key={k} cx={x(at)} cy={y(a[at])} r="5" fill={k || !then ? "var(--line)" : "var(--edge)"} stroke="var(--bg)" strokeWidth="2" />)}</>}
        {[[0, "start"], ...(n > 4 ? [[Math.round((n - 1) / 2), "middle"]] : []), [n - 1, "end"]].map(([i, a]) => <text key={i} x={a === "start" ? 2 : a === "end" ? W - 2 : x(i)} y={H - 5} textAnchor={a} fontSize="14.5" fill="var(--muted)">{i ? ages[i] : `Age ${ages[i]}`}</text>)}
      </svg>
      {at != null && <div className="readout" style={x(at) > W / 2 ? { right: (1 - x(at) / W) * 100 + 2 + "%" } : { left: (x(at) / W) * 100 + 2 + "%" }}>At {ages[at]}: <strong>{money(now[at])}</strong>{then ? <>, or <strong>{money(then[at])}</strong> with your steps</> : <>, or <strong>{money(low[at])}</strong> in a poor market</>}</div>}
    </div>
  );
}

/* One thin line, for what you've been worth. points: { at, says, v }: where it is along the bottom, what the readout
   calls it, and the amount. ends: the words under the line. */
export function Line({ points, ends, label }) {
  const [at, setAt] = useState(null), [box, W, H] = useSize(640, 176), T = 14, B = 26, vs = points.map((k) => k.v), low = Math.min(...vs), high = Math.max(...vs), pad = (high - low || Math.abs(high) || 1) * 0.08, first = points[0].at, span = points[points.length - 1].at - first || 1;
  const x = (k) => 2 + ((k.at - first) / span) * (W - 4), y = (v) => T + (1 - (v - low + pad) / (high - low + 2 * pad)) * (H - T - B), show = at == null ? null : points[at];
  const move = (e) => { const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W; setAt(points.reduce((a, k, i) => (Math.abs(x(k) - px) < Math.abs(x(points[a]) - px) ? i : a), 0)); };
  return (
    <div ref={box} className="chart fills">
      <svg viewBox={`0 0 ${W} ${H}`} className="touch-pan-y" role="img" tabIndex={0} aria-label={label} onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt((k) => Math.max(0, Math.min(points.length - 1, (k ?? points.length - 1) + (e.key === "ArrowRight" ? 1 : -1)))); } }}>
        <path className="draws" d={points.map((k, i) => (i ? "L" : "M") + x(k).toFixed(1) + "," + y(k.v).toFixed(1)).join("")} fill="none" stroke="var(--line)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {show && <><line x1={x(show)} x2={x(show)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity=".3" /><circle cx={x(show)} cy={y(show.v)} r="5" fill="var(--line)" stroke="var(--bg)" strokeWidth="2" /></>}
        {ends.map((words, i) => <text key={i} x={i ? (i === ends.length - 1 ? W : W / 2) : 0} y={H - 5} textAnchor={i ? (i === ends.length - 1 ? "end" : "middle") : "start"} fontSize="14.5" fill="var(--muted)">{words}</text>)}
      </svg>
      {show && <div className="readout" style={x(show) > W / 2 ? { right: (1 - x(show) / W) * 100 + 2 + "%" } : { left: (x(show) / W) * 100 + 2 + "%" }}>{show.says}: <strong>{money(show.v)}</strong></div>}
    </div>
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
