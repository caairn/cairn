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
import { Modal, Btn, Link, Row, Seg, TextBox, FileButton, copyText, saveFile } from "../ui/kit.jsx";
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
  return <section key={part.slice(0, 40)} className="mb-5">{title && <h3 className="mb-1.5 font-semibold">{title}</h3>}<div className="space-y-1.5 text-[13px] leading-relaxed text-muted">{lines.map((x) => (x.startsWith("- ") ? <div key={x} className="flex gap-2"><span aria-hidden="true">•</span><span className="min-w-0 break-words">{x.slice(2)}</span></div> : <p key={x}>{x}</p>))}</div></section>;
});

const day = () => new Date().toISOString().slice(0, 10);
const saveBackup = () => { saveFile(`cairn-backup-${day()}.json`, backupText()); edit((d) => { d.lastBackupAt = Date.now(); }, null); };

function Settings({ s, close }) {
  const [sure, setSure] = useState(false);
  return (
    <Modal title="Settings" onClose={close}>
      <Row label="Colors"><Seg label="Colors" value={s.theme || "system"} options={[["system", "Match my device"], ["light", "Light"], ["dark", "Dark"]]} onChange={(v) => set("theme", v, null)} /></Row>
      <Row label="First name" sub="Used on your printed plan"><TextBox className="!w-40" value={s.profile.name} aria-label="First name" onChange={(v) => set("profile.name", v, "First name")} /></Row>
      <Row label="Tax year" sub="Moves to the new year by itself each January"><Seg label="Tax year" value={String(s.profile.taxYear || 2026)} options={C.TAX_YEARS.map((y) => [String(y), String(y)])} onChange={(v) => edit((d) => pickYear(d, Number(v)), "Tax year")} /></Row>
      <Row label="Your data" sub={isDesktop() ? `Saved on this PC in %LOCALAPPDATA%\\${dataFolder()}, with a copy of the save before` : "Kept in this browser on this computer"}><div className="flex gap-2"><Btn small onClick={saveBackup}>Save a backup</Btn><Btn small onClick={() => show({ modal: "backup" })}>Restore</Btn></div></Row>
      <Row label="Start over" sub={sure ? "This erases everything here. It can't be undone." : `Erase the numbers kept ${place()}`}>{sure ? <div className="flex gap-2"><Btn small onClick={() => setSure(false)}>Keep them</Btn><Btn small className="!border-danger !text-danger" onClick={() => { eraseAll(); resetPebble(); close(); show({ tab: "overview", pebble: false }); }}>Erase everything</Btn></div> : <Btn small onClick={() => setSure(true)}>Erase</Btn>}</Row>
    </Modal>
  );
}

