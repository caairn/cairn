/* Pebble's face. It follows what is being said or done, never a guess at how you feel. Twenty faces share one body;
   the movement is in style.css (.peb), runs briefly, and is off when the system asks for less motion.
   beat: change it to play the same face again. full: draw the pieces that fly around the body too, for when there's room.
   still: no movement, for one that has already played. */
const INK = "#1B2420", LINE = "#265C4B", CLAY = "#C86D3B", RED = "#C2452F", GOLD = "#E3B23C", BITS = ["#1E9A73", "#5C93DB", "#E07A45", "#B06FB5", GOLD];
const stroke = (d, w = 1.8, c = INK) => <path d={d} stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const dots = (dx = 0, dy = 0) => <>{[17.5, 28.5].map((x) => <circle key={x} cx={x + dx} cy={20 + dy} r="1.9" fill={INK} />)}</>;
const smile = stroke("M15 20.600c.8-2.4 4.2-2.4 5 0M26 20.600c.8-2.4 4.2-2.4 5 0"), shut = (y) => stroke(`M15 ${y}c.9 1.4 4.1 1.4 5 0M26 ${y}c.9 1.4 4.1 1.4 5 0`);
const cheeks = <g fill={CLAY} fillOpacity=".36"><circle cx="12.3" cy="24.5" r="2.2" /><circle cx="33.7" cy="24.5" r="2.2" /></g>;
const grin = <><path d="M17.300 24h11.400c-.3 7.600-11.100 7.600-11.400 0z" fill={INK} /><path d="M19.700 28.100c1.600-1.500 5-1.500 6.600 0-1.500 2.200-5.100 2.200-6.600 0z" fill="#E08A6B" /></>;
const Heart = ({ x = 0, y = 0, k = 1, fill = RED }) => <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M0 1.900C-1-.8-4.600-.3-4.600 2.600c0 2.500 2.800 4.100 4.600 6 1.800-1.900 4.600-3.500 4.600-6C4.600-.3 1-.8 0 1.900z" fill={fill} /></g>;
const drop = (x, y) => <path d={`M${x} ${y}c1.700 2.400 2.500 3.700 2.500 4.900a2.500 2.500 0 0 1-5 0c0-1.200.8-2.500 2.500-4.900z`} fill="#5C93DB" />;
/* Pieces take their timing and path from CSS variables: d the delay, x and y where they fly to, r how far they turn. */
const at = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => ["--" + k, x])), fly = (v, key, what) => <g key={key} className="fly" style={at(v)}>{what}</g>;
const stone = (cy, cx, rx, ry, fill, d) => <ellipse key={cy} className="drop" style={at({ d: d + "s" })} cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} stroke={LINE} strokeWidth="1.5" />;

