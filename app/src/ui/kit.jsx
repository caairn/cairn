import { Children, Component, Fragment, cloneElement, forwardRef, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { C, num, money, pct } from "../core/engine.js";
import { clear, lastStep, set, useStore } from "../core/store.js";
import { FIELDS, optionLabel } from "../core/fields.js";
import { openModal, editAnswer, getUI, go, show, useUI } from "../core/ui.js";
import { Icon } from "./icons.jsx";

export const cx = (...a) => a.filter(Boolean).join(" ");

/* Keeps a fault in one part from taking all of Cairn down with it. of: the numbers it's drawn from, so a change to them tries again. */
export class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(was) { if (this.state.failed && was.of !== this.props.of) this.setState({ failed: false }); }
  render() { return this.state.failed ? <section className="c">Cairn couldn't show this part. Your numbers are still saved, and the rest works as usual.</section> : this.props.children; }
}

const STONES = [["M10 35c0-3 6-5 15-5s15 2 15 5-5 5-15 5-15-2-15-5z", "#265C4B"], ["M13 26c0-2.7 5-4.5 12-4.5S37 23.3 37 26s-4.5 4.2-12 4.2S13 28.7 13 26z", "#3A7D66"], ["M16.5 18c0-2.4 3.8-4 8.5-4s8.5 1.6 8.5 4-3.6 3.7-8.5 3.7-8.5-1.3-8.5-3.7z", "#C86D3B"], ["M20.5 10.5c0-2.2 2-3.5 4.5-3.5s4.5 1.3 4.5 3.5-2 3.3-4.5 3.3-4.5-1.1-4.5-3.3z", "#7D9B8B"]];
export const Logo = ({ size = 28, animate }) => (
  <svg width={size} height={size} viewBox="9 6 32 34.5" className="shrink-0" aria-hidden="true">
    {STONES.map(([d, fill], i) => <path key={i} d={d} fill={fill} className={animate ? "stone-drop" : ""} style={{ animationDelay: i * 90 + "ms", transformOrigin: "25px 38px" }} />)}
  </svg>
);
export const Btn = ({ kind, small, className, ...p }) => <button type="button" className={cx("btn", kind && "btn-" + kind, small && "btn-sm", className)} {...p} />;
/* To the browser a button in a sentence is one piece, so a line can break between it and the full stop after it.
   This ties the two: words that start with a mark hand it to the piece before them. piece: something to tie a mark to. */
const MARK = /^[.,;:?!)]+/, WORDS = new Set([Fragment, "span", "div", "form"]), parts = (x) => Children.toArray(x).filter((y) => y !== ""), wordy = (x) => isValidElement(x) && WORDS.has(x.type);
const lead = (x) => {   // the mark it starts with, and the rest
  if (typeof x === "string") { const mark = MARK.exec(x); return mark && [mark[0], x.slice(mark[0].length)]; }
  const list = wordy(x) ? parts(x.props.children) : [], got = list.length ? lead(list[0]) : null;
  return got && [got[0], cloneElement(x, {}, got[1], ...list.slice(1))];
};
const tied = (x, end) => {   // x with the mark after its last piece, or null when it ends in words
  if (!isValidElement(x)) return null;
  if (x.type.piece && !x.props.long) return <span key={x.key} className="tie">{x}{end}</span>;
  const list = wordy(x) ? parts(x.props.children) : [], last = list.length ? tied(list[list.length - 1], end) : null;
  return last && cloneElement(x, {}, ...list.slice(0, -1), last);
};
export const tie = (children) => {
  const out = [];
  for (const x of parts(children)) {
    const mark = out.length ? lead(x) : null, held = mark && tied(out[out.length - 1], mark[0]), rest = held ? mark[1] : x;
    if (held) out[out.length - 1] = held;
    if (rest !== "") out.push(wordy(rest) ? cloneElement(rest, {}, ...tie(rest.props.children)) : rest);
  }
  return out;
};
/* Words to press inside a sentence, with a thin line under them like a number that can be pressed. Never on its own: that's a button or a row. */
export const Link = ({ className, ...p }) => <button type="button" className={cx("link", className)} {...p} />;
/* What's pressed on its own and isn't one of the two buttons is a row in a list: one to a line, all in one type, with a mark at the end. Pointing right
   it does something or goes somewhere, and pointing down it unfolds there. sub: a second line. n: its place in a list to be done in order. */
