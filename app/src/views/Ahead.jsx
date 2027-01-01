/* The dates ahead (core/ahead.js), all of them. Overview shows the next two. */
import { useEffect } from "react";
import { datesAhead, chapters } from "../core/ahead.js";
import { Modal, T, cx } from "../ui/kit.jsx";

export function AheadDialog({ s, at, close }) {
  const list = datesAhead(s);
  useEffect(() => { const el = at && document.getElementById("date-" + at); if (el) el.scrollIntoView({ block: "center" }); }, []);
  return (
    <Modal title="Dates ahead" onClose={close}>
      {chapters(list).map((c) => (
        <section key={c.title} className="mt-6 first:mt-2">
          <h3 className="h3">{c.title}</h3>
          {c.items.map((x) => <p key={x.id} id={"date-" + x.id} className={cx("c !mt-3.5", x.id === at && "lit")}><strong>{x.when}. {x.title}.</strong> <span className="text-muted"><T>{x.detail}</T></span></p>)}
        </section>
      ))}
      <p className="d mt-6">From your numbers and today's rules. Cairn knows your age, not your birthday, so a date can be a year off.</p>
    </Modal>
  );
}