/* The notice stands beside the switch, and nothing is asked for until it's on. docs/TERMS.md says the same. */
function Prices({ s, close }) {
  return (
    <Modal title="Live prices" onClose={close}>
      {isDesktop() ? <>
        <Row label="Live prices" sub="Fills in today's price for holdings you added by ticker"><Seg label="Live prices" value={s.livePrices ? "on" : "off"} options={[["off", "Off"], ["on", "On"]]} onChange={(v) => set("livePrices", v === "on", null)} /></Row>
        <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted">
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
      <p>Your numbers live only {place()}. A backup is a small file you can keep anywhere and open on any computer.{isLocked() ? " Yours is encrypted and opens with your password." : ""}</p>
      <div className="mt-3 flex flex-wrap gap-2"><Btn kind="primary" onClick={() => { saveBackup(); toast("Backup saved to your downloads."); }}>Save a backup</Btn><Btn onClick={() => { copyText(backupText()); toast("Copied."); }}>Copy it instead</Btn></div>
      <p className="mt-2 text-xs text-muted">{s.lastBackupAt ? `Last saved ${new Date(s.lastBackupAt).toLocaleDateString("en-US", { dateStyle: "long" })}.` : "You haven't saved one yet."}</p>
      <h3 className="mt-6 font-semibold">Open a backup</h3>
      <p className="text-[13px] text-muted">Works with backups from this app, older versions of it, and the earlier single file. It replaces what's here, and you can undo it.</p>
      <div className="mt-2"><FileButton accept=".json,application/json" onText={(t) => { if (restoreFrom(t)) { resetPebble(); close(); } }}>Choose a file</FileButton></div>
      <TextBox live area rows={3} className="mt-3 !text-xs" value={text} onChange={setText} placeholder="Or paste a copied backup here" aria-label="Paste a backup" />
      {text.trim() && <Btn small className="mt-2" onClick={() => { if (restoreFrom(text)) { resetPebble(); close(); } }}>Open it</Btn>}
    </Modal>
  );
}

function Audit({ s, close }) {
  const a = sums(s), b = slips(s), bad = a.filter((x) => !x.ok).length;
  return (
    <Modal title="Check my numbers" onClose={close}>
      <h3 className="font-semibold">{b.length ? `${plural(b.length, "thing")} worth a look` : "Nothing looks off in what you entered"}</h3>
      {b.map((x) => <div key={x.text} className="flex items-start justify-between gap-4 border-b border-line py-2 last:border-0"><span>{x.text}</span><Link className="shrink-0" onClick={() => go(x.tab, x.card)}>Go there</Link></div>)}
      <h3 className="mt-6 font-semibold">{bad ? `${plural(bad, "sum")} didn't agree` : "The math agrees"}</h3>
      <p className="mb-1 text-[13px] text-muted">Each one worked out a second way, just now, from your numbers.</p>
      {a.map((x) => <div key={x.title} className="flex gap-2.5 border-b border-line py-2 last:border-0"><span className={x.ok ? "text-accent" : "text-danger"} aria-hidden="true">{x.ok ? "✓" : "!"}</span><div><div className="font-medium">{x.title}<span className="sr-only">{x.ok ? ", agrees" : ", doesn't agree"}</span></div><div className="text-[13px] text-muted">{x.detail}</div></div></div>)}
      {bad > 0 && <p className="mt-2 text-[13px] text-muted">That's a bug in Cairn, not something you did. Save a backup and send it along so it can be fixed.</p>}
    </Modal>
  );
}

/* How a figure is worked out. The words and sums are in core/explain.js. */
function Figure({ s, name, close }) {
  const x = explainFigure(name, s), signed = (v) => (v < 0 ? "-" : "") + money(Math.abs(v));
  return (
    <Modal title={x.title} onClose={close} foot={<><Btn onClick={() => { close(); askPebble("Tell me about: " + x.title.toLowerCase()); }}>Ask Pebble</Btn>{x.go && <Btn kind="primary" onClick={() => go(x.go[1], x.go[2])}>{x.go[0]}</Btn>}</>}>
      <p className="text-[26px] font-semibold leading-8 tracking-tight">{x.show}</p>
      <div className="mt-3">
        {x.rows.map((r, i) => <Row key={r.label + i} label={r.label} sub={r.sub}>{r.show ?? signed(r.v)}</Row>)}
        {x.total !== undefined && x.rows.length > 0 && <Row label={x.totalLabel || x.title} strong>{signed(x.total)}</Row>}
      </div>
      {x.notes.map((n) => <p key={n} className="mt-3 text-[13px] text-muted">{n}</p>)}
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
    case "demo": return <Modal title="Watch the demo" onClose={close} foot={<><Btn onClick={close}>Not now</Btn><Btn kind="primary" onClick={() => show({ modal: null, demo: true, pebble: false })}>Start</Btn></>}><p>About a minute and a half with a made-up household.{started(s) && " Your own numbers are set aside and come back when it ends."}</p></Modal>;
    case "sources": return <Modal title="Sources and limits" wide onClose={close}><Text md={sources} /></Modal>;
    case "terms": return <Modal title="Terms of use" onClose={close}><Text md={terms} /></Modal>;
    default: return null;
  }
}