const Mark = ({ down }) => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="row-mark" aria-hidden="true"><path d={down ? "M3 5l4 4 4-4" : "M5 3l4 4-4 4"} /></svg>;
export const Rows = ({ className, ...p }) => <div className={cx("rows", className)} {...p} />;
export const Row = forwardRef(({ sub, n, className, children, ...p }, ref) => <button ref={ref} type="button" className={cx("row", className)} {...p}>{n && <span className="step-n" aria-hidden="true">{n}</span>}<span className="row-t">{children}{sub && <span className="row-s">{sub}</span>}</span><Mark /></button>);
/* onToggle: called with whether it's open now, when what's inside depends on it. */
export const Fold = ({ label, sub, open, onToggle, children }) => <details className="fold" open={open} onToggle={onToggle && ((e) => e.target === e.currentTarget && onToggle(e.currentTarget.open))}><summary className="row"><span className="row-t">{label}{sub && <span className="row-s">{sub}</span>}</span><Mark down /></summary><div className="fold-in">{children}</div></details>;
/* A row that only says something, with its own small buttons at the end. */
export const Said = ({ sub, end, children }) => <div className="row"><span className="row-t">{children}{sub && <span className="row-s">{sub}</span>}</span><span className="row-end">{end}</span></div>;

/* The top of a page: its name and one sentence. Then the number it's about, thin and large, with its name over it and a note under it. tools: a choice
   that changes what's drawn below it. */
export const Top = ({ title, id, children }) => <header className="top"><h1 className="title" id={id}>{title}</h1>{children && <p className="lead">{tie(children)}</p>}</header>;
export const Key = ({ label, note, tools, children }) => <div className="key"><div className="key-top"><p className="key-l">{label}</p>{tools}</div><p className="key-n">{children}</p>{note && <p className="key-s">{tie(note)}</p>}</div>;
/* A page's number with what it's made of beside it. In a narrow window it goes under it. */
export const Opens = ({ className, ...p }) => <div className={cx("opens", className)} {...p} />;
/* Text on a page: a, b, c and d go from large to small. H is the title of a part that takes the page's place. */
export const H = ({ as: T = "h1", className, children, ...p }) => <T className={cx("h", className)} {...p}>{tie(children)}</T>;
export const P = ({ size = "a", className, children, ...p }) => <p className={cx(size, className)} {...p}>{tie(children)}</p>;
/* Figures Cairn worked out, side by side, each with its name over it. One that opens its working is a white tile, and all of it can be pressed. */
export const Figs = ({ className, ...p }) => <div className={cx("figs", className)} {...p} />;
export const Fig = ({ label, note, id, children }) => <div className="fig" id={id}><p className="fig-l">{label}</p><p className="fig-n">{children}</p>{note && <p className="fig-s">{note}</p>}</div>;
/* Boxes, as many to a row as fit. foot: a line under them, which says more about the box the cursor is in. true when it's blank until then. */
export function Boxes({ className, foot, ...p }) {
  const at = useRef(null), boxes = <div ref={at} className={cx("boxes", className)} {...p} />;
  return foot ? <>{boxes}<Foot of={at}>{foot === true ? "" : foot}</Foot></> : boxes;
}
/* One box to type in: its name on top, what's typed under it, and the unit on the right. The whole box can be clicked.
   note: what the foot of the form says while the cursor is in it. */
export const Cell = ({ label, unit, note, id, className, children }) => (
  <div id={id} data-note={note || undefined} className={cx("cell", className)} onMouseDown={(e) => { const box = !e.target.closest("input, select, button") && e.currentTarget.querySelector("input"); if (box) { e.preventDefault(); box.focus(); } }}>
    {label && <span className="cell-l" aria-hidden="true">{label}</span>}
    <span className="cell-v">{children}{unit && <span className="cell-u" aria-hidden="true">{unit}</span>}</span>
  </div>
);
/* The same box on a page, showing a number that's typed in the form. Pressing it opens the form there. sub: a second line. blank: what it says while there's no number.
   icon: the kind of account or debt it is, before its name. */
