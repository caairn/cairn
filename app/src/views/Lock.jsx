/* The password lock's three screens: opening Cairn, turning the lock on or off, and opening a locked backup.
   The work is in core/lock.js. */
import { useState } from "react";
import { edit, eraseAll, openSealed, useOther, useStore } from "../core/store.js";
import { MIN, canLock, clash, isLocked, sealedHere, turnOn, turnOff, isRight, unlock, lockNow } from "../core/lock.js";
import { toast, show } from "../core/ui.js";
import { place, isDesktop } from "../core/desktop.js";
import { Btn, Link, Logo, Modal, Row, Select, saveFile } from "../ui/kit.jsx";
import { restoreFrom } from "./Setup.jsx";

function Password({ label, value, onChange, seen, fresh, ...p }) {
  return <label className="block text-left"><span className="text-xs text-muted">{label}</span><input className="input mt-0.5" type={seen ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={fresh ? "new-password" : "current-password"} spellCheck={false} autoCapitalize="off" {...p} /></label>;
}
const Show = ({ seen, set }) => <label className="flex w-fit items-center gap-2 text-xs text-muted"><input type="checkbox" checked={seen} onChange={(e) => set(e.target.checked)} />Show what I type</label>;
const Wrong = ({ text }) => <p className="min-h-[1.25rem] text-left text-sm text-danger" role="alert">{text}</p>;

/* The first screen when the lock is on. Nothing about the numbers is known here, not even the name. */
export function Unlock({ onOpen }) {
  const [pw, setPw] = useState(""), [seen, setSeen] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(""), [lost, setLost] = useState(0), [other] = useState(clash.plain), [swap, setSwap] = useState(false);
  const theirs = clash.here ? "this browser" : "the older one", on = other && other._updatedAt ? " on " + new Date(other._updatedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "";
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setWrong("");
    try { await unlock(pw); onOpen(); } catch { setBusy(false); setWrong("That password didn't open it. Nothing was changed."); }
  };
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-12 text-center">
      <Logo size={48} />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Cairn is locked</h1>
      {other && <div className="card mt-5 max-w-sm text-left text-sm" role="note">
        <p>{clash.here ? "This browser saved a change" : "An older Cairn, from before the lock, saved over your file"}{on}{clash.here ? ", after the lock was turned on in another one" : ""}. Your locked numbers are safe. Unlock to go on with them{clash.here ? "." : ", and delete the older Cairn so it doesn't happen again."}</p>
        {!swap ? <Link className="mt-2" onClick={() => setSwap(true)}>I want what {theirs} saved</Link> : <>
          <p className="mt-2">Save it as a backup first if you want both. Using it instead erases the locked numbers and turns the lock off.</p>
          <div className="mt-3 flex flex-wrap gap-2"><Btn small onClick={() => saveFile("cairn-other-save.json", JSON.stringify(other, null, 1))}>Save it as a backup</Btn><Btn small className="!border-danger !text-danger" onClick={() => { useOther(other); onOpen(); }}>Use it and erase the locked numbers</Btn></div>
        </>}
      </div>}
      <form className="mt-6 w-full max-w-sm space-y-3" onSubmit={go}>
        <Password label="Password" value={pw} onChange={setPw} seen={seen} autoFocus />
        <Show seen={seen} set={setSeen} />
        <button className="btn btn-primary w-full !py-2.5" disabled={!pw || busy}>{busy ? "Opening" : "Unlock"}</button>
        <Wrong text={wrong} />
      </form>
      {!lost ? <Link onClick={() => setLost(1)}>I lost my password</Link> : (
        <div className="card mt-2 max-w-sm text-left text-sm">
          <p>A lost password can't be recovered, by you or by anyone else. {other ? `You can erase the locked numbers and go on with what ${theirs} saved${on}.` : "If you have a backup from before the lock, or one whose password you know, you can erase what's here and open that instead."}</p>
          <div className="mt-3 flex flex-wrap gap-2">{lost === 1 ? <Btn small onClick={() => setLost(2)}>{other ? "Erase the locked numbers" : "Erase and start over"}</Btn> : <><Btn small onClick={() => setLost(0)}>Keep it</Btn><Btn small className="!border-danger !text-danger" onClick={() => { if (other) useOther(other); else eraseAll(); onOpen(); }}>{other ? "Yes, erase them" : "Erase the locked numbers"}</Btn></>}</div>
        </div>
      )}
    </main>
  );
}

