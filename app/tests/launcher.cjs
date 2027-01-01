/* Stands in for Cairn.exe in tests: serves the built page and answers the same calls as src/CairnLauncher.cs,
   with made-up prices and the save, the one before it and the locked copy, kept in memory. Nothing reaches the real price sites. */
const http = require("node:http"), fs = require("node:fs"), { join } = require("node:path");
const PAGE = join(__dirname, "../dist/Cairn.html");

exports.launch = (disk) => new Promise((ready) => {
  const app = { disk: disk || null, version: "23.0.0.0", asked: [], down: false, calls: [], prices: {} };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1"), json = (o, code = 200) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
    app.calls.push(req.method + " " + url.pathname);
    if (url.pathname === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return fs.createReadStream(PAGE).pipe(res); }
    const salt = (o) => (o && o.cairnLock ? o.salt : ""), ended = (id, o) => !!o && (o.pastLocks || []).includes(id), lock = salt(app.disk) || salt(app.locked);
    if (url.pathname === "/api/ping") return json({ ok: true, bridge: "cairn", version: "13", appVersion: app.version, folder: "CairnPlanner", lock });
    if (url.pathname === "/api/heartbeat") return json({ ok: true, appVersion: app.version, lock });
    if (url.pathname === "/api/bye") return json({ ok: true });
    if (url.pathname === "/api/state" && req.method === "GET") return app.disk ? json(app.disk) : json({ ok: false, error: "not_found" }, 404);
    if (url.pathname === "/api/state") { let body = ""; req.on("data", (d) => { body += d; }); return req.on("end", () => { if (app.full) return json({ ok: false }, 500);
      const next = JSON.parse(body), its = salt(next); if ([app.disk, app.locked].some((o) => (salt(o) && salt(o) !== its && !ended(salt(o), next)) || (its && ended(its, o)))) { app.refused = (app.refused || 0) + 1; return json({ ok: false, error: "lock_changed" }, 409); }
      app.bak = app.disk; app.disk = next; app.locked = its ? next : null; json({ ok: true }); }); }
    if (url.pathname === "/api/locked") return json(app.locked || { ok: false });
    if (url.pathname === "/api/quotes") {
      const list = url.searchParams.get("symbols").split(","); app.asked.push(list);
      const quotes = {}; if (!app.down) for (const s of list) if (app.prices[s]) quotes[s] = Object.assign({ symbol: s, name: s + " fund", type: "ETF", exchange: "Test", currency: "USD", source: "Yahoo Finance", marketTime: Math.floor(Date.now() / 1000) }, app.prices[s]);
      return json({ asOf: new Date().toISOString(), quotes });
    }
    json({ ok: false }, 404);
  });
  server.listen(0, "127.0.0.1", () => ready(Object.assign(app, { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
});