export function Shown({ at, to, id, icon, label, says, unit, sub, blank, className, children }) {
  return <button type="button" id={id} className={cx("cell shown", blank && "cell-blank", to && !at && "goes", className)} aria-haspopup={at ? "dialog" : undefined} onClick={() => (to ? go(...to) : editAnswer(at))}><span className="cell-l">{icon && <Icon name={icon} size={18} />}{label}</span><span className="cell-v">{blank ? (blank === true ? "Add it" : blank) : children}{!blank && unit && <span className="cell-u">{unit}</span>}</span>{sub && <span className="cell-s">{sub}</span>}{at && <span className="sr-only">, {says || (blank ? "add " : "edit ") + lower(label)}</span>}</button>;
}
/* A field in that box. A blank one asks for the number, and is never a 0. used: as for V below. */
export function Yours({ name, label, says, sub, used, ...p }) {
  const s = useStore(), f = FIELDS[name], known = isKnown(s, name, used);
  return <Shown at={name} label={label || f.short || f.label} says={says || (known ? "edit " : "add ") + lower(f.label)} unit={f.unit} blank={!known} sub={sub} {...p}>{reads(s, name)}</Shown>;
}
/* Something to add, as a box still to come. */
export const Add = forwardRef(({ className, children, ...p }, ref) => <button ref={ref} type="button" className={cx("add", className)} {...p}><Plus />{children}</button>);
const Plus = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" /></svg>;
/* Takes a line of boxes out. */
export const Remove = ({ what, act }) => <button type="button" aria-label={"Remove " + what} title="Remove" className="line-x" onClick={act}><Cross /></button>;
/* Puts a note away. */
export const Shut = ({ what, act, className }) => <button type="button" aria-label={what} title={what} className={cx("win-x", className)} onClick={act}><Cross /></button>;
/* The page's main button, and at most one more beside it. Anything else is a row. */
export const Acts = ({ className, ...p }) => <div className={cx("acts", className)} {...p} />;
/* What else is on a page, each behind a word. items: [label, what to do, a figure to say after it, a second line]. */
export const Also = ({ lead = "Also here", items }) => { const list = items.filter(Boolean); return list.length > 0 && <section className="also"><h2 className="h3">{lead}</h2><Rows>{list.map(([label, act, now, sub]) => <Row key={label} sub={now || sub} onClick={act}>{label}</Row>)}</Rows></section>; };
/* One of those parts, opened: it takes the page's place, with the way back on top. */
export const Sub = ({ back, tab, id, title, children }) => <section id={id} className="flow" data-part={id || title}><button type="button" className="back" onClick={() => go(tab)}><Mark />Back to {back}</button>{title && <H>{title}</H>}{children}</section>;
/* Something worth stopping for: a question, or a wrong turn. */
export const Aside = ({ className, ...p }) => <div className={cx("aside", className)} {...p} />;

export const lower = (t) => t.replace(/^([A-Z](?=[a-z])|A(?= ))/, (x) => x.toLowerCase());
/* A number in a sentence. Bold, and with a thin line under it when it can be pressed: why opens how it's worked out, at opens the one form there, to is a page.
   long: a phrase that has to be able to wrap, which a button can't. */
export function N({ why, at, to, does, on, tone, onClick, label, long, pressed, children, className }) {
  const act = onClick || (why ? () => openModal("why:" + why) : at ? () => editAnswer(at) : to ? () => go(...to) : null), look = cx("n", on && "n-on", tone === "bad" && "n-bad", tone === "good" && "n-good", className);
  if (!act) return <strong className={look}>{children}</strong>;
  const more = label || (why ? "how it's worked out" : at ? "edit " + lower(FIELDS[at] ? FIELDS[at].label : at === "holdings" ? "brokerage balance" : at) : does || "");
  if (long) return <span role="button" tabIndex={0} className={cx(look, "n-can n-long")} aria-haspopup={at ? "dialog" : undefined} aria-pressed={pressed} aria-label={label} onClick={act} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } }}>{children}</span>;
  return <button type="button" className={cx(look, "n-can")} aria-haspopup={why || at ? "dialog" : undefined} onClick={act}>{children}{more && <span className="sr-only">, {more}</span>}</button>;
}
/* The person's own answer in a page's sentence. A blank one is a ? to fill in, never a 0. show: how it reads, where the plain figure won't do.
   used: the page already counts on the number, so it's shown whatever it is, as a standard assumption always is. */
