import { Component, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { C, num, money, pct } from "../core/engine.js";
import { clear, lastStep, set, useStore } from "../core/store.js";
import { FIELDS, optionLabel } from "../core/fields.js";
import { openModal, editAnswer, getUI, show, useUI } from "../core/ui.js";

export const cx = (...a) => a.filter(Boolean).join(" ");

/* Keeps a fault in one part from taking all of Cairn down with it. of: the numbers it's drawn from, so a change to them tries again. */
export class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(was) { if (this.state.failed && was.of !== this.props.of) this.setState({ failed: false }); }
  render() { return this.state.failed ? <section className="card text-sm text-muted">Cairn couldn't show this part. Your numbers are still saved, and the rest works as usual.</section> : this.props.children; }
}

const STONES = [["M10 35c0-3 6-5 15-5s15 2 15 5-5 5-15 5-15-2-15-5z", "#265C4B"], ["M13 26c0-2.7 5-4.5 12-4.5S37 23.3 37 26s-4.5 4.2-12 4.2S13 28.7 13 26z", "#3A7D66"], ["M16.5 18c0-2.4 3.8-4 8.5-4s8.5 1.6 8.5 4-3.6 3.7-8.5 3.7-8.5-1.3-8.5-3.7z", "#C86D3B"], ["M20.5 10.5c0-2.2 2-3.5 4.5-3.5s4.5 1.3 4.5 3.5-2 3.3-4.5 3.3-4.5-1.1-4.5-3.3z", "#7D9B8B"]];
export const Logo = ({ size = 30, animate }) => (
  <svg width={size} height={size} viewBox="0 0 50 44" className="shrink-0" aria-hidden="true">
    {STONES.map(([d, fill], i) => <path key={i} d={d} fill={fill} className={animate ? "stone-drop" : ""} style={{ animationDelay: i * 90 + "ms", transformOrigin: "25px 38px" }} />)}
  </svg>
);
export function Card({ id, title, sub, right, children, className }) {
  return (
    <section id={id} className={cx("card", className)}>
      {(title || right) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold leading-6">{title}</h2>}
            {sub && <p className="text-xs text-muted">{sub}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
export const Btn = ({ kind, small, className, ...p }) => <button type="button" className={cx("btn", kind && "btn-" + kind, small && "btn-sm", className)} {...p} />;
export const Link = ({ className, ...p }) => <button type="button" className={cx("link text-left text-xs", className)} {...p} />;

/* A label on the left, a value or control on the right, a hairline between rows. */
export const Row = ({ label, sub, children, strong, tone, className }) => (
  <div className={cx("flex items-center justify-between gap-4 border-b border-line py-2 last:border-0", className)}>
    <div className="min-w-0">
      <div className={cx(strong ? "font-semibold" : "text-muted")}>{label}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
    <div className={cx("shrink-0 text-right font-medium", strong && "font-semibold", tone === "good" && "text-accent", tone === "bad" && "text-danger")}>{children}</div>
  </div>
);

/* why: the figure's name in core/explain.js. The whole tile then opens how it's worked out. */
export function Stat({ label, value, note, wait, big, tone, onWait, why }) {
  const opens = why && !wait, Tag = opens ? "button" : "div";
  return (
    <Tag className={cx(big ? "card" : "tile", opens && "group relative flex w-full flex-col items-stretch justify-start text-left hover:border-accent")} {...(opens ? { type: "button", "aria-haspopup": "dialog", onClick: () => openModal("why:" + why) } : {})}>
      <span className="block pr-6 text-xs text-muted">{label}</span>
      <span className={cx("block font-semibold tracking-tight", big ? "mt-1 text-[26px] leading-8" : "text-lg", !wait && tone === "good" && "text-accent", !wait && tone === "bad" && "text-danger")}>{wait ? <span className="text-muted">–</span> : value}</span>
      {(note || wait) && <span className="mt-0.5 block text-xs text-muted">{wait ? (onWait ? <Link onClick={onWait}>{wait}</Link> : wait) : note}</span>}
      {opens && <HowMark className={big ? "right-3.5 top-3.5" : "right-2.5 top-2.5"} />}
    </Tag>
  );
}
const HowMark = ({ className }) => <span className={cx("absolute flex h-5 w-5 items-center justify-center rounded-full border border-line text-2xs font-semibold text-muted group-hover:border-accent group-hover:text-accent", className)}><span aria-hidden="true">?</span><span className="sr-only">, how it's worked out</span></span>;
/* The same for a figure in a row. */
export const Why = ({ of, children }) => <button type="button" aria-haspopup="dialog" title="How it's worked out" onClick={() => openModal("why:" + of)} className="-my-1 rounded-md py-1 text-right underline decoration-line decoration-dotted underline-offset-4 hover:decoration-accent">{children}<span className="sr-only">, how it's worked out</span></button>;

/* Opened by a link or by what's in it, and closed only by the person. */
export function Fold({ title, sub, open, children, className, id }) {
  const box = useRef(null);
  useLayoutEffect(() => { if (open) box.current.open = true; }, [open]);
  return (
    <details ref={box} id={id} className={cx("group card !p-0", className)}>
      <summary className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 sm:px-5">
        <span><span className="font-semibold">{title}</span>{sub && <span className="block text-xs text-muted">{sub}</span>}</span>
        <Chevron className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line px-4 pb-4 pt-3 sm:px-5">{children}</div>
    </details>
  );
}
export const Chevron = ({ className }) => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={cx("shrink-0 text-muted", className)} aria-hidden="true"><path d="M3 5l4 4 4-4" /></svg>;

export const Cross = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>;

export function Seg({ value, options, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-0.5">
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={cx("rounded-[10px] px-2.5 py-1 text-xs font-medium", value === v ? "bg-card text-accent shadow-sm" : "text-muted hover:text-ink")}>{text}</button>)}
    </div>
  );
}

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
const Sign = ({ of, id }) => <span role="status">{of && (of.bad ? <span id={id} className="absolute right-0 top-full z-20 mt-1 w-max max-w-[15rem] rounded-lg border border-danger bg-card px-2 py-1 text-left text-xs font-normal text-danger shadow-lg">{of.bad}</span> : <span className="pointer-events-none absolute -bottom-2 right-2 z-10 rounded-full bg-accent px-1.5 py-px text-2xs font-medium leading-3 text-onaccent">Saved</span>)}</span>;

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
  return (
    <span className={cx("relative inline-block", className || "w-32")}>
      {kind === "money" && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>}
      <input ref={box} className={cx("input text-right", kind === "money" && "pl-6", kind === "pct" && "pr-7")} inputMode={min < 0 ? "text" : "decimal"} aria-label={label} aria-invalid={sign && sign.bad ? true : undefined} aria-describedby={sign && sign.bad ? id : undefined} value={typing ? draft : shown} placeholder={placeholder}
        onMouseDown={() => { entered.current = !typing || (!clicked.current && draft === shown.replace(/,/g, "")); clicked.current = true; }} onMouseUp={(e) => { if (entered.current) { e.preventDefault(); e.currentTarget.select(); } entered.current = false; }}
        onFocus={() => { fresh.current = true; begin(shown.replace(/,/g, "")); }} onChange={(e) => type(e.target.value)} onBlur={() => { if (live && draft && num(typed(draft)) < min) onChange(min); clicked.current = false; leave(); }} onKeyDown={keys} />
      {kind === "pct" && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">%</span>}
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
/* The same for a line being added: the first box still empty comes next, and once none is, the line goes in and the cursor goes
   back to the start for the next one. done answers false when the line isn't complete. */
export const addOnEnter = (done) => (e) => {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll("input")], empty = all.slice(all.indexOf(e.target) + 1).find((x) => !x.value);
  if (empty) empty.focus(); else if (done()) e.currentTarget.querySelector("select, input").focus();
};
export function TextBox({ value, onChange, className, area, live, ...p }) {
  const T = area ? "textarea" : "input", { draft, sign, begin, leave, type, keys } = useBox(value || "", (text) => (text === (value || "") ? null : (onChange(text), "")), live);
  if (live) return <T className={cx("input", className)} value={value || ""} onChange={(e) => onChange(e.target.value)} {...p} />;
  return <span className={cx("relative block", className)}><T {...p} className="input" value={draft ?? (value || "")} onFocus={() => begin(value || "")} onChange={(e) => type(e.target.value)} onBlur={leave} onKeyDown={keys} /><Sign of={sign} /></span>;
}
export const Select = ({ value, options, onChange, label, className }) => (
  <select className={cx("input pr-8", className || "w-auto max-w-[15rem]")} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>
);

/* Any profile input by name; see core/fields.js. Its label, limits and choices come from there. */
/* says: what a screen reader calls the box, where its own label would be unclear. */
export function Input({ name, className, says }) {
  const s = useStore(), f = FIELDS[name], path = "profile." + name;
  const blank = !f.usual && !!s.answered && !s.answered[path];   // usual: a standard assumption, in use until changed, so always shown
  return <Control name={name} value={s.profile[name]} blank={blank} dollars={!!f.step && num(s.profile.k401MatchInDollars) > 0} onChange={(v, emptied) => (emptied && !f.usual ? clear(path, f.label) : set(path, emptied ? C.defaultState().profile[name] : v, f.label))} zero={!!f.zeroed && !!s.answered} className={className} says={says} />;
}
/* The box itself, for a value kept anywhere: Input saves it, a comparison only holds it (live). */
export function Control({ name, value, blank, zero, dollars, onChange, className, says, live }) {
  const f = FIELDS[name], label = says || f.label;
  if (f.kind === "text") return <TextBox live={live} value={value} onChange={onChange} aria-label={label} className={className || "w-44"} />;
  if (f.kind === "choice") return f.options.length <= 3 ? <Seg label={label} value={blank && (f.ask || !value) ? "" : value} options={f.options} onChange={onChange} /> : <Select label={label} value={blank && f.ask ? "" : value ?? ""} options={blank && f.ask ? [["", "Choose"], ...f.options] : f.options} onChange={onChange} className={className} />;
  return <NumberBox live={live} kind={dollars ? "money" : f.kind} value={value} min={f.min} max={dollars ? 1e5 : f.max} plain={f.plain} blank={blank || (!num(value) && !(f.min > 0) && !zero)} placeholder={blank || zero || (f.kind === "int" && !f.zero) ? "" : "0"} label={label} onChange={onChange} className={className} />;
}
/* A label with its note on the left and any control on the right. */
export const Ask = ({ label, sub, id, children }) => (
  <div className="ask-row flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-line py-2 last:border-0" id={id}>
    <div className="min-w-0 flex-1 basis-40"><div className="font-medium">{label}</div>{sub && <div className="text-xs text-muted">{sub}</div>}</div>
    {children}
  </div>
);
export const Field = ({ name, label, sub, id }) => <Ask id={id || "f-" + name} label={label || FIELDS[name].label} sub={sub !== "" && (sub || FIELDS[name].sub)}><Input name={name} /></Ask>;
/* The link beside a value setup asks for. The form it opens is the only place that value can be typed. */
export const Edit = ({ at, what, children, className }) => <Link className={className} aria-label={children ? undefined : "Edit " + what} onClick={() => editAnswer(at)}>{children || "Edit"}</Link>;
/* One of those values on a results page. Blank shows as a dash, never as 0. value: how it reads, where the plain figure won't do. */
export function Shown({ name, value, label, sub }) {
  const s = useStore(), f = FIELDS[name], v = s.profile[name], said = !s.answered || !!s.answered["profile." + name], known = said && (f.kind === "choice" ? !!v : !!num(v) || !!(f.zeroed && s.answered)), title = label || f.label;
  const text = value ?? (f.kind === "money" ? money(v) : f.kind === "pct" ? pct(v, 2) : f.kind === "choice" ? optionLabel(name, v) : v);
  return <Row label={title} sub={sub ?? f.sub}>{known ? text : <span className="text-muted">–</span>}<Edit className="ml-3" at={name} what={title.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}>{known ? undefined : <>Add<span className="sr-only"> {title}</span></>}</Edit></Row>;
}
export const Fields = ({ names }) => names.map((n) => <Field key={n} name={n} />);

export function Slider({ label, value, min, max, step = 1, show, onChange, sub }) {
  const id = useId(), at = max > min ? Math.max(0, Math.min(100, ((num(value) - min) / (max - min)) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2"><label htmlFor={id} className="text-xs font-medium text-muted">{label}</label><span className="font-semibold">{show ?? value}</span></div>
      <input id={id} type="range" className="range" min={min} max={max} step={step} value={value} aria-valuetext={String(show ?? value)} onChange={(e) => onChange(Number(e.target.value))} style={{ "--fill": `linear-gradient(to right, var(--accent) ${at}%, var(--track) ${at}%)` }} />
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

/* The message at the foot of the screen. Over a phone's Pebble it sits above the box you type in. Nothing behind an open window can be
   clicked, so while there is one, the window shows the message and the page doesn't. An Undo whose change isn't the last one anymore goes. */
export const Toast = ({ t, up }) => (useStore(), <div aria-live="polite" className={cx("no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4", up && "max-xl:bottom-20")}>{t && <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-xs font-medium text-bg shadow-xl">{t.text}{t.buttons.filter(([, , step]) => !step || step === lastStep()).map(([label, fn]) => <button key={label} type="button" onClick={fn} className="shrink-0 underline underline-offset-2">{label}</button>)}</div>}</div>);
export function Modal({ title, onClose, children, wide, foot }) {
  const ref = useRef(null), ui = useUI(), latest = useRef(onClose); latest.current = onClose;   // a click outside leaves the box first, and what it saved or refused has to be on screen before closing
  useEffect(() => { show({ windows: getUI().windows + 1 }); return () => show({ windows: getUI().windows - 1 }); }, []);
  useEffect(() => { const d = ref.current, back = document.activeElement; d.showModal(); return () => { if (back && back.focus) back.focus(); }; }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) { document.activeElement.blur(); setTimeout(() => latest.current()); } }} aria-label={title}
      className={cx("m-auto max-h-[88vh] w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-line bg-card p-0 text-ink shadow-2xl backdrop:bg-black/40", wide ? "max-w-3xl" : "max-w-xl")}>
      <div className="flex max-h-[88vh] flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="text-base font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:text-ink"><Cross /></button></div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {foot && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{foot}</div>}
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
export function FileButton({ children, accept, onText, ...p }) {
  const ref = useRef(null);
  return <><Btn {...p} onClick={() => ref.current.click()}>{children}</Btn><input ref={ref} type="file" accept={accept} className="hidden" onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) onText(await f.text(), f.name); }} /></>;
}
export { money, pct };
