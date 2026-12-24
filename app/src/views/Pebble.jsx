/* Pebble's drawer. What to say comes from pebble/brain.js; this file shows it and carries out the actions.
   Changes being tried are shared with Plan (core/trying.js), so nothing you're testing touches your saved numbers. */
import { useEffect, useRef, useState } from "react";
import { model, num, oddsPct } from "../core/engine.js";
import { apply, edit, undo, getState } from "../core/store.js";
import { useUI, getUI, show, go, openModal, cheer } from "../core/ui.js";
import { checklist, mark, results } from "../core/plan.js";
import { tryChanges, tryingPatch, triedState, keepTrying, stopTrying } from "../core/trying.js";
import { missing, stopped } from "../core/fields.js";
import { ask, tryOut, remember, suggest, LEVER } from "../pebble/brain.js";
import { explain } from "../pebble/language.js";
import { Mascot, Mark, BIG } from "../ui/Mascot.jsx";
import { Btn, Slider, Shown, cx } from "../ui/kit.jsx";

const EMPTY = { log: [], last: null, demo: null };
let kept = EMPTY;          // the conversation outlives the drawer, but not the page
export const resetPebble = () => { kept = EMPTY; stopTrying(); };
let count = 0;             // numbers each line, so only the ones said since the drawer opened move
const line = (x) => ({ id: ++count, ...x });
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Whether to keep something on the page: while it's on, and until it has moved out of the way after. */
function useStay(on, ms) {
  const [here, setHere] = useState(on);
  if (on && !here) setHere(true); else if (!on && here && calm()) setHere(false);
  useEffect(() => { if (on || !here) return; const t = setTimeout(() => setHere(false), ms); return () => clearTimeout(t); }, [on, here]);
  return on || here;
}
/* Opens and closes by its height, so what's around it slides and doesn't jump. */
function Slide({ on, className, children }) {
  const last = useRef(children); if (on) last.current = children;
  return useStay(on, 260) ? <div className={cx("peb-slide", on && "on")} inert={on ? undefined : ""}><div><div className={className}>{last.current}</div></div></div> : null;
}

export default function Pebble({ s }) {
  const { pebble } = useUI();
  return useStay(!!pebble, 220) ? <Drawer s={s} leaving={!pebble} /> : null;
}

/* On a small screen the drawer covers the page, so it steps aside for one. The form opens over it. */
const aside = () => { if (innerWidth < 1024) show({ pebble: false }); };

/* While the sliders move, Pebble watches the odds: how they stand against where they were at the last reply. */
function useMood(now, said) {
  const odds = missing(now, "retirement").length ? null : model(now).mc.successRatePct, from = useRef({ said, odds });
  if (from.current.said !== said) from.current = { said, odds };
  const was = from.current.odds, by = odds - was;
  return was == null || odds == null || Math.abs(by) < 2 ? "" : by >= 25 ? "wow" : odds >= 80 && was < 80 ? "cool" : by > 0 ? "happy" : "watch";
}