export function V({ name, show: text, label, used }) {
  const s = useStore();
  if (!isKnown(s, name, used)) return <N at={name} label={label || "add " + lower(FIELDS[name].label)} className="n-ask">?</N>;
  return <N at={name} label={label && "edit " + label}>{text ?? (FIELDS[name].kind === "choice" ? lowerOption(reads(s, name)) : reads(s, name))}</N>;
}
const isKnown = (s, name, used) => { const f = FIELDS[name], v = s.profile[name], said = !s.answered || !!s.answered["profile." + name]; return used || f.usual || said && (f.kind === "choice" ? !!v : !!num(v) || !!(f.zeroed && s.answered)); };
const reads = (s, name) => { const f = FIELDS[name], v = s.profile[name]; return f.kind === "money" ? money(v) : f.kind === "pct" ? pct(v, 2) : f.kind === "choice" ? optionLabel(name, v) : v; };
/* A choice as it reads inside a sentence. */
export const lowerOption = (t) => (/^(TSP|SIMPLE|SEP|Roth|IRA|HSA)/.test(t) || PLACES.includes(t) || /^[A-Z][a-z]+ [A-Z]/.test(t) ? t : lower(t));

/* A sentence written elsewhere, with its numbers in bold. */
export const T = ({ children }) => String(children).split(/(-?\$[\d,]+(?:\.\d+)?[kMB]?|\d[\d.]*%|\d+ of \d+)/).map((x, i) => (i % 2 ? <strong key={i} className="whitespace-nowrap">{x}</strong> : x));
/* How a figure adds up, a line for each part: the amount first, then what it is. rows: { label, v, sub } add up, { label, show, sub } are facts on their own. */
export const inline = (label) => (/^(Social|Medicare|Roth|IRA|HSA|SEP|SIMPLE|TSP|Cairn|Pebble|I |[A-Z]{2})/.test(label) || PLACES.some((x) => label.startsWith(x)) ? label : lower(label));
const PLACES = C.STATE_OPTIONS.map(([, name]) => name);
export function Sums({ rows, total, totalLabel, className }) {
  const parts = rows.filter((r) => r.show == null && Math.abs(num(r.v)) >= 0.5), facts = rows.filter((r) => r.show != null), amount = (v, sign) => (v < 0 ? "−" : sign ? "+" : "") + money(Math.abs(v));
  return <ul className={cx("sums", className)}>
    {parts.map((r, i) => <li key={r.label + i}><strong>{amount(r.v, i > 0)}</strong> <span>{r.label}{r.sub && r.sub !== "What you owe" && <small>{r.sub}</small>}</span></li>)}
    {total != null && parts.length > 1 && <li className="sums-all"><strong>{amount(total)}</strong> <span>{totalLabel || "In all"}</span></li>}
    {facts.map((r) => <li key={r.label}><strong>{r.show}</strong> <span>{r.label}{r.sub && <small>{r.sub}</small>}</span></li>)}
  </ul>;
}

export const Chevron = ({ className }) => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={cx("shrink-0 text-muted", className)} aria-hidden="true"><path d="M3 5l4 4 4-4" /></svg>;

export const Cross = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>;

/* Two or three choices side by side, the one picked filled in. */
export const Seg = ({ value, options, onChange, label, className }) => <span role="group" aria-label={label} className={cx("seg", className)}>{options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}</span>;

/* How every box that saves works. Enter, Tab or clicking away saves it and says so; Escape puts the old value back; leaving it
   as it was saves nothing. store(text) saves and returns "", or returns what's wrong, or null when nothing changed.
   live: the box only feeds something with its own button, such as a line being added, so each key goes straight through. */
