/* The inside of the spare money step on Plan: the split, a box on each line, and the projection with and without it.
   The boxes feed that step's own button, so nothing is saved until it's pressed. */
import { money } from "../core/engine.js";
import { typeAmount } from "../core/trying.js";
import { backdoorNote, inMonths, lineNote, spareBriefs, spell, waitNote } from "../core/spare.js";
import { Cell, Fig, Figs, Fold, N, NumberBox, P, Rows, T } from "../ui/kit.jsx";

const lower = (x) => (x.back >= 1 ? ` Your extra debt payment goes down by ${money(x.back)} a month too.` : "");
export const saySpare = (x, what) => (what === "open" ? "Back on your list." : what === "close" ? `Left as spare money.${lower(x)} This step comes back if there's more of it.` : what === "skip" ? `Moved to Not for me.${lower(x)}` : x.holds >= 1 ? "Set. It stays under way until your cash or goals catch up." : "Set. It's in your projection now.");

/* What the money goes to once these lines are done, since most of the gain comes from there. Three by name at most. */
const after = (x) => {
  const now = x.rows.filter((r) => r.cost >= 1).map((r) => r.id), all = [...x.next, ...(x.later ? x.later.rows.filter((r) => r.cost >= 1) : [])].filter((r) => !now.includes(r.id)).map((r) => (r.goal ? r.label : r.label.replace(/,.*| at 7%.*/, "").replace(/^Rest/, "the rest").replace(/^(Cash|Debt)$/, (w) => w.toLowerCase()).replace(/^Brokerage/, "a brokerage"))), names = [...new Set(all)];
  return names.length > 3 ? `Next: ${names[0]}, ${names[1]} and ${names.length - 2} more` : names.length ? `Next: ${names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]}` : "What happens as each one is done";
};

/* On top, what's left over and what using it adds. Then a box for each place it goes, with a few words under it, and anything to know before
   using it. The small steps, the paycheck and what comes later each wait in a row. */
export function Spare({ s, item, x, how, late }) {
  const { now, then, more } = x.projected, age = x.m.goal.retireAge, type = (id, most) => (v) => typeAmount(s, item, { caps: { [id]: v >= Math.floor(most) ? null : v } }), say = (r) => [lineNote(r, x), backdoorNote(r, x)].filter(Boolean).map((t) => t.replace(/\.?$/, ".")).join(" ");
  return <>
    <P className="worth"><T>{`${money(x.free)} a month is left after you spend and save. Your projection doesn't count it yet.`}</T></P>
    {Math.abs(more) >= 1 && <Figs><Fig label={`At ${age}, if you use it`} note="On an average path, in today's dollars"><N>{money(then)}</N></Fig><Fig label={`At ${age}, as it is now`}><strong>{money(now)}</strong></Fig></Figs>}
    <h2 className="h3">Each month, in the usual order</h2>
    <div className="lines">
      <div><div className="line max-w-2xl"><Cell className="cell-name" label="How much to use" unit={`of ${money(x.free)}`}><Box label="How much of it to use" value={x.total} max={x.free} onChange={(v) => typeAmount(s, item, { total: v >= Math.floor(x.room) && v <= Math.ceil(x.room) ? null : v })} /></Cell></div>{x.kept >= 1 && <p className="line-note">You left {money(x.kept)} of it alone last time.</p>}</div>
      {x.rows.map((r) => <div key={r.id}><div className="line max-w-2xl"><Cell className="cell-name" label={r.label} unit={r.puts - r.cost >= 1 && r.cost >= 0.5 && "from take-home pay"}><Box label={r.label} value={Math.max(0, r.shown)} max={r.most} onChange={type(r.id, r.most)} /></Cell></div>{say(r) && <p className="line-note"><T>{say(r)}</T></p>}</div>)}
      {x.left >= 1 && <p className="c"><strong>{money(x.left)}</strong> stays spare.</p>}
    </div>
    {x.next.filter((n) => n.left && n.short).map((n) => <p key={n.id} className="c"><T>{`${n.label} won't be fully saved by ${inMonths(n.left)}. The lines above come first.`}</T></p>)}
    {spareBriefs(x).map((t) => <P key={t} size="c"><T>{t}</T></P>)}
    {late}
    {(how || x.next.length > 0 || x.later) && <Rows>{how}{(x.next.length > 0 || x.later) && <Fold label={after(x)}>{x.next.length > 0 && <ul className="sums">{x.next.map((n) => <li key={n.id}><strong>{n.to ? spell(n.to - n.from) : "Then"}</strong> <span>{n.label}{waitNote(n) && <small>{waitNote(n)}</small>}</span></li>)}</ul>}{x.later && <><h2 className="h3">Each month from about {inMonths(x.later.from)}</h2><ul className="sums">{x.later.rows.filter((r) => r.cost >= 1).map((r) => <li key={r.label}><strong>{money(r.cost)}</strong> <span>{r.label}</span></li>)}</ul></>}</Fold>}</Rows>}
  </>;
}
const Box = ({ label, value, max, onChange }) => <NumberBox live label={`${label}, dollars a month`} value={Math.round(value)} max={Math.max(0, Math.ceil(max))} onChange={(v) => onChange(Math.max(0, v))} />;