/* face: on the body. on: moves with it, over the top. out: flies around it. */
const FACE = {
  calm: { eyes: dots(), face: stroke("M19.5 25.300c1.7 1.4 5.3 1.4 7 0") },
  listening: { eyes: dots(0, 1.6), face: <>{stroke("M20.5 26.500c1.3.8 3.7.8 5 0")}{stroke("M14.8 14.600c1-.9 3.2-1.2 4.6-.6M31.2 14.600c-1-.9-3.2-1.2-4.6-.6", 1.4)}</> },
  thinking: { eyes: dots(1.5, -1.5), face: <>{stroke("M21.5 27c1-.7 2.8-.9 4.2-.3")}{stroke("M14.8 14.800l4.4-.6M27 13l4.4 1.2", 1.4)}</> },
  numbers: { eyes: dots(), face: <>{stroke("M20 26.400c1.8.9 4.2.9 6 0")}<g className="peb-glasses" stroke={LINE} strokeWidth="1.4"><circle cx="17.5" cy="20" r="4.3" /><circle cx="28.5" cy="20" r="4.3" /><path d="M21.8 20h2.4" /></g></> },
  happy: { face: <>{smile}{cheeks}{stroke("M17.5 24.600c2 4.2 9 4.2 11 0")}</> },
  cheer: { face: <>{smile}{cheeks}<path d="M18 24.500h10c-.4 6.2-9.6 6.2-10 0z" fill={INK} /></>, out: <g className="peb-sparks">{stroke("M4 9l2.6 1.700M9.5 2.500l1.2 2.700M42 9l-2.6 1.700M36.5 2.500l-1.2 2.7", 1.8, CLAY)}</g>, keep: true },
  watch: { eyes: dots(), face: <>{stroke("M20 27c1.7-1.3 4.3-1.3 6 0")}{stroke("M14.5 16.400l4.6-1.600M31.5 16.400l-4.6-1.6", 1.4)}</> },
  kind: { eyes: dots(), face: <>{cheeks}{stroke("M18.5 25.200c2 2.2 7 2.2 9 0")}{stroke("M14.6 15.800c1.2-1.3 3-1.7 4.5-1.300M31.4 15.800c-1.2-1.3-3-1.7-4.5-1.3", 1.4)}</> },
  wink: { face: <><circle cx="17.5" cy="20" r="1.9" fill={INK} />{stroke("M26 20.400c.8-1.9 4.2-1.9 5 0")}{cheeks}{stroke("M18.5 24.800c2 3.2 7 3.2 9-.4")}</> },
  sleepy: { face: <>{shut(20)}{stroke("M21 26.600c1.2.6 2.8.6 4 0")}</> },

  party: { face: <>{smile}{cheeks}{grin}</>, out: Array.from({ length: 16 }, (_, i) => { const a = (-160 + i * 9.3) * Math.PI / 180, r = 21 + (i * 7) % 11; return fly({ x: (Math.cos(a) * r).toFixed(1) + "px", y: (Math.sin(a) * r).toFixed(1) + "px", r: (i % 2 ? 1 : -1) * (300 + i * 40) + "deg", d: (i % 4) * 0.05 + "s" }, i, i % 3 ? <rect x="22" y="7" width="2.4" height="3.6" rx=".5" fill={BITS[i % 5]} /> : <circle cx="23" cy="8" r="1.5" fill={BITS[i % 5]} />); }) },
  stack: { face: <><g className="was">{dots(0, -2)}{stroke("M20 26.300c1.800 1 4.200 1 6 0")}</g><g className="now">{smile}{cheeks}{stroke("M17.5 24.600c2 4.2 9 4.2 11 0")}</g></>, on: <g className="pile">{stone(3.1, 23.4, 10.6, 4.7, "#A9C3D8", 0.05)}{stone(-5, 22.2, 7.3, 3.8, "#E0B08F", 0.56)}{stone(-11.4, 23.3, 4.5, 2.9, "#C9B3CE", 1.06)}</g> },
  cool: { face: <><g className="was">{dots()}</g>{stroke("M19.5 26c2.5 1.9 5.8 1.4 7.8-1")}<g className="shades"><path d="M10.800 16.400h24.400c.3 0 .5.200.5.500-.2 4.700-1.800 7.400-6.300 7.400-3.300 0-4.800-2-5.200-5.200-.1-.9-2.300-.9-2.400 0-.4 3.200-1.900 5.200-5.200 5.200-4.500 0-6.100-2.700-6.300-7.400 0-.3.200-.5.500-.5z" fill={INK} /><g className="glint">{stroke("M15.8 18.200l-2 3.400M28.7 18.200l-2 3.4", 1.3, "#fff")}</g></g></> },
  coin: { face: <><g className="follow">{dots(0, -1.5)}</g>{cheeks}{stroke("M19 25.200c1.7 2 6.3 2 8 0")}</>, on: <g className="toss"><g className="spin"><circle cx="23" cy="1.7" r="5.2" fill={GOLD} stroke="#9A6F10" strokeWidth="1.3" />{stroke("M24.700.1c-.9-1-3.300-.8-3.300.6 0 1.600 3.400.7 3.400 2.300 0 1.300-2.500 1.500-3.500.4M23-1.600v6.600", 1, "#7A560A")}</g></g> },
  wow: { face: <><g className="wide">{[17, 29].map((x) => <g key={x}><circle cx={x} cy="19.8" r="3.9" fill="#fff" stroke={INK} strokeWidth="1.4" /><circle cx={x} cy="19.8" r="1.7" fill={INK} /></g>)}</g><g className="brows">{stroke("M13.7 13.200c1.3-1.7 4-2 5.6-.9M32.3 13.200c-1.3-1.7-4-2-5.6-.9", 1.5)}</g><ellipse cx="23" cy="28.6" rx="2.3" ry="3.1" fill={INK} /></>, out: <g className="rays">{stroke("M2.5 8l-3.700-3M10.5 1L8.600-3.300M43.5 8l3.700-3M35.5 1l1.900-4.3", 2, CLAY)}</g>, keep: true },
  laugh: { face: <>{stroke("M14.6 17.400l4.800 2.500-4.800 2.500M31.4 17.400l-4.800 2.500 4.800 2.5")}{cheeks}{grin}</>, out: [[7, 15, "-9px", "7px", 0], [39, 15, "9px", "7px", 0.18], [7, 13, "-12px", "-1px", 0.4], [39, 13, "12px", "-1px", 0.55]].map(([x, y, a, b, d]) => fly({ x: a, y: b, d: d + "s" }, d, drop(x, y))) },
  love: { face: <>{[17, 29].map((x) => <g key={x} className="beat"><Heart x={x} y={16} k={0.82} /></g>)}{cheeks}{stroke("M18 25.600c2 3 8 3 10 0")}</>, out: [[8, 6, "-5px", "-19px", 0, 0.7], [37, 5, "5px", "-21px", 0.25, 0.85], [23, 1, "3px", "-20px", 0.5, 0.6], [14, 2, "-6px", "-18px", 0.8, 0.5]].map(([x, y, a, b, d, k]) => fly({ x: a, y: b, d: d + "s" }, d, <Heart x={x} y={y} k={k} fill={d % 0.5 ? "#E07A45" : RED} />)) },
  huh: { eyes: dots(1.3, -1.3), face: <>{stroke("M14 14.400c1.3-.6 3.2-.7 4.7-.1M26.4 11.800c1.4-1.3 3.7-1.4 5.2-.2", 1.5)}{stroke("M20.3 26.700c1.7.6 3.9.3 5.6-.8")}</>, out: <g className="ask">{stroke("M39.8-.6c.2-4.7 7.4-4.300 7 .2-.2 2.700-3.5 2.900-3.5 6", 2.3, CLAY)}<circle cx="43.3" cy="9.7" r="1.5" fill={CLAY} /></g>, keep: true },
  oops: { eyes: dots(-1.2, 1), face: <>{stroke("M13.3 16.200c1.2-1.5 3.1-2.2 4.9-2M31.7 16.200c-1.2-1.5-3.1-2.2-4.9-2", 1.5)}{cheeks}{stroke("M17.3 27c1.3-1.7 2.6-1.700 3.9 0s2.6 1.700 3.9 0 2.2-1.500 3.3-.5", 1.7)}</>, out: <g className="sweat">{drop(37.5, 5)}</g>, keep: true },
  near: { face: <>{shut(19.8)}{stroke("M14.3 15.600c1.3-1.5 3.1-2 4.700-1.700M31.7 15.600c-1.3-1.5-3.1-2-4.7-1.7", 1.5)}{stroke("M19.5 26c1.7 1.3 5.3 1.3 7 0")}</>, out: <g className="friend"><ellipse cx="48.5" cy="30.6" rx="8.4" ry="7" fill="#E3D3C4" stroke={LINE} strokeWidth="1.5" />{stroke("M43.8 29.800c.5.9 2.3.9 2.8 0M49.6 29.800c.5.9 2.3.9 2.8 0M46.9 33.300c.8.6 1.8.6 2.6 0", 1.3)}</g>, keep: true },
};
export const FACES = Object.keys(FACE);
/* The ones worth showing large above a reply. */
export const BIG = ["party", "stack", "coin", "wow", "laugh", "love", "huh", "oops", "near"];

