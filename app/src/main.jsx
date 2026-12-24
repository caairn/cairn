import { createRoot } from "react-dom/client";
import App, { Boundary } from "./views/App.jsx";
import { Unlock } from "./views/Lock.jsx";
import { connect } from "./core/desktop.js";
import { sealedHere, watchIdle } from "./core/lock.js";
import { markVisit, watchYear } from "./core/store.js";
import { keepPricesFresh } from "./core/prices.js";

connect().then(() => {
  const root = createRoot(document.getElementById("root")), locked = sealedHere();
  const start = () => { markVisit(); watchYear(); root.render(<Boundary><App /></Boundary>); keepPricesFresh(); watchIdle(); };
  if (!locked) return start();
  document.documentElement.dataset.theme = locked.theme === "dark" || (locked.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
  root.render(<Boundary><Unlock onOpen={start} /></Boundary>);
});