let quiet = () => {};   // puts away the last "Saved", so only the newest box shows one
function useBox(shown, store, live) {
  const [draft, show] = useState(null), [sign, setSign] = useState(null), now = useRef(null), was = useRef(null), timer = useRef(0);   // now: the draft at this moment, since Enter can save and move on in one go
  useEffect(() => () => clearTimeout(timer.current), []);
  const tell = (next) => { clearTimeout(timer.current); if (next && !next.bad) { quiet(); quiet = () => setSign((x) => (x && x.bad ? x : null)); } setSign(next); if (next) timer.current = setTimeout(() => setSign(null), next.bad ? 8000 : 1500); };
  const setDraft = (text) => { now.current = text; show(text); }, changed = () => !live && now.current != null && now.current !== was.current;
  const save = (leaving) => {
    const wrong = changed() ? store(now.current) : null;
    if (wrong != null) tell(wrong ? { bad: "Not saved. " + wrong } : {});
    if (leaving || !wrong) setDraft(null);
    if (!wrong) was.current = null;
    return !wrong;
  };
  return {
    draft, sign: live ? null : sign, begin: (text) => { was.current = text; setDraft(text); }, leave: () => save(true),
    type: (text) => { setDraft(text); if (sign) tell(null); if (live) store(text); },
    keys: (e) => {
      if (live || e.nativeEvent.isComposing) return;
      if (e.key === "Enter" && e.currentTarget.tagName !== "TEXTAREA") { const box = e.currentTarget; if (!save(false)) e.preventDefault(); setTimeout(() => { if (document.activeElement === box) box.select(); }); }
      if (e.key === "Escape" && (changed() || (sign && sign.bad))) { e.preventDefault(); e.stopPropagation(); tell(null); setDraft(was.current); }
    },
  };
}
// Closing or reloading the page counts as leaving the box.
addEventListener("pagehide", () => { const box = document.activeElement; if (box && box.blur) box.blur(); });
const Sign = ({ of, id }) => <span role="status">{of && (of.bad ? <span id={id} className="sign-bad">{of.bad}</span> : <span className="sign">Saved</span>)}</span>;

/* value, held still while a mouse button or finger is down. What comes or goes with it moves the page, and the press that ends an edit has to
   land where it was aimed. */
let pressed = 0;
const release = () => { clearTimeout(pressed); pressed = 0; dispatchEvent(new Event("released")); };
addEventListener("pointerdown", () => { clearTimeout(pressed); pressed = setTimeout(release, 700); }, true);   // a menu that opens can keep the button's way up to itself
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => setTimeout(release), true);   // the click comes right after, so wait for it
export function useBetweenClicks(value) {
  const [, again] = useState(0), kept = useRef(value); if (!pressed) kept.current = value;
  useEffect(() => { const now = () => again((n) => n + 1); addEventListener("released", now); return () => removeEventListener("released", now); }, []);
  return kept.current;
}

/* "$1,200", "5%", "62k" or "62.5k" as a number. */
const typed = (text) => { const t = text.replace(/[$,%\s]/g, ""); return Number(/\dk$/i.test(t) ? t.slice(0, -1) + "e3" : t); };
const amount = (kind, v) => (kind === "money" ? money(v) : v.toLocaleString("en-US", { useGrouping: v > 9999 }) + (kind === "pct" ? "%" : ""));
/* A number box: shows commas at rest, keeps exactly what you type while you type. Blank means not entered: emptying the
   box calls onChange(0, true), so a cleared answer can go back to being unknown. */