export function Mascot({ face = "calm", size = 30, beat = "", full = size > 60, still = false }) {
  const name = FACE[face] ? face : "calm", f = FACE[name];
  return (
    <svg key={name + beat} data-face={name} className={"peb shrink-0" + (still ? " still" : "")} width={size} height={size * 0.9} viewBox="0 0 46 41.4" fill="none" aria-hidden="true">
      <g className="peb-body">
        <ellipse cx="23" cy="22" rx="18" ry="15.5" fill="#DCE5DF" stroke={LINE} strokeWidth="1.7" />
        <ellipse cx="18" cy="11.5" rx="6" ry="2" fill="#fff" fillOpacity=".65" />
        {f.eyes && <g className="peb-eyes">{f.eyes}</g>}{f.face}{f.on}
      </g>
      {(full || name === "cheer") && (f.keep || !still) && f.out}
    </svg>
  );
}

/* A small mark Pebble leaves on something you said. */
const MARK = {
  heart: <svg viewBox="-6 -2 12 12"><Heart /></svg>,
  star: <svg viewBox="0 0 24 24"><path d="M12 2.500l2.900 6.100 6.600.9-4.800 4.700 1.200 6.700L12 17.700l-5.900 3.200 1.200-6.700L2.500 9.500l6.600-.9z" fill={GOLD} stroke="#9A6F10" strokeWidth="1.2" strokeLinejoin="round" /></svg>,
  ha: <svg viewBox="0 0 24 24" fill="none"><path d="M4 11h16c0 5.500-3.500 9-8 9s-8-3.500-8-9z" fill={LINE} />{stroke("M5 4.500l3.500 1.800L5 8M19 4.500l-3.500 1.800L19 8", 2, LINE)}</svg>,
};
const SAID = { heart: "Pebble loved this", star: "Pebble gave this a star", ha: "Pebble laughed at this" };
export const Mark = ({ kind, fresh }) => (MARK[kind] ? <span role="img" aria-label={SAID[kind]} className={"peb-mark" + (fresh ? " fresh" : "")}>{MARK[kind]}</span> : null);
