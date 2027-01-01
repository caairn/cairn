import { Component, useEffect, useLayoutEffect, useRef, useState } from "react";
import { C, model } from "../core/engine.js";
import { isLocked, lockNow } from "../core/lock.js";
import { useStore, edit, backupText, takeGreeting, openSample, closeSample } from "../core/store.js";
import { useUI, show, go, toast, askPebble, openModal } from "../core/ui.js";
import { isDesktop, place } from "../core/desktop.js";
import { wanted, refreshPrices } from "../core/prices.js";
import { pickYear } from "../core/taxyear.js";
import { Toast, Logo, Acts, Btn, Guard, H, Link, P, Shut, calm, cx } from "../ui/kit.jsx";
import { Icon, PebbleIcon } from "../ui/icons.jsx";
import { Mascot } from "../ui/Mascot.jsx";
import { Welcome, Setup } from "./Setup.jsx";
import Overview from "./Overview.jsx";
import Plan, { PrintReport } from "./Plan.jsx";
import Accounts from "./Accounts.jsx";
import Finder from "./Finder.jsx";
import Taxes from "./Taxes.jsx";
import Investing from "./Investing.jsx";
import Retirement from "./Retirement.jsx";
import Goals from "./Goals.jsx";
import Pebble from "./Pebble.jsx";
import { Modals } from "./Modals.jsx";
import { Demo } from "./Demo.jsx";
import { Guide, startGuide } from "./Guide.jsx";

/* Each page's id, its name, what draws it, and a shorter name for a phone, where all eight stand four across. */
export const TABS = [["overview", "Overview", Overview], ["plan", "Plan", Plan], ["accounts", "Accounts", Accounts], ["finder", "401(k) finder", Finder, "401(k)"], ["taxes", "Taxes", Taxes], ["investing", "Investing", Investing], ["retirement", "Retirement", Retirement], ["goals", "Goals and debts", Goals, "Goals"]];

export class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="shell"><div className="page py-16">
        <H>Something went wrong.</H>
        <P>Your numbers are still saved {place()}. Reloading usually fixes it. If it doesn't, save a backup first.</P>
        <P size="d" className="break-words">{String(this.state.error.message || this.state.error)}</P>
        <Acts><Btn kind="primary" onClick={() => location.reload()}>Reload</Btn><Btn onClick={() => C.downloadFile("cairn-backup.json", backupText(), "application/json")}>Save a backup</Btn></Acts>
      </div></main>
    );
  }
}

const dark = (s) => s.theme === "dark" || (s.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

/* The mark behind the picked tab slides over from the one before. */
function useSlide(tab) {
  const row = useRef(null), was = useRef(tab);
  useLayoutEffect(() => {
    const [a, b] = [was.current, tab].map((id) => row.current.querySelector(`[data-tab=${id}]`)); was.current = tab;
    if (!a || a === b || !b.animate || calm()) return;
    const at = (x) => ({ left: x.offsetLeft - b.offsetLeft + "px", top: x.offsetTop - b.offsetTop + "px", width: x.offsetWidth + "px", height: x.offsetHeight + "px" });
    b.animate([at(a), at(b)], { duration: 220, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::before" });
  }, [tab]);
  return row;
}
function Header({ s, ui }) {
  const row = useSlide(ui.tab);
  const [menu, setMenu] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const shut = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) setMenu(false); };
    document.addEventListener("pointerdown", shut); document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("pointerdown", shut); document.removeEventListener("keydown", shut); };
  }, [menu]);
  const items = [["Settings", () => openModal("settings")], [s.isDemo ? "The sample's numbers" : "Your numbers", () => openModal("setup:you")], ["Check my numbers", () => openModal("audit")], ["Backup and restore", () => openModal("backup")], ["Password lock", () => openModal("lock"), isLocked() ? "On" : "Off"], ...(isLocked() ? [["Lock now", lockNow]] : []), ["Live prices", () => openModal("prices"), isDesktop() && (s.livePrices ? "On" : "Off")], ["Show me around", () => startGuide(true)], ["Watch the demo", () => openModal("demo")], ["Sources and limits", () => openModal("sources")]];
  const Item = ({ label, act, now }) => <button role="menuitem" type="button" onClick={() => { setMenu(false); act(); }}>{label}{now && <span>{now}</span>}</button>;
  return (
    <header className="no-print head shell">
      <div className="page">
        <button type="button" onClick={() => go("overview")} className="brand"><Logo />Cairn</button>
        <nav ref={row} aria-label="Pages" className="tabs">{TABS.map(([id, label, , brief]) => <button key={id} type="button" data-tab={id} aria-label={brief && label} aria-current={ui.tab === id ? "page" : undefined} onClick={() => go(id)}><Icon name={id} />{brief ? <><span className="tab-l">{label}</span><span className="tab-s">{brief}</span></> : label}</button>)}</nav>
        <div className="tools">
          <button type="button" onClick={() => (ui.pebble ? show({ pebble: false }) : askPebble())} aria-expanded={ui.pebble}>{ui.cheer > 0 ? <Mascot size={24} face="stack" beat={ui.cheer} /> : <PebbleIcon />}Ask Pebble</button>
          <div className="relative" ref={ref}>
            <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
            {menu && <div role="menu" className="menu">
              {items.map(([label, act, now]) => <Item key={label} label={label} act={act} now={now} />)}
              <Item label={dark(s) ? "Use light colors" : "Use dark colors"} act={() => edit((d) => { d.theme = dark(s) ? "light" : "dark"; }, null)} />
            </div>}
          </div>
        </div>
      </div>
    </header>
  );
}

