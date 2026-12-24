/* The self-running demo. It uses the real pages: a pointer moves to real buttons and presses them, on the sample
   household, with saving paused. Leaving it at any point puts back exactly what was there. */
import { useEffect, useRef, useState } from "react";
import { C } from "../core/engine.js";
import { getState, putState, holdSaving } from "../core/store.js";
import { sampleState } from "../core/samples.js";
import { show, go } from "../core/ui.js";
import { Btn } from "../ui/kit.jsx";
import { Meter } from "../ui/charts.jsx";
import { resetPebble } from "./Pebble.jsx";

const find = (sel, text) => [...document.querySelectorAll(sel)].find((el) => el.offsetParent !== null && (!text || (el.textContent || "").includes(text)));
const type = (el, value) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); };

/* Each scene: what's said, then what's done. d has the pointer moves. */
const SCENES = [
  ["This is Jordan, a made-up household. Overview starts with one next move: what it's worth, why it comes first and how to do it.", async (d) => { await d.look("#next"); await d.wait(4200); }],
  ["Press any number with a question mark to see how it's worked out.", async (d) => { await d.press("main button[aria-haspopup=dialog]", "Net worth"); await d.wait(4200); await d.press("dialog button[aria-label='Close']"); await d.wait(400); }],
  ["Plan is one list of next steps, in the order that usually helps most.", async (d) => { await d.press('[data-tab="plan"]'); await d.wait(2600); }],
  ["Open a step to see why it matters, how to do it, and exactly what to enter on your payroll site.", async (d) => { await d.press("article button[aria-expanded]"); await d.wait(1200); await d.press("article input[type=checkbox]:not([aria-label^='Mark'])"); await d.wait(2200); }],
  ["Try it before you do it. The numbers on the right move, and nothing is saved.", async (d) => { await d.press("article button[aria-pressed]"); await d.look("#numbers"); await d.wait(4200); }],
  ["Did it? One press puts the new number in, and every page updates.", async (d) => { await d.press("article .btn-primary:not([aria-pressed])"); await d.wait(2800); }],
  ["Can't remember your match? Look up your employer, or paste what HR sent you.", async (d) => { await d.press('[data-tab="finder"]'); await d.wait(700); await d.write('input[type="search"]', "Costco"); await d.wait(2600); }],
  ["If your plan offers a brokerage window, such as Schwab PCRA, Cairn shows whether opening one is worth it for you.", async (d) => { await d.press('[data-tab="investing"]'); await d.wait(500); await d.look("#window"); await d.wait(4200); }],
  ["Drag anything on Retirement and the odds follow. Your saved plan stays on the chart to compare.", async (d) => { await d.press('[data-tab="retirement"]'); await d.wait(700); await d.slide('#controls input[type="range"]', 56); await d.wait(2200); }],
  ["Or just ask Pebble. It tries changes without touching your saved numbers.", async (d) => { await d.press("header button[aria-expanded]", "Ask Pebble"); await d.wait(600); await d.write('aside input[aria-label="Message Pebble"]', "Can I retire at 55 and spend 80k?"); await d.press("aside form button"); await d.wait(4200); }],
  ["Ask how to get there and it works backwards.", async (d) => { await d.write('aside input[aria-label="Message Pebble"]', "How do I get to 85%?"); await d.press("aside form button"); await d.wait(5200); }],
  ["That's Cairn. Everything stays on your computer. Put in your own numbers whenever you're ready.", async (d) => { show({ pebble: false }); go("overview"); await d.wait(4200); }],
];

export function Demo() {
  const [at, setAt] = useState(0), [paused, setPaused] = useState(false), [fast, setFast] = useState(false), [spot, setSpot] = useState({ x: innerWidth / 2, y: innerHeight / 2 }), [rings, setRings] = useState([]);
  const ctl = useRef({ off: false, paused: false, fast: false });
  ctl.current.paused = paused; ctl.current.fast = fast;
  const leave = () => show({ demo: false });

  useEffect(() => {
    const c = ctl.current, before = getState(); c.off = false;
    holdSaving(true); resetPebble();
    putState(C.normalizeState(sampleState(before.theme))); show({ pebble: false }); go("overview");
    const wait = async (ms) => { for (let left = ms; left > 0; left -= 50) { if (c.off) throw c; await new Promise((r) => setTimeout(r, c.fast ? 22 : 50)); if (c.paused) left += 50; } };
    const move = async (sel, text) => { let el = null; for (let i = 0; i < 20 && !(el = find(sel, text)); i++) await wait(100); if (!el) return null; el.scrollIntoView({ block: "center", behavior: "smooth" }); await wait(450); const b = el.getBoundingClientRect(); setSpot({ x: b.left + Math.min(b.width / 2, 160), y: b.top + Math.min(b.height / 2, 90) }); await wait(600); return el; };
    const ring = () => { const id = Math.random(); setSpot((p) => { setRings((r) => r.concat({ id, ...p })); return p; }); setTimeout(() => setRings((r) => r.filter((x) => x.id !== id)), 600); };
    const d = {
      wait, look: move,
      press: async (sel, text) => { const el = await move(sel, text); if (el) { ring(); el.click(); await wait(250); } },
      write: async (sel, words) => { const el = await move(sel); if (!el) return; for (let i = 1; i <= words.length; i++) { type(el, words.slice(0, i)); await wait(45); } await wait(350); },
      slide: async (sel, to) => { const el = await move(sel); if (!el) return; for (let v = Number(el.value); v !== to; v += Math.sign(to - v)) { type(el, String(v + Math.sign(to - v))); const b = el.getBoundingClientRect(), k = (v - el.min) / (el.max - el.min); setSpot({ x: b.left + b.width * k, y: b.top + b.height / 2 }); await wait(260); } },
    };
    (async () => { for (let i = 0; i < SCENES.length; i++) { setAt(i); await SCENES[i][1](d); } leave(); })().catch((e) => { if (e !== c) { console.error(e); leave(); } });
    const esc = (e) => { if (e.key === "Escape") leave(); };
    document.addEventListener("keydown", esc);
    return () => { c.off = true; document.removeEventListener("keydown", esc); resetPebble(); putState(before); holdSaving(false); show({ pebble: false }); };
  }, []);

  return (
    <div className="no-print" data-demo>
      <div className="pointer-events-none fixed inset-0 z-[70]" aria-hidden="true">
        {rings.map((r) => <span key={r.id} className="ripple" style={{ left: r.x, top: r.y }} />)}
        <svg className="demo-cursor" width="26" height="26" viewBox="0 0 24 24" style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}><path d="M4 2l15 11.5-6.6 1L9 21z" fill="#1B2420" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      </div>
      <div className="fixed inset-x-0 bottom-4 z-[80] flex justify-center px-4"><div role="status" className="w-full max-w-xl rounded-2xl border border-line bg-card p-4 shadow-2xl">
        <p className="min-h-[2.6em] text-[15px] font-medium leading-snug">{SCENES[at][0]}</p>
        <div className="mt-3 flex items-center gap-3"><div className="flex-1"><Meter value={at + 1} max={SCENES.length} label={`Scene ${at + 1} of ${SCENES.length}`} /></div><Btn small onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</Btn><Btn small aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? "Normal speed" : "Faster"}</Btn><Btn small onClick={leave}>Exit</Btn></div>
      </div></div>
    </div>
  );
}
