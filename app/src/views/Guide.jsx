/* Show me around: a few stops at the parts of the real pages that do the most, for someone's first visit. Each is a sentence beside the thing itself,
   with a ring around it. The page goes on working under it, and it can be left at any stop. It starts by itself once, after the first setup or on
   the sample, and Menu has it from then on. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { go, show } from "../core/ui.js";
import { GUIDED as KEY } from "../core/lock.js";
import { Btn, calm, cx } from "../ui/kit.jsx";

/* [page, what it points at, what it says]. A stop with nothing to point at, such as a page still missing its numbers, is passed over. */
export const STOPS = [
  ["overview", "main #next", "Start here. This is the step that would help you most right now."],
  ["overview", "main .key-n button", "Press a number like this to see how it's worked out."],
  ["accounts", "main .boxes .cell", "A box with a pencil is yours to change. Press it, and every page follows."],
  ["retirement", "main #controls .slide", "Drag a slider to see what it would do. Nothing is saved until you keep it."],
  ["", "header button[aria-expanded]:not([aria-haspopup])", "Ask Pebble about anything here. It can put it another way, or give you an example."],
];
let met = false;
const seen = () => { try { return met || !!localStorage.getItem(KEY); } catch { return met; } };
const saw = () => { met = true; try { localStorage.setItem(KEY, "1"); } catch { /* shown again next time */ } };
/* again: asked for from the menu, so it's shown however often. */
export const startGuide = (again) => { if (!again && seen()) return; saw(); show({ pebble: false, guide: 1 }); };

const find = (sel) => [...document.querySelectorAll(sel)].find((el) => el.offsetParent !== null), GAP = 14;
/* Where the words go: under the thing when there's room, or over it. They stay in the window when the page is scrolled away under them, and then there's nothing to ring or point at. */
function beside(el, box) {
  const at = el.getBoundingClientRect(), w = Math.min(340, innerWidth - 24), h = box ? box.offsetHeight : 150, under = at.bottom + GAP + h < innerHeight - 8, mid = at.left + Math.min(at.width / 2, 170), left = Math.max(12, Math.min(innerWidth - w - 12, mid - w / 2));
  const top = under ? at.bottom + GAP : at.top - GAP - h, here = Math.max(8, Math.min(innerHeight - h - 8, top)), gone = at.bottom < 40 || at.top > innerHeight - 20;
  return { gone, ring: { left: at.left - 6, top: at.top - 6, width: at.width + 12, height: at.height + 12 }, under, words: { width: w, left, top: here, "--tip": Math.max(18, Math.min(w - 34, mid - left - 8)) + "px" } };
}

export function Guide({ at, tab }) {
  const [page, sel, words] = STOPS[at - 1], [spot, setSpot] = useState(null), box = useRef(null), main = useRef(null), last = at === STOPS.length;
  /* Ended with a press or a key, the cursor goes back to Menu, where it can be asked for again. */
  const leave = () => { show({ guide: 0 }); }, end = () => { leave(); const menu = document.querySelector("header [aria-haspopup=menu]"); if (menu) menu.focus({ preventScroll: true }); }, next = () => { if (last) { go("overview"); end(); } else show({ guide: at + 1 }); };
  /* Each stop has its page. Once it's been reached, going to another one ends the tour. */
  const stay = useRef({}); if (stay.current.at !== at) stay.current = { at, page: page || tab, there: false };
  useEffect(() => { const s = stay.current; if (tab === s.page) s.there = true; else if (s.there) leave(); }, [tab, at]);
  useLayoutEffect(() => {
    setSpot(null); if (page) go(page);
    let el = null, tries = 0, off = false, timer;
    const place = () => { if (off || !el) return; if (!el.isConnected || el.offsetParent === null) { el = find(sel); if (!el) return leave(); } setSpot(beside(el, box.current)); };
    const look = () => {
      if (off) return; el = find(sel);
      if (!el) { if (++tries < 12) timer = setTimeout(look, 40); else next(); return; }
      const r = el.getBoundingClientRect(); if (!page && r.top < 0) window.scrollTo(0, 0); else if (page && (r.top < 140 || r.bottom > innerHeight - 200)) el.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      place(); timer = setTimeout(place, 320);
    };
    timer = setTimeout(look, 50);   // after go() has drawn the page
    const watch = new ResizeObserver(place); watch.observe(document.body);
    addEventListener("scroll", place, true); addEventListener("resize", place);
    return () => { off = true; clearTimeout(timer); watch.disconnect(); removeEventListener("scroll", place, true); removeEventListener("resize", place); };
  }, [at]);
  const ready = !!spot;
  useEffect(() => { if (ready && main.current) main.current.focus({ preventScroll: true }); }, [ready, at]);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) end(); }; document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc); }, []);
  if (!spot) return null;
  return (
    <div className="no-print guide">
      {!spot.gone && <div key={"ring" + at} className="guide-ring" style={spot.ring} aria-hidden="true" />}
      <div key={at} ref={box} role="dialog" aria-label="Show me around" aria-describedby="guide-says" className={cx("guide-says", spot.gone ? "" : spot.under ? "tip-up" : "tip-down")} style={spot.words}>
        <p id="guide-says">{words}</p>
        <div className="acts"><span>{at} of {STOPS.length}</span>{!last && <Btn small onClick={end}>Skip</Btn>}<button ref={main} type="button" className="btn btn-primary btn-sm" onClick={next}>{last ? "Done" : "Next"}</button></div>
      </div>
    </div>
  );
}