export function NumberBox({ value, onChange, kind = "money", min = 0, max = 1e10, blank, plain, label, className, placeholder, live }) {
  const box = useRef(null), entered = useRef(false), clicked = useRef(false), fresh = useRef(false), id = useId(), empty = blank || value === "" || value == null;
  const store = (text) => {
    const none = text.trim() === "", v = typed(text), n = kind === "int" ? Math.round(v) : v;
    if (live) { if (none) onChange(0, true); else if (Number.isFinite(n)) onChange(Math.min(max, n)); return null; }
    if (none ? empty : !empty && n === num(value)) return null;
    if (none) { onChange(0, true); return ""; }
    if (!Number.isFinite(n)) return "Type a number, like " + (kind === "money" ? "2,500." : "5.");
    if (n < min || n > max) return min > 0 && max < 1e9 ? `It has to be from ${amount(kind, min)} to ${amount(kind, max)}.` : n < min ? `It can't be less than ${amount(kind, min)}.` : `It can't be more than ${amount(kind, max)}.`;
    onChange(n); return "";
  };
  const shown = empty ? "" : plain ? String(value) : num(value).toLocaleString("en-US", { maximumFractionDigits: 3 }), { draft, sign, begin, leave, type, keys } = useBox(shown, store, live), typing = draft != null;
  // The old number is selected the moment the box is entered, so the first key replaces it and never adds to it.
  // A click drops that selection between mouse down and up, so it's made again on the way up. That goes for the first click in a box
  // that Enter or Tab went to as well; the next one puts the cursor where it lands.
  useLayoutEffect(() => { if (typing && fresh.current && document.activeElement === box.current) box.current.select(); fresh.current = false; }, [typing]);
  const text = typing ? draft : shown, hint = placeholder || "";
  return (
    <span className={cx("blank", empty && !typing && "blank-none", sign && sign.bad && "blank-bad", className)} style={{ "--n": Math.max(1, String(text || hint).length) }} onMouseDown={(e) => { if (e.target !== box.current) { e.preventDefault(); box.current.focus(); } }}>
      {kind === "money" && <span aria-hidden="true">$</span>}
      <input ref={box} inputMode={min < 0 ? "text" : "decimal"} aria-label={label} aria-invalid={sign && sign.bad ? true : undefined} aria-describedby={sign && sign.bad ? id : undefined} value={text} placeholder={hint}
        onMouseDown={() => { entered.current = !typing || (!clicked.current && draft === shown.replace(/,/g, "")); clicked.current = true; }} onMouseUp={(e) => { if (entered.current) { e.preventDefault(); e.currentTarget.select(); } entered.current = false; }}
        onFocus={() => { fresh.current = true; begin(shown.replace(/,/g, "")); }} onChange={(e) => type(e.target.value)} onBlur={() => { if (live && draft && num(typed(draft)) < min) onChange(min); clicked.current = false; leave(); }} onKeyDown={keys} />
      {kind === "pct" && <span aria-hidden="true">%</span>}
      {!live && <Sign of={sign} id={id} />}
    </span>
  );
}
/* For boxes that make one record together, with one button for it all. Enter goes to the next box, and on the last one it does
   what the button does. */
export const nextOnEnter = (done) => (e) => {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.tagName !== "INPUT" || e.target.type === "file") return;
  e.preventDefault();
  const boxes = [...e.currentTarget.querySelectorAll("input:not([type=file])")].filter((x) => x.offsetParent), next = boxes[boxes.indexOf(e.target) + 1];
  next ? next.focus() : done();
};
/* The same for a line being added: the first box still empty comes next, unless it's optional, and once none is, the line goes in and the cursor goes
   back to the start for the next one. done answers false when the line isn't complete. */
export const addOnEnter = (done) => (e) => {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll("input")], empty = all.slice(all.indexOf(e.target) + 1).find((x) => !x.value && !x.dataset.optional);
  if (empty) return empty.focus();
  const box = e.target, first = all[0]; box.blur();   // the box lets go of what was typed, so it comes back empty
  if (done()) setTimeout(() => first.focus()); else box.focus();
};
export function TextBox({ value, onChange, className, area, live, placeholder, ...p }) {
  const T = area ? "textarea" : "input", { draft, sign, begin, leave, type, keys } = useBox(value || "", (text) => (text === (value || "") ? null : (onChange(text), "")), live), text = live ? value || "" : draft ?? (value || ""), hint = placeholder || "";
  const on = live ? { onChange: (e) => onChange(e.target.value) } : { onFocus: () => begin(value || ""), onChange: (e) => type(e.target.value), onBlur: leave, onKeyDown: keys };
  if (area) return <textarea className={cx("area", className)} value={text} placeholder={hint} {...on} {...p} />;
  return <span className={cx("blank blank-text", className)} style={{ "--n": Math.max(1, (text || hint).length) }}><T {...p} value={text} placeholder={hint} {...on} />{!live && <Sign of={sign} />}</span>;
}
export const Select = ({ value, options, onChange, label, className }) => { const now = options.find(([v]) => String(v) === String(value)); return (
  <><select className={cx("pick", (!now || (value === "" && /^choose/i.test(now[1]))) && "pick-none", className)} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select><Chevron className="pick-mark" /></>
); };
export const MonthBox = ({ label, value, onChange }) => <input type="month" aria-label={label} className={cx("pick month", !value && "pick-none")} value={value || ""} onChange={(e) => onChange(e.target.value)} />;