function Drawer({ s, leaving }) {
  const ui = useUI(), [first] = useState(count), [, redraw] = useState(0), [text, setText] = useState(""), [asleep, setAsleep] = useState(false), [busy, setBusy] = useState(false), pane = useRef(null), box = useRef(null);
  if (kept.demo !== !!s.isDemo) kept = { ...EMPTY, demo: !!s.isDemo };
  const chat = kept;
  const put = (next) => { kept = { ...kept, ...next }; redraw((n) => n + 1); };
  const ctx = () => ({ state: getState(), staged: tryingPatch(getState()), last: kept.last, tab: ui.tab });

  function act(a) {
    if (a.stage) return reply(tryOut(a.stage, ctx()));
    if (a.ask) return send(a.ask);
    if (a.apply) { apply(a.apply, a.label); if (a.said !== false) put({ log: kept.log.concat(line({ me: false, r: { say: "Saved to your numbers.", rows: [], acts: [], chips: ["Undo", "What should I do next?"], more: [], face: "happy" } })) }); }
    if (a.applyStaged) keepTrying();
    if (a.clear) stopTrying();
    if (a.undo) undo();
    if (a.step) { const i = checklist(getState()).items.find((x) => x.id === a.step[0]); if (i) { edit((d) => mark(d, i, a.step[1]), i.title); if (a.step[1] === "done") cheer(); } }
    if (a.todo) edit((d) => { d.todos = (d.todos || []).concat({ id: "t_" + Math.random().toString(36).slice(2, 8), text: a.todo, done: false }); }, "Add a to-do");
    if (a.theme) edit((d) => { d.theme = a.theme; }, null);
    if (a.print) setTimeout(() => window.print(), 250);
    if (a.modal) openModal(a.modal);
    if (a.go) { if (a.find) show({ find: a.find }); if (!a.go[0].startsWith("setup:")) aside(); go(...a.go); }
  }
  function reply(r) {
    if (r.patch) tryChanges(r.patch);
    for (const a of r.run || []) act({ ...a, said: false });
    const before = kept.log.filter((x) => !x.me).slice(-1)[0];
    put({ log: kept.log.concat(line({ me: false, r, big: BIG.includes(r.face) && !(r.lost && before && before.r.lost) })).slice(-80), last: remember(r, kept.last) });
  }
  function send(raw) {
    const words = String(raw).trim(); if (!words) return;
    const replies = ask(words, ctx());
    put({ log: kept.log.concat(line({ me: true, say: words.replace(/^Tell me about: /, ""), mark: (replies.find((r) => r.mark) || {}).mark })) });
    setText(""); setBusy(true);
    for (const r of replies) reply(r);
  }
  const reset = () => { stopTrying(); put({ ...EMPTY, demo: !!s.isDemo }); };

  useEffect(() => { if (ui.seed) { const q = ui.seed; show({ seed: "" }); send(q); } }, [ui.seed]);
  /* Down to the newest line: at once when the drawer opens, and gliding after that. An answer too long to fit starts at its top. */
  const follow = (how) => {
    const el = pane.current; if (!el) return;
    const last = el.querySelector("[data-log]").lastElementChild, top = last ? last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12 : 0;
    el.scrollTo({ top: Math.min(el.scrollHeight - el.clientHeight, last ? top : Infinity), behavior: calm() ? "auto" : how });
  };
  useEffect(() => { follow("auto"); }, []);
  useEffect(() => { if (count > first) follow("smooth"); }, [chat.log.length]);
  useEffect(() => { setAsleep(false); const t = setTimeout(() => setAsleep(true), 90000); return () => clearTimeout(t); }, [chat.log.length, text, s]);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) show({ pebble: false }); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, []);
  useEffect(() => { if (innerWidth >= 1024 && box.current && !ui.seed) box.current.focus({ preventScroll: true }); }, []);

  const staged = tryingPatch(s), now = triedState(s), lastReply = chat.log.length - 1, mood = useMood(now, chat.log.length), face = mood || (chat.log.filter((x) => !x.me).slice(-1)[0] || { r: { face: "calm" } }).r.face;
  return (
    <aside aria-label="Pebble" inert={leaving ? "" : undefined} className={cx("peb-drawer no-print fixed inset-0 z-40 flex flex-col border-line bg-card sm:left-auto sm:w-[410px] sm:border-l sm:shadow-2xl", leaving && "out")}>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-2.5">
        <Mascot face={ui.cheer ? "stack" : busy ? "thinking" : text.trim() ? "listening" : asleep ? "sleepy" : face} beat={ui.cheer || chat.log.length} size={46} />
        <div className="min-w-0 flex-1"><h2 className="font-semibold leading-5">Pebble</h2><p className="text-xs text-muted">Works from your numbers</p></div>
        {chat.log.length > 0 && <Btn small onClick={reset}>Clear</Btn>}
        <button type="button" aria-label="Close Pebble" onClick={() => show({ pebble: false })} className="rounded-lg px-2 text-lg leading-7 text-muted hover:text-ink">×</button>
      </div>

      <div ref={pane} className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4" role="log" aria-live="polite">
        {!chat.log.length && <Start s={s} tab={ui.tab} send={send} />}
        <div data-log className="space-y-4">
          {chat.log.map((x, i) => x.me ? <div key={x.id} className={cx("ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-onaccent", x.mark && "relative", x.id > first && "peb-mine")}>{x.say}<Mark kind={x.mark} fresh={x.id > first} /></div>
            : <Reply key={x.id} r={x.r} big={x.big} s={s} now={now} live={i === lastReply} fresh={x.id > first} grew={() => { setBusy(false); follow("smooth"); setTimeout(() => follow("smooth"), 300); }} act={act} send={send} />)}
        </div>
      </div>

      <Slide on={!!staged}>{staged && <Trying s={s} staged={staged} now={now} act={act} />}</Slide>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(text); box.current.focus(); }}>
        <input ref={box} className="input !py-2.5" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask, or try a change" aria-label="Message Pebble" autoComplete="off" />
        <button className="btn btn-primary" disabled={!text.trim()}>Send</button>
      </form>
    </aside>
  );
}