/* A new password, typed twice. */
function Choose({ label, current, onDone }) {
  const [old, setOld] = useState(""), [pw, setPw] = useState(""), [two, setTwo] = useState(""), [seen, setSeen] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState("");
  const go = async (e) => {
    e.preventDefault(); setWrong("");
    if (pw !== two) return setWrong("The two passwords don't match.");
    setBusy(true);
    try { if (current && !(await isRight(old))) throw new Error("That isn't your current password."); await turnOn(pw); onDone(); } catch (x) { setWrong(x.message); setBusy(false); }
  };
  return (
    <form className="mt-4 space-y-3" onSubmit={go}>
      {current && <Password label="Current password" value={old} onChange={setOld} seen={seen} />}
      <div className="grid gap-3 sm:grid-cols-2"><Password label="New password" value={pw} onChange={setPw} seen={seen} fresh /><Password label="Type it again" value={two} onChange={setTwo} seen={seen} fresh /></div>
      <p className="text-xs text-muted">At least {MIN} characters. Four or five random words are strong and easy to remember.</p>
      <Show seen={seen} set={setSeen} />
      <label className="flex items-start gap-2 rounded-xl bg-surface p-3 text-sm"><input type="checkbox" className="mt-1" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span><strong className="font-semibold">A lost password can't be recovered.</strong> Without it these numbers are gone for good. I've put it somewhere safe.</span></label>
      <Wrong text={wrong} />
      <button className="btn btn-primary" disabled={busy || pw.length < MIN || !sure || (current && !old)}>{busy ? "Encrypting" : label}</button>
    </form>
  );
}

export function LockDialog({ close }) {
  const s = useStore(), [step, setStep] = useState(""), [pw, setPw] = useState(""), [wrong, setWrong] = useState(""), on = isLocked();
  const off = async (e) => { e.preventDefault(); if (!(await isRight(pw))) return setWrong("That password isn't right. The lock is still on."); await turnOff(); toast("The lock is off. Your numbers are saved without a password."); close(); };
  return (
    <Modal title="Password lock" onClose={close}>
      {!canLock() ? <p>This browser can't encrypt on this page, so the lock isn't available here.</p> : s.isDemo ? <p>You're looking at a made-up household. Go back to your own numbers and turn the lock on there.</p> : !s.onboarded ? <p>Put your numbers in first.</p> : on ? <>
        <p>The lock is on. Your numbers are encrypted {place()}, and backups you save from now on need the same password.</p>
        <div className="mt-2"><Row label="Lock after" sub="When nobody touches Cairn. Closing it always locks it."><Select label="Lock after" value={String(s.lockAfter ?? 15)} options={[["5", "5 minutes"], ["15", "15 minutes"], ["60", "1 hour"], ["0", "Only when closed"]]} onChange={(v) => edit((d) => { d.lockAfter = Number(v); }, null)} /></Row></div>
        {!step && <div className="mt-4 flex flex-wrap gap-2"><Btn kind="primary" onClick={lockNow}>Lock now</Btn><Btn onClick={() => setStep("change")}>Change the password</Btn><Btn onClick={() => setStep("off")}>Turn it off</Btn></div>}
        {step === "change" && <Choose current label="Change it" onDone={() => { toast("Password changed. Older backups still need the old one."); close(); }} />}
        {step === "off" && <form className="mt-4 space-y-3" onSubmit={off}><Password label="Password" value={pw} onChange={setPw} autoFocus /><Wrong text={wrong} /><div className="flex gap-2"><button className="btn btn-primary" disabled={!pw}>Turn it off</button><Btn onClick={() => setStep("")}>Keep it on</Btn></div></form>}
      </> : <>
        <p>Cairn can encrypt your numbers, so {isDesktop() ? "someone who opens this PC's files" : "someone who opens this browser"} can't read them without your password. You'll type it each time Cairn opens.</p>
        <Choose label="Turn on the lock" onDone={() => { toast("The lock is on."); close(); }} />
      </>}
      <p className="mt-4 border-t border-line pt-3 text-xs text-muted">It doesn't cover backups, printouts or spreadsheets saved before, traces a browser may keep in its own files for a while, or someone using Cairn while it's open.</p>
    </Modal>
  );
}

/* A backup saved with the lock on asks for the password it was saved with. */
export function OpenLocked({ sealed, close }) {
  const [pw, setPw] = useState(""), [wrong, setWrong] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); setBusy(true); setWrong(""); let state; try { state = await openSealed(sealed, pw); } catch { setBusy(false); return setWrong("That password didn't open it. It needs the one in use when the backup was saved."); } show({ sealed: null }); restoreFrom(state); };
  return <Modal title="This backup is locked" onClose={close}><form className="space-y-3" onSubmit={go}><Password label="The backup's password" value={pw} onChange={setPw} autoFocus /><Wrong text={wrong} /><button className="btn btn-primary" disabled={!pw || busy}>{busy ? "Opening" : "Open it"}</button></form></Modal>;
}