/* Any profile input by name; see core/fields.js. Its label, limits and choices come from there. */
/* says: what a screen reader calls the box, where its own label would be unclear. */
export function Input({ name, className, says }) {
  const s = useStore(), f = FIELDS[name], path = "profile." + name;
  const blank = !f.usual && !!s.answered && !s.answered[path];   // usual: a standard assumption, in use until changed, so always shown
  return <Control name={name} value={s.profile[name]} blank={blank} dollars={inDollars(name, s.profile)} onChange={(v, emptied) => (emptied && !f.usual ? clear(path, f.label) : set(path, emptied ? C.defaultState().profile[name] : v, f.label))} zero={!!f.zeroed && !!s.answered} className={className} says={says} />;
}
/* A match step is a percent of pay, or dollars when the plan sets it that way. */
export const inDollars = (name, p) => FIELDS[name].step === true && num(p.k401MatchInDollars) > 0;
/* The input itself, for a value kept anywhere: Input saves it, a comparison only holds it (live). */
export function Control({ name, value, blank, zero, dollars, onChange, className, says, live }) {
  const f = FIELDS[name], label = says || f.label;
  if (f.kind === "text") return <TextBox live={live} value={value} onChange={onChange} aria-label={label} className={className} />;
  if (f.kind === "choice") return few(name) ? <Seg label={label} value={blank && (f.ask || !value) ? "" : value} options={f.options} onChange={onChange} /> : <Select label={label} value={blank && f.ask ? "" : value ?? ""} options={blank && f.ask ? [["", "Choose"], ...f.options] : f.options} onChange={onChange} className={className} />;
  return <NumberBox live={live} kind={dollars ? "money" : f.kind} value={value} min={f.min} max={dollars ? 1e5 : f.max} plain={f.plain} blank={blank || (!num(value) && !(f.min > 0) && !zero)} placeholder={blank || zero || (f.kind === "int" && !f.zero) ? "" : "0"} label={label} onChange={onChange} className={className} />;
}
const few = (name) => (FIELDS[name].options || []).length > 0 && FIELDS[name].options.length <= 3;   // few enough to show side by side
/* A field in its box. children: the input, when the page keeps the value some other way. */
export function FieldCell({ name, label, unit, sub, id, className, children }) {
  const s = useStore(), f = FIELDS[name];
  return <Cell id={id || "f-" + name} label={label || f.short || f.label} unit={unit ?? (inDollars(name, s.profile) ? "a year" : f.unit)} note={sub !== "" && (sub || f.sub)} className={cx(few(name) && "cell-seg", className)}>{children}</Cell>;
}
export const Field = ({ name, label, ...p }) => <FieldCell name={name} label={label} {...p}><Input name={name} says={label} /></FieldCell>;
export const Fields = ({ names }) => names.map((n) => <Field key={n} name={n} />);
for (const x of [N, V, Link]) x.piece = true;
/* The foot of a form or of a page's boxes: more about the box the cursor is in, or else what holds for all of them. It has its own room, so nothing moves. */
export function Foot({ of, children }) {
  const [note, setNote] = useState("");
  useEffect(() => { const box = of.current, look = (e) => { const el = e.target.closest && e.target.closest("[data-note]"); setNote(e.type === "focusin" && el ? el.dataset.note : ""); }; box.addEventListener("focusin", look); box.addEventListener("focusout", look); return () => { box.removeEventListener("focusin", look); box.removeEventListener("focusout", look); }; }, []);
  return <p className="foot" aria-live="polite">{note ? note.replace(/([^.!?])$/, "$1.") : children}</p>;
}

/* A box with a slider in it. on: it's being tried, so its number is marked. */
export function Slider({ label, value, min, max, step = 1, show, onChange, on }) {
  const id = useId(), at = max > min ? Math.max(0, Math.min(100, ((num(value) - min) / (max - min)) * 100)) : 0;
  return (
    <div className="cell slide">
      <label htmlFor={id}><span className="cell-l">{label}</span><strong className={cx("n", on && "n-on")}>{show ?? value}</strong></label>
      <input id={id} type="range" aria-label={label} className="range" min={min} max={max} step={step} value={value} aria-valuetext={String(show ?? value)} onChange={(e) => onChange(Number(e.target.value))} style={{ "--fill": `linear-gradient(to right, var(--accent) ${at}%, var(--track) ${at}%)` }} />
    </div>
  );
}

/* The message at the foot of the screen. Over a phone's Pebble it sits above the box you type in. Nothing behind an open window can be
   clicked, so while there is one, the window shows the message and the page doesn't. An Undo whose change isn't the last one anymore goes. */
