import { useRef, useState } from "react";
import { C, money, plural } from "../core/engine.js";
import { useStore, edit, set, backupText, eraseAll, getState } from "../core/store.js";
import { useUI, show, go, toast, askPebble } from "../core/ui.js";
import { dataFolder, isDesktop, place } from "../core/desktop.js";
import { sums, slips } from "../core/checks.js";
import { pickYear } from "../core/taxyear.js";
import { explainFigure } from "../core/explain.js";
import { said } from "../core/ask.js";
import { started } from "../core/fields.js";
import { Acts, Boxes, Btn, Cell, FileButton, Link, Modal, P, Seg, Sums, T, TextBox, copyText, saveFile } from "../ui/kit.jsx";
import { Setup, putAway, restoreFrom } from "./Setup.jsx";
import { LockDialog, OpenLocked } from "./Lock.jsx";
import { AheadDialog } from "./Ahead.jsx";
import { CheckInDialog, CheckInResult } from "./CheckIn.jsx";
import { isLocked } from "../core/lock.js";
import { resetPebble } from "./Pebble.jsx";
import sources from "../../../docs/SOURCES.md";
import terms from "../../../docs/TERMS.md";

/* Headings, bullets and paragraphs are all these files use. */
const Text = ({ md }) => md.split(/\n(?=## )/).map((part) => {
  const [head, ...rest] = part.replace(/^# .*\n+/m, "").split("\n"), title = head.startsWith("## ") ? head.slice(3) : "", lines = (title ? rest : [head, ...rest]).filter((x) => x.trim());
  return <section key={part.slice(0, 40)} className="mb-6">{title && <h3 className="mb-1.5 font-bold">{title}</h3>}<div className="d space-y-1.5">{lines.map((x) => (x.startsWith("- ") ? <div key={x} className="flex gap-2"><span aria-hidden="true">•</span><span className="min-w-0 break-words">{x.slice(2)}</span></div> : <p key={x}>{x}</p>))}</div></section>;
});

const day = () => new Date().toISOString().slice(0, 10);
const saveBackup = () => { saveFile(`cairn-backup-${day()}.json`, backupText()); edit((d) => { d.lastBackupAt = Date.now(); }, null); };

function Settings({ s, close }) {
  const [sure, setSure] = useState(false);
  return (
    <Modal title="Settings" onClose={close}>
      <Boxes>
        <Cell label="Colors" className="cell-seg"><Seg label="Colors" value={s.theme || "system"} options={[["system", "Auto"], ["light", "Light"], ["dark", "Dark"]]} onChange={(v) => set("theme", v, null)} /></Cell>
        <Cell label="Tax year" className="cell-seg"><Seg label="Tax year" value={String(s.profile.taxYear || 2026)} options={C.TAX_YEARS.map((y) => [String(y), String(y)])} onChange={(v) => edit((d) => pickYear(d, Number(v)), "Tax year")} /></Cell>
        <Cell label="First name, for the printed plan"><TextBox value={s.profile.name} aria-label="First name" onChange={(v) => set("profile.name", v, "First name")} /></Cell>
      </Boxes>
      <h3 className="h3">Your numbers</h3>
      <P size="d">{isDesktop() ? `Saved on this PC in %LOCALAPPDATA%\\${dataFolder()}, with a copy of the save before.` : "Kept in this browser on this computer."}</P>
      <Acts className="!mt-3"><Btn small onClick={saveBackup}>Save a backup</Btn><Btn small onClick={() => show({ modal: "backup" })}>Restore</Btn></Acts>
      <h3 className="h3">Start over</h3>
      <P size="d">{sure ? "This erases everything here. It can't be undone." : `Erases the numbers kept ${place()}.`}</P>
      <Acts className="!mt-3">{sure ? <><Btn small onClick={() => setSure(false)}>Keep them</Btn><Btn small kind="danger" onClick={() => { eraseAll(); resetPebble(); close(); show({ tab: "overview", pebble: false }); }}>Erase everything</Btn></> : <Btn small onClick={() => setSure(true)}>Erase</Btn>}</Acts>
    </Modal>
  );
}

/* The notice stands beside the switch, and nothing is asked for until it's on. docs/TERMS.md says the same. */
function Prices({ s, close }) {
  return (
    <Modal title="Live prices" onClose={close}>
      {isDesktop() ? <>
        <Boxes><Cell label="Live prices" className="cell-seg"><Seg label="Live prices" value={s.livePrices ? "on" : "off"} options={[["off", "Off"], ["on", "On"]]} onChange={(v) => set("livePrices", v === "on", null)} /></Cell></Boxes>
        <P size="c">Fills in today's price for holdings you added by ticker.</P>
        <div className="d mt-5 space-y-3">
          <p>Off until you turn it on. When on, your copy of Cairn asks Yahoo Finance (or Nasdaq or Stooq if Yahoo doesn't answer) for delayed quotes of the symbols you hold, from this computer, on your behalf and for your own personal use. It sends only ticker symbols, never share counts or balances.</p>
          <p>These sites aren't part of Cairn and don't support it. Their own terms apply to your requests, and they can block them or stop answering at any time. Cairn's makers don't provide, license or receive this data.</p>
          <p>Turned off, nothing leaves this computer, and holdings keep the last price until you type another. A price you type while it's on stays yours.</p>
        </div></>
        : <p>Live prices need Cairn for Windows. A web page on its own isn't allowed to ask the price sites, so here you type the prices on Accounts.</p>}
    </Modal>
  );
}

function Backup({ s, close }) {
  const [text, setText] = useState("");
  return (
    <Modal title="Backup and restore" onClose={close}>
      <P size="c">Your numbers live only {place()}. A backup is a small file that opens on any computer.{isLocked() ? " Yours is encrypted and opens with your password." : ""}</P>
      <Acts><Btn kind="primary" onClick={() => { saveBackup(); toast("Backup saved to your downloads."); }}>Save a backup</Btn><Btn onClick={() => { copyText(backupText()); toast("Copied."); }}>Copy it instead</Btn></Acts>
      <p className="d mt-3">{s.lastBackupAt ? `Last saved ${new Date(s.lastBackupAt).toLocaleDateString("en-US", { dateStyle: "long" })}.` : "You haven't saved one yet."}</p>
      <h3 className="c mt-8 font-bold">Open a backup</h3>
      <p className="d">It replaces what's here, and you can undo it.</p>
      <div className="mt-3"><FileButton accept=".json,application/json" onText={(t) => { if (restoreFrom(t)) { resetPebble(); close(); } }}>Choose a file</FileButton></div>
      <TextBox live area rows={3} className="mt-4" value={text} onChange={setText} placeholder="Or paste a copied backup here" aria-label="Paste a backup" />
      {text.trim() && <Btn small className="mt-2" onClick={() => { if (restoreFrom(text)) { resetPebble(); close(); } }}>Open it</Btn>}
    </Modal>
  );
}

function Audit({ s, close }) {
  const a = sums(s), b = slips(s), bad = a.filter((x) => !x.ok).length;
  return (
    <Modal title="Check my numbers" onClose={close}>
      <h3 className="c font-bold">{b.length ? `${plural(b.length, "thing")} worth a look` : "Nothing looks off in what you entered."}</h3>
      {b.map((x) => <P key={x.text} size="c" className="!mt-2"><T>{x.text}</T> <Link onClick={() => go(x.tab, x.card)}>Go there</Link></P>)}
      <h3 className="c mt-8 font-bold">{bad ? `${plural(bad, "sum")} didn't agree` : "The math agrees."}</h3>
      <p className="d">Each one worked out a second way, just now, from your numbers.</p>
      <ul>{a.map((x) => <li key={x.title} className="d mt-3"><strong className={x.ok ? "text-ink" : "text-danger"}>{x.title}{x.ok ? <span className="sr-only">, agrees</span> : " doesn't agree"}.</strong> {x.detail}</li>)}</ul>
      {bad > 0 && <p className="d mt-4">That's a bug in Cairn, not something you did. Save a backup and send it along so it can be fixed.</p>}
    </Modal>
  );
}

/* How a figure is worked out, beside the number that was pressed. The words and sums are in core/explain.js. */
function Figure({ s, name, close }) {
  const x = explainFigure(name, s);
  return (
    <Modal pop title={x.title} onClose={close}>
      <p className="figure">{x.show ?? `${x.total < 0 ? "−" : ""}${money(Math.abs(x.total))}`}</p>
      <Sums rows={x.rows} total={x.total !== undefined && x.totalLabel ? x.total : undefined} totalLabel={x.totalLabel} />
      {x.notes.map((n) => <p key={n} className="d mt-3"><T>{n}</T></p>)}
      <div className="acts !mt-4">{x.go && <Btn small onClick={() => go(x.go[1], x.go[2])}>{x.go[0]}</Btn>}<Btn small onClick={() => { close(); askPebble("Tell me about: " + x.title.toLowerCase(), name); }}>Ask Pebble</Btn></div>
    </Modal>
  );
}

/* Setup again, over the page someone was on. Closing it says what their answers moved. */
function Answers({ at, close }) {
  const [was] = useState(getState), closing = useRef(null), done = () => { if (!closing.current()) return; const changed = getState() !== was, gone = changed ? putAway() : ""; close(); if (changed) { const news = said(was, getState()); toast(gone ? [gone, news !== "Saved." && news].filter(Boolean).join(" ") : news, !!gone); } };
  return <Modal title={was.isDemo ? "The sample's numbers" : "Your numbers"} wide onClose={done}><Setup again at={at} closing={closing} onClose={done} /></Modal>;
}

export function Modals() {
  const s = useStore(), { modal, sealed } = useUI(), close = () => show({ modal: null });
  if (modal && modal.startsWith("why:")) return <Figure s={s} name={modal.slice(4)} close={close} />;
  if (modal && modal.startsWith("ahead")) return <AheadDialog s={s} at={modal.slice(6)} close={close} />;
  if (modal && modal.startsWith("setup")) return <Answers key={modal} at={modal.slice(6)} close={close} />;
  switch (modal) {
    case "checkin": return <CheckInDialog s={s} close={close} />;
    case "checkin:result": return <CheckInResult s={s} close={close} />;
    case "settings": return <Settings s={s} close={close} />;
    case "prices": return <Prices s={s} close={close} />;
    case "backup": return <Backup s={s} close={close} />;
    case "lock": return <LockDialog close={close} />;
    case "locked-backup": return <OpenLocked sealed={sealed} close={close} />;
    case "audit": return <Audit s={s} close={close} />;
    case "demo": return <Modal title="Watch the demo" onClose={close} foot={<><Btn kind="primary" onClick={() => show({ modal: null, demo: true, pebble: false })}>Start</Btn><Btn onClick={close}>Not now</Btn></>}><p>About a minute and a half with a made-up household.{started(s) && " Your own numbers are set aside and come back when it ends."}</p></Modal>;
    case "sources": return <Modal title="Sources and limits" wide onClose={close}><Text md={sources} /></Modal>;
    case "terms": return <Modal title="Terms of use" onClose={close}><Text md={terms} /></Modal>;
    default: return null;
  }
}
