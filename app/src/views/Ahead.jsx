/* The dates ahead (core/ahead.js): the next few on Overview, drawn as a trail, and all of them in a dialog. */
import { useEffect } from "react";
import { datesAhead, chapters } from "../core/ahead.js";
import { openModal } from "../core/ui.js";
import { Card, Link, Modal, cx } from "../ui/kit.jsx";

export function AheadCard({ s }) {
  const list = datesAhead(s), next = list.slice(0, 4);
  if (!next.length) return null;
  return (
    <Card title="Dates ahead" right={list.length > 1 && <Link onClick={() => openModal("ahead")}>{list.length > next.length ? `See all ${list.length}` : "Details"}</Link>}>
      <ol className={cx("trail", list.length > next.length && "trail-on")}>
        {next.map((x, i) => <li key={x.id} className={cx(i > 2 && "max-md:hidden")}><button type="button" aria-haspopup="dialog" onClick={() => openModal("ahead:" + x.id)} className="w-full text-left hover:text-accent"><span className="block text-xs text-muted">{x.when}</span><span className="block font-medium">{x.title}</span></button></li>)}
      </ol>
    </Card>
  );
}

export function AheadDialog({ s, at, close }) {
  const list = datesAhead(s);
  useEffect(() => { const el = at && document.getElementById("date-" + at); if (el) el.scrollIntoView({ block: "center" }); }, []);
  return (
    <Modal title="Dates ahead" onClose={close}>
      <p className="mb-4 text-[13px] text-muted">These come from your own numbers and today's rules, so they move when your numbers do. Cairn knows your age and not your birthday, so a date set by an age can be a year off.</p>
      {chapters(list).map((c) => (
        <section key={c.title} className="mb-5">
          <h3 className="mb-2 font-semibold">{c.title}</h3>
          <ol className="trail trail-down">
            {c.items.map((x) => <li key={x.id} id={"date-" + x.id}><div className={cx("rounded-lg", x.id === at && "bg-soft px-2.5 py-1.5")}><div className="text-xs text-muted">{x.when}</div><div className="font-medium">{x.title}</div><p className="text-[13px] text-muted">{x.detail}</p></div></li>)}
          </ol>
        </section>
      ))}
    </Modal>
  );
}
