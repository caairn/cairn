/* Pebble's drawer. What to say comes from pebble/brain.js; this file shows it and carries out the actions.
   Changes being tried are shared with Plan (core/trying.js), so nothing you're testing touches your saved numbers. */
import { useEffect, useRef, useState } from "react";
import { model, num } from "../core/engine.js";
import { apply, edit, undo, getState } from "../core/store.js";
import { useUI, getUI, show, go, openModal, cheer } from "../core/ui.js";
import { checklist, mark, whyAsk } from "../core/plan.js";
import { tryChanges, tryingPatch, triedState, keepTrying, stopTrying } from "../core/trying.js";
import { missing, stopped } from "../core/fields.js";
import { ask, tryOut, remember, suggest, LEVER } from "../pebble/brain.js";
import { Mascot, Mark, BIG } from "../ui/Mascot.jsx";
import { Btn, Slider, T, V, calm, cx, Cross, Fold, Row, Rows } from "../ui/kit.jsx";
import { FIELDS } from "../core/fields.js";
import { outOf } from "./Says.jsx";
import { Trying } from "./PlanParts.jsx";

const EMPTY = { log: [], last: null, demo: null };
let kept = EMPTY;          // the conversation outlives the drawer, but not the page
export const resetPebble = () => { kept = EMPTY; stopTrying(); };
let count = 0;             // numbers each line, so only the ones said since the drawer opened move
const line = (x) => ({ id: ++count, ...x });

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

/* On a small screen Pebble covers the page, so it steps aside for one. The form opens over it. */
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
  const ctx = () => ({ state: getState(), staged: tryingPatch(getState()), last: kept.last, tab: ui.tab, at: ui.tab === "plan" ? ui.sub : "" });

  function act(a) {
    if (a.stage) return reply({ ...tryOut(a.stage, ctx()), split: a.split });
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
    if (r.patch) tryChanges(r.patch, r.split);
    for (const a of r.run || []) act({ ...a, said: false });
    const before = kept.log.filter((x) => !x.me).slice(-1)[0];
    put({ log: kept.log.concat(line({ me: false, r, big: BIG.includes(r.face) && !(r.lost && before && before.r.lost) })).slice(-80), last: remember(r, kept.last) });
  }
  function send(raw, figure) {
    const words = String(raw).trim(); if (!words) return;
    const replies = ask(words, { ...ctx(), figure });
    put({ log: kept.log.concat(line({ me: true, say: words.replace(/^Tell me about: /, ""), mark: (replies.find((r) => r.mark) || {}).mark })) });
    setText(""); setBusy(true);
    for (const r of replies) reply(r);
  }
  const reset = () => { stopTrying(); put({ ...EMPTY, demo: !!s.isDemo }); };

  useEffect(() => { if (ui.seed) { const q = ui.seed, figure = ui.figure; show({ seed: "", figure: "" }); send(q, figure); } }, [ui.seed]);
  /* Down to the newest line: at once when the drawer opens, and gliding after that. An answer too long to fit starts at its top. */
  const follow = (how) => {
    const el = pane.current, last = el && el.querySelector("[data-log]").lastElementChild; if (!last) return;   // nothing said yet, so it opens at the top
    const top = last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12;
    el.scrollTo({ top: Math.min(el.scrollHeight - el.clientHeight, top), behavior: calm() ? "auto" : how });
  };
  useEffect(() => { follow("auto"); }, []);
  useEffect(() => { if (count > first) follow("smooth"); }, [chat.log.length]);
  useEffect(() => { setAsleep(false); const t = setTimeout(() => setAsleep(true), 90000); return () => clearTimeout(t); }, [chat.log.length, text, s]);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) show({ pebble: false }); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, []);
  useEffect(() => { if (innerWidth >= 1024 && box.current && !ui.seed) box.current.focus({ preventScroll: true }); }, []);

  const staged = tryingPatch(s), now = triedState(s), lastReply = chat.log.length - 1, mood = useMood(now, chat.log.length), face = mood || (chat.log.filter((x) => !x.me).slice(-1)[0] || { r: { face: "calm" } }).r.face;
  return (
    <aside aria-label="Pebble" inert={leaving ? "" : undefined} className={cx("peb-drawer no-print", leaving && "out")}>
      <div className="peb-top">
        <Mascot face={ui.cheer ? "stack" : busy ? "thinking" : text.trim() ? "listening" : asleep ? "sleepy" : face} beat={ui.cheer || chat.log.length} size={50} />
        <h2>Pebble</h2>
        {chat.log.length > 0 && <Btn small onClick={reset}>Clear chat</Btn>}
        <button type="button" aria-label="Close Pebble" className="win-x" onClick={() => show({ pebble: false })}><Cross /></button>
      </div>

      <div ref={pane} className="peb-log" role="log" aria-live="polite">
        {!chat.log.length && <Start s={s} ui={ui} send={send} />}
        <div data-log className="space-y-7">
          {chat.log.map((x, i) => x.me ? <div key={x.id} className={cx("peb-me", x.mark && "relative", x.id > first && "peb-mine")}>{x.say}<Mark kind={x.mark} fresh={x.id > first} /></div>
            : <Reply key={x.id} r={x.r} big={x.big} s={s} now={now} live={i === lastReply} fresh={x.id > first} grew={() => { setBusy(false); follow("smooth"); setTimeout(() => follow("smooth"), 300); }} act={act} send={send} />)}
        </div>
      </div>

      <Slide on={!!staged}><Trying s={s} className="peb-try" /></Slide>
      <form className="peb-ask" onSubmit={(e) => { e.preventDefault(); send(text); box.current.focus(); }}>
        <input ref={box} className="area" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask, or try a change" aria-label="Message Pebble" autoComplete="off" />
        <button className="btn btn-primary" disabled={!text.trim()}>Send</button>
      </form>
    </aside>
  );
}