export const Toast = ({ t, up }) => (useStore(), <div aria-live="polite" className={cx("no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4", up && "max-xl:bottom-20")}>{t && <div className="toast pointer-events-auto flex items-center gap-3 rounded-xl bg-[var(--pop)] px-5 py-3 text-[17px] font-medium text-[var(--pop-ink)]">{t.text}{t.buttons.filter(([, , step]) => !step || step === lastStep()).map(([label, fn]) => <button key={label} type="button" onClick={fn} className="shrink-0 py-0.5 font-bold underline underline-offset-4">{label}</button>)}</div>}</div>);
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/* A window that has just closed, as a picture of itself that fades out. Nothing in it can be pressed or read out. */
function fade(d) {
  if (calm() || !d.animate) return;
  const r = d.getBoundingClientRect(), it = d.cloneNode(true), low = d.querySelector(".win-body").scrollTop; it.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id")); it.inert = true; it.setAttribute("aria-hidden", "true"); it.classList.add("win-gone");
  Object.assign(it.style, { position: "fixed", margin: 0, left: r.left + "px", top: r.top + "px", right: "auto", bottom: "auto", width: r.width + "px", height: r.height + "px", maxWidth: "none", maxHeight: "none" });
  document.body.append(it); it.querySelector(".win-body").scrollTop = low; it.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: "ease-in" }).finished.catch(() => {}).then(() => it.remove());
}
/* A window over the page. pop: a short answer that opens beside what was pressed, or from the foot of a phone. */
export function Modal({ title, onClose, children, wide, foot, pop }) {
  const ref = useRef(null), ui = useUI(), latest = useRef(onClose); latest.current = onClose;   // a click outside leaves the box first, and what it saved or refused has to be on screen before closing
  const [from] = useState(() => { const el = pop && document.activeElement; return el && el !== document.body ? el.getBoundingClientRect() : null; }), [spot, setSpot] = useState(null);
  useEffect(() => { show({ windows: getUI().windows + 1 }); return () => show({ windows: getUI().windows - 1 }); }, []);
  useEffect(() => { const d = ref.current, back = document.activeElement; d.showModal(); return () => { if (back && back.focus) back.focus({ preventScroll: true }); }; }, []);
  useLayoutEffect(() => () => fade(ref.current), []);   // while the window is still on the page
  useLayoutEffect(() => {
    if (!from || innerWidth < 640) return;
    const w = Math.min(620, innerWidth - 32), h = Math.min(ref.current.scrollHeight || 260, innerHeight * 0.7), mid = from.left + Math.min(from.width, 300) / 2, left = Math.max(16, Math.min(innerWidth - w - 16, mid - w / 3)), under = from.bottom + 14 + h < innerHeight || from.top < innerHeight / 2;
    setSpot({ under, style: { width: w, left, right: "auto", ...(under ? { top: from.bottom + 13, bottom: "auto", maxHeight: innerHeight - from.bottom - 30 } : { top: "auto", bottom: innerHeight - from.top + 13, maxHeight: from.top - 30 }), "--tip": Math.max(18, Math.min(w - 42, mid - left - 12)) + "px" } });
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) { document.activeElement.blur(); setTimeout(() => latest.current()); } }} aria-label={title}
      className={cx("win", pop ? "win-pop" : wide ? "win-wide" : "", spot && (spot.under ? "tip-up" : "tip-down"))} style={spot ? spot.style : undefined}>
      <div className="win-in">
        <div className="win-top"><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="win-x"><Cross /></button></div>
        <div className="win-body flow">{children}</div>
        {foot && <div className="win-foot">{foot}</div>}
      </div>
      <Toast t={ui.toast} />
    </dialog>
  );
}

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(() => {});
  const ta = Object.assign(document.createElement("textarea"), { value: text });
  ta.style.cssText = "position:fixed;left:-9999px";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); } catch { /* the clipboard API already tried */ }
  ta.remove();
}
export const saveFile = (name, text, type = "application/json") => C.downloadFile ? C.downloadFile(name, text, type) : null;
export function FileButton({ children, accept, onText, as: B = Btn, ...p }) {
  const ref = useRef(null);
  return <><B {...p} onClick={() => ref.current.click()}>{children}</B><input ref={ref} type="file" accept={accept} className="hidden" onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) onText(await f.text(), f.name); }} /></>;
}
export { money, pct };
