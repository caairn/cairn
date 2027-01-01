/* Builds dist/Cairn.html: one file, no network needed. JS and CSS are compiled and inlined, the font too.
   Also dist/Terms of use.txt and dist/Sources and limits.txt. Plan data (data/*) goes in separately from the code, so adding plans never touches a source file. */
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const at = (...p) => join(here, ...p);
mkdirSync(at("dist"), { recursive: true });

const js = await build({
  entryPoints: [at("src/main.jsx")],
  bundle: true, minify: true, write: false, format: "iife", target: ["es2020"], loader: { ".md": "text" },
  jsx: "automatic", charset: "utf8", legalComments: "eof",
  define: { "process.env.NODE_ENV": '"production"' },
});

const tw = join(dirname(createRequire(import.meta.url).resolve("tailwindcss/package.json")), "lib/cli.js");
execFileSync(process.execPath, [tw, "-c", at("tailwind.config.cjs"), "-i", at("src/style.css"), "-o", at("dist/style.css"), "--minify"], { cwd: here, stdio: ["ignore", "ignore", "pipe"] });

// Inside <script> or <style>, a literal "</" would end the element early.
const safe = (s) => s.replace(/<\/(script|style)/gi, "<\\/$1");
const font = readFileSync(at("fonts/HankenGrotesk.woff2")).toString("base64");

const html = readFileSync(at("src/index.html"), "utf8")
  .replace("/*FONT*/", () => `@font-face{font-family:"Hanken Grotesk";src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900;font-display:block}`)
  .replace("/*CSS*/", () => safe(readFileSync(at("dist/style.css"), "utf8")))
  .replace("<!--MATCHES-->", () => readFileSync(at("data/employer-matches.csv"), "utf8").replace(/</g, ""))
  .replace("<!--DIRECTORY-->", () => readFileSync(at("data/plan-directory.tsv.gz")).toString("base64"))
  .replace("/*JS*/", () => safe(js.outputFiles[0].text));
writeFileSync(at("dist/Cairn.html"), html);

/* The same two documents as plain text, for the Windows download and the website. */
const wrap = (line, indent) => line.split(" ").reduce((rows, word) => { const last = rows.length - 1; if ((rows[last] + " " + word).length > 78) rows.push(indent + word); else rows[last] += (rows[last] ? " " : "") + word; return rows; }, [""]).join("\n");
const plain = (md) => md.replace(/[*`]/g, "").split("\n").map((x) => { const h = /^(#+) (.*)/.exec(x); return h ? h[2] + "\n" + (h[1] === "#" ? "=" : "-").repeat(h[2].length) : wrap(x, x.startsWith("- ") ? "  " : ""); }).join("\n").replace(/(-{3,})\n\n/g, "$1\n");
for (const [from, to] of [["TERMS", "Terms of use"], ["SOURCES", "Sources and limits"]]) writeFileSync(at(`dist/${to}.txt`), plain(readFileSync(at(`../docs/${from}.md`), "utf8")).replace(/\n/g, "\r\n"));
console.log(`dist/Cairn.html ${(html.length / 1024).toFixed(0)} KB (code ${(js.outputFiles[0].text.length / 1024).toFixed(0)} KB)`);