const Chips = ({ list, send }) => <div className="flex flex-wrap gap-1.5">{list.map((c) => <button key={c} type="button" onClick={() => send(c)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs hover:border-accent hover:text-accent">{c}</button>)}</div>;

function Start({ s, tab, send }) {
  return (
    <div className="peb-parts space-y-4">
      <p className="text-[15px]">Ask me anything about your numbers, or try a change and see what it does before you save it.</p>
      <Chips list={suggest(s, tab)} send={send} />
      <div className="tile space-y-1.5 text-[13px]"><p className="font-semibold">Things you can type</p>
        {[stopped(s) ? "What if I spend 50k a year?" : "What if I retire at 60 and spend 70k?", "How do I get to 90% odds?", "My salary is $95,000", "What does Boeing match?", "Save $20,000 for a car by June 2029", "Remind me to call HR"].map((x) => <button key={x} type="button" onClick={() => send(x)} className="block text-left text-muted hover:text-accent">{x}</button>)}
      </div>
    </div>
  );
}

/* Three dots for a moment, then the words in their bubble, then what comes with them one after another. */
function Reply({ r, big, s, now, live, fresh, grew, act, send }) {
  const [open, setOpen] = useState(false), [dots, setDots] = useState(() => fresh && !calm()), waiting = r.fields && r.again ? r.fields.filter((k) => s.answered && !s.answered["profile." + k]) : [];
  useEffect(() => { if (!dots) { if (fresh) grew(); return; } const t = setTimeout(() => setDots(false), 480); return () => clearTimeout(t); }, [dots]);
  if (dots) return <div className="peb-says peb-dots" aria-hidden="true"><i /><i /><i /></div>;
  return (
    <div className={cx("space-y-2.5", fresh && "peb-parts")}>
      {big && <div className={cx("peb-stick", ["stack", "coin"].includes(r.face) && "tall")}><Mascot face={r.face} size={92} still={!fresh} /></div>}
      <p className="peb-says text-[15px] leading-relaxed">{r.say}</p>
      {r.rows.length > 0 && <Rows rows={r.rows} />}
      {r.table && <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full text-[13px]"><thead><tr className="bg-surface text-left text-xs text-muted"><th className="p-2 font-medium" />{r.table.head.map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead><tbody>{r.table.rows.map(([k, ...v]) => <tr key={k} className="border-t border-line align-top"><td className="p-2 text-muted">{k}</td>{v.map((x, i) => <td key={i} className="p-2 font-medium">{x}</td>)}</tr>)}</tbody></table></div>}
      {r.fields && r.fields.length > 0 && <div className="tile !py-1" onClick={() => { if (!getUI().modal) aside(); }}>{r.fields.map((k) => <Shown key={k} name={k} />)}</div>}
      {r.again && r.fields && r.fields.length > 0 && live && (waiting.length ? <Btn small kind="primary" onClick={() => act({ go: ["setup:" + waiting[0]] })}>{waiting.length > 1 ? `Add these ${waiting.length}` : "Add it"}</Btn> : <Btn small kind="primary" onClick={() => send(r.again)}>Answer now</Btn>)}
      {r.steps && r.steps.items.length > 0 && <ol className="tile list-decimal space-y-1.5 !py-2.5 !pl-8 text-[13px]">{r.steps.items.map(([k, title]) => <li key={k}>{title}</li>)}</ol>}
      {r.levers && r.levers.length > 0 && <Slide on={live} className="pt-2.5"><Levers names={r.levers} now={now} /></Slide>}
      {r.more.length > 0 && (open ? <div className="peb-parts space-y-2 border-l-2 border-line pl-3 text-[13px] text-muted">{r.more.map((x) => <p key={x}>{x}</p>)}</div> : <button type="button" className="link text-xs" onClick={() => setOpen(true)}>Tell me more</button>)}
      {r.acts.length > 0 && <div className="flex flex-wrap gap-1.5">{r.acts.map(([label, a], i) => <Btn key={label} small kind={i === 0 && live ? "soft" : ""} disabled={!live && !!(a.stage || a.apply)} onClick={() => act(a)}>{label}</Btn>)}</div>}
      {r.chips.length > 0 && <Slide on={live} className="pt-2.5"><Chips list={r.chips} send={send} /></Slide>}
    </div>
  );
}
const Rows = ({ rows }) => <dl className="tile !py-1.5 text-[13px]">{rows.map((x, i) => <div key={x.label + i} className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 last:border-0"><dt className="min-w-0"><span className={x.sub ? "font-medium" : "text-muted"}>{x.label}</span>{x.sub && <span className="block text-xs text-muted">{x.sub}</span>}</dt><dd className={cx("max-w-[70%] shrink-0 text-right font-medium", x.tone === "good" && "text-accent", x.tone === "bad" && "text-danger")}>{x.to != null ? <><span className="font-normal text-muted">{x.from}</span> to <span className={cx(x.better === true && "text-accent", x.better === false && "text-danger")}>{x.to}</span></> : x.value}</dd></div>)}</dl>;

function Levers({ names, now }) {
  const p = now.profile, odds = !missing(now, "retirement").length;
  return (
    <div className="tile space-y-3.5">
      {names.filter((k) => LEVER[k]).map((k) => { const l = LEVER[k](p), v = num(p[k]); return <Slider key={k} label={l.label} value={v} min={l.min} max={l.max} step={l.step} show={l.show(v)} onChange={(x) => tryChanges({ ["profile." + k]: x })} />; })}
      {odds && names.some((k) => /retireAge|planMonthly|goalAnnual|k401|ssClaim|iraAnnual|income/.test(k)) && <div className="flex items-baseline justify-between border-t border-line pt-2 text-[13px]"><span className="text-muted">Odds your money lasts</span><strong className="text-base font-semibold">{oddsPct(model(now).mc.successRatePct)}</strong></div>}
    </div>
  );
}

/* What's being tried, always in view, with a way to keep it or drop it. */
function Trying({ s, staged, now, act }) {
  const changes = explain(staged, s), moved = results(s, now).filter((r) => r.changed).slice(0, 3);
  if (!changes.length) return null;
  return (
    <div className="border-t border-line bg-soft px-4 py-3 text-[13px]">
      <div className="mb-1.5 flex items-center justify-between gap-2"><strong className="font-semibold">Trying {changes.length === 1 ? "one change" : changes.length + " changes"}, not saved</strong></div>
      <div className="max-h-32 space-y-0.5 overflow-y-auto">
        {changes.map((x) => <div key={x.label} className="flex justify-between gap-3"><span className="text-muted">{x.label}</span><span className="text-right"><span className="text-muted">{x.from}</span> to <strong className="font-semibold">{x.to}</strong></span></div>)}
        {moved.map((x) => <div key={x.label} className="flex justify-between gap-3"><span className="text-muted">{x.label}</span><span className="text-right"><span className="text-muted">{x.from}</span> to <strong className={cx("font-semibold", x.better === true && "text-accent", x.better === false && "text-danger")}>{x.to}</strong></span></div>)}
      </div>
      <div className="mt-2.5 flex gap-2"><Btn small kind="primary" onClick={() => act({ applyStaged: true })}>Keep this</Btn><Btn small onClick={() => act({ clear: true })}>Clear</Btn></div>
    </div>
  );
}
