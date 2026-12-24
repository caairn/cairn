import { Component, useEffect, useRef, useState } from "react";
import { C, model } from "../core/engine.js";
import { isLocked, lockNow } from "../core/lock.js";
import { useStore, edit, backupText, takeGreeting, openSample, closeSample } from "../core/store.js";
import { useUI, show, go, toast, askPebble, openModal } from "../core/ui.js";
import { checklist } from "../core/plan.js";
import { isDesktop, place } from "../core/desktop.js";
import { wanted, refreshPrices } from "../core/prices.js";
import { pickYear } from "../core/taxyear.js";
import { Toast, Logo, Btn, Guard, cx } from "../ui/kit.jsx";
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

export const TABS = [["overview", "Overview", Overview], ["plan", "Plan", Plan], ["accounts", "Accounts", Accounts], ["finder", "401(k) finder", Finder], ["taxes", "Taxes", Taxes], ["investing", "Investing", Investing], ["retirement", "Retirement", Retirement], ["goals", "Goals and debts", Goals]];

export class Boundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center p-6"><div className="card max-w-md space-y-3">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted">Your numbers are still saved {place()}. Reloading usually fixes it. If it doesn't, save a backup first.</p>
        <p className="break-words text-xs text-muted">{String(this.state.error.message || this.state.error)}</p>
        <div className="flex gap-2"><Btn kind="primary" onClick={() => location.reload()}>Reload</Btn><Btn onClick={() => C.downloadFile("cairn-backup.json", backupText(), "application/json")}>Save a backup</Btn></div>
      </div></div>
    );
  }
}

const dark = (s) => s.theme === "dark" || (s.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

// On a wide screen the page moves over so Pebble covers nothing.
const BESIDE = "xl:mr-[430px] xl:ml-auto xl:max-w-[calc(100vw-470px)]";
function Header({ s, ui }) {
  const [menu, setMenu] = useState(false), ref = useRef(null), open = checklist(s).open.length;
  useEffect(() => {
    if (!menu) return;
    const shut = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) setMenu(false); };
    document.addEventListener("pointerdown", shut); document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("pointerdown", shut); document.removeEventListener("keydown", shut); };
  }, [menu]);
  const items = [["Settings", () => openModal("settings")], [s.isDemo ? "The sample's numbers" : "Your numbers", () => openModal("setup:you")], ["Check my numbers", () => openModal("audit")], ["Backup and restore", () => openModal("backup")], ["Password lock", () => openModal("lock"), isLocked() ? "On" : "Off"], ...(isLocked() ? [["Lock now", lockNow]] : []), ["Live prices", () => openModal("prices"), isDesktop() && (s.livePrices ? "On" : "Off")], ["Watch the demo", () => openModal("demo")], ["Sources and limits", () => openModal("sources")]];
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-bg">
      <div className={cx("mx-auto max-w-6xl px-4 pt-3 sm:px-6", ui.pebble && BESIDE)}>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => go("overview")} className="flex items-center gap-2.5 rounded-lg text-base font-semibold"><Logo size={28} />Cairn</button>
          <div className="flex items-center gap-2">
            <Btn onClick={() => (ui.pebble ? show({ pebble: false }) : askPebble())} aria-expanded={ui.pebble} className="h-9 !border-accent !bg-soft !py-0 !text-accent"><Mascot size={24} face={ui.cheer ? "stack" : "calm"} beat={ui.cheer} />Ask Pebble</Btn>
            <Btn aria-label={dark(s) ? "Use light colors" : "Use dark colors"} title={dark(s) ? "Light" : "Dark"} onClick={() => edit((d) => { d.theme = dark(s) ? "light" : "dark"; }, null)} className="h-9 w-9 !p-0">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">{dark(s) ? <><circle cx="8" cy="8" r="3" /><path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1.1 1.1M11.9 11.9 13 13M13 3l-1.1 1.1M4.1 11.9 3 13" /></> : <path d="M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1z" />}</svg>
            </Btn>
            <div className="relative" ref={ref}>
              <Btn className="h-9" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</Btn>
              {menu && <div role="menu" className="absolute right-0 top-full z-40 mt-1.5 w-52 rounded-xl border border-line bg-card p-1 shadow-xl">{items.map(([label, act, now]) => <button key={label} role="menuitem" type="button" onClick={() => { setMenu(false); act(); }} className="flex w-full justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-surface">{label}{now && <span className="text-muted">{now}</span>}</button>)}</div>}
            </div>
          </div>
        </div>
        <nav aria-label="Pages" className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1 pb-2.5" style={{ scrollbarWidth: "none" }}>
          {TABS.map(([id, label]) => <button key={id} type="button" data-tab={id} aria-current={ui.tab === id ? "page" : undefined} onClick={() => go(id)} className={cx("shrink-0 rounded-xl px-3 py-1.5 text-[13px] font-medium", ui.tab === id ? "bg-accent text-onaccent" : "text-muted hover:bg-surface hover:text-ink")}>{label}{id === "plan" && open > 0 && <span className={cx("ml-1.5 rounded-full px-1.5 text-2xs", ui.tab === id ? "bg-white/20" : "bg-soft text-accent")}>{open}</span>}</button>)}
        </nav>
      </div>
    </header>
  );
}

/* One line under the header, on every page until it's answered. */
const Note = ({ ui, text, children }) => <div className="no-print bg-soft"><div className={cx("mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6", ui.pebble && BESIDE)}><span>{text}</span><div className="flex shrink-0 flex-wrap justify-end gap-2">{children}</div></div></div>;
const YearNote = ({ ui, note: { from, to, again } }) => (
  <Note ui={ui} text={`Cairn has moved to the ${to} federal tax brackets and contribution limits.${again ? ` ${again > 1 ? `${again} steps` : "A step"} you finished on Plan ${again > 1 ? "have" : "has"} room again this year.` : ""}`}>
    <Btn small onClick={() => { edit((d) => pickYear(d, from), "Tax year"); toast(`Back on ${from}. Settings has the tax year.`, true); }}>Go back to {from}</Btn>
    <Btn small onClick={() => edit((d) => { d.yearNote = null; }, null)}>OK</Btn>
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
      <Header s={s} ui={ui} />
      {s.isDemo && !ui.demo && <Note ui={ui} text="This household is made up. Change anything you like."><Btn small onClick={() => { closeSample(); go("overview"); }}>Use my own numbers</Btn></Note>}
      {s.yearNote && !s.isDemo && <YearNote ui={ui} note={s.yearNote} />}
      <main className={cx("no-print mx-auto max-w-6xl px-4 py-5 sm:px-6", ui.pebble && BESIDE)}>{!["overview", "plan"].includes(ui.tab) && <h1 className="sr-only">{(TABS.find(([id]) => id === ui.tab) || TABS[0])[1]}</h1>}<Guard key={ui.tab} of={s}><Page s={s} m={model(s)} lit={ui.lit} /></Guard></main>
      <footer className="no-print mx-auto max-w-6xl px-4 text-xs text-muted sm:px-6"><div className="border-t border-line py-4">
        Estimates for education, not investment, tax or legal advice. Your numbers stay {place()}. <button type="button" className="-my-1 py-1 underline" onClick={() => openModal("terms")}>Terms of use</button>
      </div></footer>
      <Pebble s={s} />
      <Modals />
      {ui.demo && <Demo />}
      <PrintReport s={s} m={model(s)} />
      <Toast t={!ui.windows && ui.toast} up={ui.pebble} />
    </>
  );
}