const Chips = ({ list, send }) => <Rows className="peb-chips">{list.map((c) => <Row key={c} onClick={() => send(c)}>{c}</Row>)}</Rows>;

/* With a step open on Plan, the first thing to ask is why it's there. */
function Start({ s, ui, send }) {
  const step = ui.tab === "plan" && checklist(s).items.find((i) => "step-" + i.id === ui.sub), first = [step && whyAsk(step), ...suggest(s, ui.tab)].filter(Boolean).slice(0, 4);
  return (
    <div className="peb-parts space-y-6">
      <p className="peb-says">Ask me anything about your numbers, or try a change and see what it does before you save it.</p>
      <Chips list={first} send={send} />
      <div><p className="d mb-1">Or type something like this</p><Chips list={[stopped(s) ? "What if I spend 50k a year?" : "What if I retire at 60 and spend 70k?", "My salary is $95,000", "Remind me to call HR"].filter((x) => !first.includes(x))} send={send} /></div>
    </div>
  );
}

/* What a try does to the main numbers is on the row below, against the saved plan, so an answer to one leaves those out.
   Three dots for a moment, then the words, then what comes with them one after another. */
function Reply({ r, big, s, now, live, fresh, grew, act, send }) {
  const rows = r.patch ? r.rows.filter((x) => !x.why) : r.rows, pair = r.acts.length < 3, rest = pair ? [] : r.acts.slice(1), [dots, setDots] = useState(() => fresh && !calm()), waiting = r.fields && r.again ? r.fields.filter((k) => s.answered && !s.answered["profile." + k]) : [];
  useEffect(() => { if (!dots) { if (fresh) grew(); return; } const t = setTimeout(() => setDots(false), 480); return () => clearTimeout(t); }, [dots]);
  if (dots) return <div className="peb-says peb-dots" aria-hidden="true"><i /><i /><i /></div>;
  return (
    <div className={cx("space-y-3", fresh && "peb-parts")}>
      {big && <div className={cx("peb-stick", ["stack", "coin"].includes(r.face) && "tall")}><Mascot face={r.face} size={92} still={!fresh} /></div>}
      <p className="peb-says"><T>{r.say}</T></p>
      {r.since && <p className="d">Compared with what you were already trying.</p>}
      {rows.length > 0 && <Lines rows={rows} />}
      {r.table && r.table.rows.map(([k, ...v]) => <p key={k} className="c">{k}: {v.map((x, i) => <span key={i}>{i > 0 && ", "}<strong>{x}</strong>{r.table.head[i] ? ` ${/^[A-Z][a-z]/.test(r.table.head[i]) ? r.table.head[i].charAt(0).toLowerCase() + r.table.head[i].slice(1) : r.table.head[i]}` : ""}</span>)}.</p>)}
      {r.fields && r.fields.length > 0 && <p className="c" onClick={() => { if (!getUI().modal) aside(); }}>{r.fields.map((k) => <span key={k}>{FIELDS[k].label}: <V name={k} />. </span>)}</p>}
      {r.again && r.fields && r.fields.length > 0 && live && (waiting.length ? <Btn small kind="primary" onClick={() => act({ go: ["setup:" + waiting[0]] })}>{waiting.length > 1 ? `Add these ${waiting.length}` : "Add it"}</Btn> : <Btn small kind="primary" onClick={() => send(r.again)}>Answer now</Btn>)}
      {r.steps && r.steps.items.length > 0 && <ol className="c list-decimal space-y-1.5 pl-6">{r.steps.items.map(([k, title]) => <li key={k}><T>{title}</T></li>)}</ol>}
      {r.levers && r.levers.length > 0 && <Slide on={live} className="pt-2.5"><Levers names={r.levers} now={now} /></Slide>}
      {r.acts.length > 0 && <div className="acts !mt-4">{(pair ? r.acts : r.acts.slice(0, 1)).map(([label, a], i) => <Btn key={label} small kind={i === 0 && live ? "primary" : ""} disabled={!live && !!(a.stage || a.apply)} onClick={() => act(a)}>{label}</Btn>)}</div>}
      {r.more.length + rest.length > 0 && <Rows className="peb-chips !mt-4">{r.more.length > 0 && <Fold label="Tell me more">{r.more.map((x) => <p key={x} className="d">{x}</p>)}</Fold>}{rest.map(([label, a]) => <Row key={label} disabled={!live && !!(a.stage || a.apply)} onClick={() => act(a)}>{label}</Row>)}</Rows>}
      {r.chips.length > 0 && <Slide on={live} className={r.more.length + rest.length > 0 ? "!mt-0" : "pt-1"}><Chips list={r.chips} send={send} /></Slide>}
    </div>
  );
}
/* Figures that come with an answer, one short sentence each. */
const Lines = ({ rows }) => <ul className="c space-y-1">{rows.map((x, i) => <li key={x.label + i}>{x.label}: {x.to != null ? <>{x.from} to <strong className={cx(x.better === true && "text-link", x.better === false && "text-danger")}>{x.to}</strong></> : <strong className={cx(x.tone === "bad" && "text-danger")}>{x.value}</strong>}{x.sub && <span className="text-muted">, {String(x.sub).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/\.$/, "")}</span>}.</li>)}</ul>;

function Levers({ names, now }) {
  const p = now.profile, odds = !missing(now, "retirement").length;
  return (
    <div className="space-y-2">
      {names.filter((k) => LEVER[k]).map((k) => { const l = LEVER[k](p), v = num(p[k]); return <Slider key={k} label={l.label} value={v} min={l.min} max={l.max} step={l.step} show={l.show(v)} onChange={(x) => tryChanges({ ["profile." + k]: x })} />; })}
      {odds && names.some((k) => /retireAge|planMonthly|goalAnnual|k401|ssClaim|iraAnnual|income/.test(k)) && <p className="c">Your money lasts in <strong>{outOf(model(now).mc.successRatePct)}</strong> markets.</p>}
    </div>
  );
}