/* One line under the header, on every page until it's answered. */
const Note = ({ children }) => <div className="no-print shell"><div className="page note">{children}</div></div>;
const YearNote = ({ note: { from, to, again } }) => (
  <Note>
    <span>{`Cairn has moved to the ${to} federal tax brackets and contribution limits.${again ? ` ${again > 1 ? `${again} steps` : "A step"} you finished on Plan ${again > 1 ? "have" : "has"} room again this year.` : ""}`} <Link onClick={() => { edit((d) => pickYear(d, from), "Tax year"); toast(`Back on ${from}. Settings has the tax year.`, true); }}>Go back to {from}</Link></span>
    <Shut what="Put this note away" act={() => edit((d) => { d.yearNote = null; }, null)} />
  </Note>
);

export default function App() {
  const s = useStore(), ui = useUI();
  useEffect(() => { document.documentElement.dataset.theme = dark(s) ? "dark" : "light"; }, [s.theme]);
  useEffect(() => { const g = takeGreeting(); if (g) toast(g); }, []);
  // The website links straight to the demo.
  useEffect(() => { if (location.hash === "#demo") { if (!s.onboarded) openSample(); show({ demo: true }); } }, []);
  // Turning prices on, adding a ticker or opening other numbers changes the list, and that is when to ask.
  const tickers = wanted(s).join();
  useEffect(() => { refreshPrices(); }, [tickers]);
  const [begun, setBegun] = useState(false);
  if (!s.onboarded) return <>{begun ? <Setup onClose={() => setBegun(false)} /> : <Welcome onBegin={() => setBegun(true)} />}<Modals /><Toast t={!ui.windows && ui.toast} /></>;
  const Page = (TABS.find(([id]) => id === ui.tab) || TABS[0])[2];
  return (
    <>
      <div className={cx(ui.pebble && "beside")}>
      <Header s={s} ui={ui} />
      {s.isDemo && !ui.demo && <Note><span>This household is made up.</span><Btn small onClick={() => { closeSample(); go("overview"); }}>Use my own numbers</Btn></Note>}
      {s.yearNote && !s.isDemo && <YearNote note={s.yearNote} />}
      <div className="shell no-print"><main className="page"><Guard key={ui.tab + ui.sub} of={s}><Page s={s} m={model(s)} lit={ui.lit} sub={ui.sub} /></Guard></main></div>
      <footer className="no-print shell"><div className="page feet">Estimates for education, not investment, tax or legal advice. Your numbers stay {place()}. <button type="button" className="py-1 underline underline-offset-4" onClick={() => openModal("terms")}>Terms of use</button></div></footer>
      </div>
      <Pebble s={s} />
      <Modals />
      {ui.demo ? <Demo /> : ui.guide > 0 && <Guide at={ui.guide} tab={ui.tab} />}
      <PrintReport s={s} m={model(s)} />
      <Toast t={!ui.windows && ui.toast} up={ui.pebble} />
    </>
  );
}
