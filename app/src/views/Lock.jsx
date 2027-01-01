/* The password lock's three screens: opening Cairn, turning the lock on or off, and opening a locked backup.
   The work is in core/lock.js. */
import { useState } from "react";
import { edit, eraseAll, openSealed, useOther, useStore } from "../core/store.js";
import { MIN, canLock, clash, isLocked, turnOn, turnOff, isRight, unlock, lockNow } from "../core/lock.js";
import { toast, show } from "../core/ui.js";
import { place, isDesktop } from "../core/desktop.js";
import { Acts, Aside, Boxes, Btn, Cell, H, Logo, Modal, P, Select, saveFile, Fold, Rows } from "../ui/kit.jsx";
import { restoreFrom } from "./Setup.jsx";

function Password({ label, value, onChange, seen, fresh, ...p }) {
  return <label className="cell"><span className="cell-l">{label}</span><input className="cell-in" type={seen ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={fresh ? "new-password" : "current-password"} spellCheck={false} autoCapitalize="off" {...p} /></label>;
}
const Show = ({ seen, set }) => <label className="tick d w-fit"><input type="checkbox" checked={seen} onChange={(e) => set(e.target.checked)} />Show what I type</label>;
const Wrong = ({ text }) => <p className="c min-h-[1.5em] text-danger" role="alert">{text}</p>;

/* The first screen when the lock is on. Nothing about the numbers is known here, not even the name. */
export function Unlock({ onOpen }) {
  const [pw, setPw] = useState(""), [seen, setSeen] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(""), [lost, setLost] = useState(0), [other] = useState(clash.plain), [swap, setSwap] = useState(false);
  const theirs = clash.here ? "this browser" : "the older one", on = other && other._updatedAt ? " on " + new Date(other._updatedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "";
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setWrong("");
    try { await unlock(pw); onOpen(); } catch { setBusy(false); setWrong("That password didn't open it. Nothing was changed."); }
  };
  return (
    <main className="shell welcome"><div className="page">
      <Logo size={56} />
      <H className="mt-7">Cairn is locked.</H>
      {other && <Aside className="c max-w-2xl" role="note">
        <p>{clash.here ? "This browser saved a change" : "An older Cairn, from before the lock, saved over your file"}{on}{clash.here ? ", after the lock was turned on in another one" : ""}. Your locked numbers are safe. Unlock to go on with them{clash.here ? "." : ", and delete the older Cairn so it doesn't happen again."}</p>
        {!swap ? <Acts className="!mt-3"><Btn small onClick={() => setSwap(true)}>I want what {theirs} saved</Btn></Acts> : <>
          <p className="mt-2">Save it as a backup first if you want both. Using it instead erases the locked numbers and turns the lock off.</p>
          <div className="mt-3 flex flex-wrap gap-2"><Btn small onClick={() => saveFile("cairn-other-save.json", JSON.stringify(other, null, 1))}>Save it as a backup</Btn><Btn small kind="danger" onClick={() => { useOther(other); onOpen(); }}>Use it and erase the locked numbers</Btn></div>
        </>}
      </Aside>}
      <form className="mt-8 w-full max-w-sm space-y-4" onSubmit={go}>
        <Password label="Password" value={pw} onChange={setPw} seen={seen} autoFocus />
        <Show seen={seen} set={setSeen} />
        <Acts className="!mt-5"><button className="btn btn-primary" disabled={!pw || busy}>{busy ? "Opening" : "Unlock"}</button></Acts>
        <Wrong text={wrong} />
      </form>
      <Rows className="!mt-2"><Fold label="I lost my password" open={lost > 0} onToggle={(open) => setLost((x) => (open ? x || 1 : 0))}>{lost > 0 && (
        <Aside className="c max-w-2xl">
          <p>A lost password can't be recovered, by you or by anyone else. {other ? `You can erase the locked numbers and go on with what ${theirs} saved${on}.` : "If you have a backup from before the lock, or one whose password you know, you can erase what's here and open that instead."}</p>
          <div className="mt-3 flex flex-wrap gap-2">{lost === 1 ? <Btn small onClick={() => setLost(2)}>{other ? "Erase the locked numbers" : "Erase and start over"}</Btn> : <><Btn small onClick={() => setLost(0)}>Keep it</Btn><Btn small kind="danger" onClick={() => { if (other) useOther(other); else eraseAll(); onOpen(); }}>{other ? "Yes, erase them" : "Erase the locked numbers"}</Btn></>}</div>
        </Aside>
      )}</Fold></Rows>
    </div></main>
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
    <form className="mt-6 space-y-4" onSubmit={go}>
      {current && <Password label="Current password" value={old} onChange={setOld} seen={seen} />}
      <div className="grid gap-3 sm:grid-cols-2"><Password label="New password" value={pw} onChange={setPw} seen={seen} fresh /><Password label="Type it again" value={two} onChange={setTwo} seen={seen} fresh /></div>
      <p className="d">At least {MIN} characters. Four or five random words are strong and easy to remember.</p>
      <Show seen={seen} set={setSeen} />
      <label className="tick d"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span><strong>A lost password can't be recovered.</strong> Without it these numbers are gone for good. I've put it somewhere safe.</span></label>
      <Wrong text={wrong} />
      <Acts className="!mt-5"><button className="btn btn-primary" disabled={busy || pw.length < MIN || !sure || (current && !old)}>{busy ? "Encrypting" : label}</button></Acts>
    </form>
  );
}

export function LockDialog({ close }) {
  const s = useStore(), [step, setStep] = useState(""), [pw, setPw] = useState(""), [wrong, setWrong] = useState(""), on = isLocked();
  const fold = (x) => ({ open: step === x, onToggle: (open) => { setStep((now) => (open ? x : now === x ? "" : now)); if (!open) { setPw(""); setWrong(""); } } });   // one open at a time
  const off = async (e) => { e.preventDefault(); if (!(await isRight(pw))) return setWrong("That password isn't right. The lock is still on."); await turnOff(); toast("The lock is off. Your numbers are saved without a password."); close(); };
  return (
    <Modal title="Password lock" onClose={close}>
      {!canLock() ? <P size="c">This browser can't encrypt on this page, so the lock isn't available here.</P> : s.isDemo ? <P size="c">You're looking at a made-up household. Go back to your own numbers and turn the lock on there.</P> : !s.onboarded ? <P size="c">Put your numbers in first.</P> : on ? <>
        <P size="c">The lock is on. Your numbers are encrypted {place()}. New backups need the same password.</P>
        <Boxes className="mt-5"><Cell label="Lock after"><Select label="Lock after" value={String(s.lockAfter ?? 15)} options={[["5", "5 minutes idle"], ["15", "15 minutes idle"], ["60", "1 hour idle"], ["0", "Only when closed"]]} onChange={(v) => edit((d) => { d.lockAfter = Number(v); }, null)} /></Cell></Boxes>
        <Acts><Btn kind={step ? undefined : "primary"} onClick={lockNow}>Lock now</Btn></Acts>
        <Rows>
          <Fold label="Change the password" {...fold("change")}>{step === "change" && <Choose current label="Change it" onDone={() => { toast("Password changed. Older backups still need the old one."); close(); }} />}</Fold>
          <Fold label="Turn it off" {...fold("off")}>{step === "off" && <form className="space-y-4" onSubmit={off}><Password label="Password" value={pw} onChange={setPw} autoFocus /><Wrong text={wrong} /><div className="acts !mt-0"><button className="btn btn-primary" disabled={!pw}>Turn it off</button><Btn onClick={() => setStep("")}>Keep it on</Btn></div></form>}</Fold>
        </Rows>
      </> : <>
        <P size="c">Cairn can encrypt your numbers, so {isDesktop() ? "someone who opens this PC's files" : "someone who opens this browser"} can't read them without your password. You'll type it each time Cairn opens.</P>
        <Choose label="Turn on the lock" onDone={() => { toast("The lock is on."); close(); }} />
      </>}
      <p className="d mt-7">It doesn't cover backups, printouts or spreadsheets saved before, traces a browser may keep in its own files for a while, or someone using Cairn while it's open.</p>
    </Modal>
  );
}

/* A backup saved with the lock on asks for the password it was saved with. */
export function OpenLocked({ sealed, close }) {
  const [pw, setPw] = useState(""), [wrong, setWrong] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); setBusy(true); setWrong(""); let state; try { state = await openSealed(sealed, pw); } catch { setBusy(false); return setWrong("That password didn't open it. It needs the one in use when the backup was saved."); } show({ sealed: null }); restoreFrom(state); };
  return <Modal title="This backup is locked" onClose={close}><form className="space-y-4" onSubmit={go}><Password label="The backup's password" value={pw} onChange={setPw} autoFocus /><Wrong text={wrong} /><Acts className="!mt-5"><button className="btn btn-primary" disabled={!pw || busy}>{busy ? "Opening" : "Open it"}</button></Acts></form></Modal>;
}
