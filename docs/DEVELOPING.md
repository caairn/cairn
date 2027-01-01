# Developing Cairn

Cairn is a private, local-first personal finance planner. `app/` builds into one offline HTML file. On Windows a small C# launcher, `Cairn.exe`, serves that file on 127.0.0.1, saves the person's data to disk and fetches delayed quotes when asked to. [app/README.md](../app/README.md) says which file to open for any change to the app.

## Rules that keep old saves loading

- The browser keeps the save under `cairn_save`, and `Cairn.exe` keeps it in `%LOCALAPPDATA%\CairnPlanner`. Both had other names at first. `app/engine/oldname.ts` moves the browser's copy: it copies everything, compares, and only then removes the old one. `DataDir` in `src/CairnLauncher.cs` renames the folder in one step once no other Cairn is running, so there's never a second copy, and keeps using the old folder if Windows won't let it. Those two are the only places in the app that know the old names.
- `schemaVersion` is 19. `checkins` holds the monthly check-ins, each with its balances and where the plan stood that day; those are kept as they were, so a later change to the plan never moves an old one. `fileAccounts` remembers where each account in a broker's file goes, by the name it has there. Account numbers are never saved, only the last digits a name may end in. `completedActions` holds `true` for a finished step, `"started"` for one that's under way, and `"closed"` for one the person closed for good. Saves from earlier versions load through `normalizeState`. `app/tests/saves/` holds one save from each older version; add one whenever the format changes.
- The page and `state.json` each carry `_updatedAt`, and the newer copy wins when a window opens. Windows open side by side follow each other the same way. In two different browsers, a page reads the file before each save and when it gets focus (`catchUp` in `desktop.js`). If the file is newer than what the page last saw, it takes those numbers and says so, and doesn't save over them.
- The launcher is C# 5 so the `csc.exe` inside Windows can still build it (`LangVersion` 5 in `Cairn.csproj` enforces this).
- Interface rules are in [DESIGN.md](DESIGN.md). Figures need a source ([SOURCES.md](SOURCES.md)). Cairn stays educational ([COMPLIANCE.md](COMPLIANCE.md)).

## The password lock

`app/src/core/lock.js` replaces the plain save when a lock is on, through `C.keep`, which `C.saveState` calls when it's set.

- The locked save is stored under `cairn_save_locked`, never under the plain key, so an older Cairn in the same browser finds no save instead of overwriting one it can't read. `cairn_save_locknow` only tells the other windows to lock.
- The key comes from the password (PBKDF2-SHA-256, 600,000 rounds) and encrypts with AES-GCM. Neither is written down. What stays readable: that it's a Cairn save, when it was saved, the color theme, and the salt and rounds.
- Turning it on proves the password opens the new copy, writes `state.json` twice so `.bak` is encrypted too, then removes every readable copy from the browser.
- `state.json` has no such protection: a Cairn from before the lock can't read it, starts fresh and saves over it, and over `.bak` next. So the launcher keeps a second copy of every locked save in `state.locked.json`. When `connect()` finds a readable save and a locked copy, `pastLocks` decides: every save lists the salts of locks that were turned off or replaced on purpose, on the outside of a locked one too. If the salt isn't there, the lock is still on, so the unlock screen offers the locked numbers and what was saved after them, and nothing is written until one is picked.
- Two browsers can have the same file open. `PUT /api/state` answers 409 to a save that would replace a lock without listing it in `pastLocks`, or that is under a lock the file lists as over, and the page loads again. `/api/heartbeat` names the lock on the disk, so a page usually notices when it gets focus, before anything is typed.
- Nothing is written before it's unlocked. Any new code that saves has to go through `C.saveState`.

## The launcher

`src/CairnLauncher.cs` answers these calls; `app/src/core/desktop.js` and `prices.js` make them.

| Call | Does |
| --- | --- |
| `/` | Serves `app\Cairn.html` from the folder next to `Cairn.exe` |
| `/api/state` | Reads and writes `state.json`, with the save before it kept as `.bak`; refuses other websites. With a lock on, both hold only the encrypted save |
| `/api/locked` | Reads the second copy of a locked save, `state.locked.json`; refuses other websites |
| `/api/quotes` | Delayed quotes for up to 40 symbols, from Yahoo Finance, then Nasdaq, then Stooq |
| `/api/ping`, `/api/heartbeat`, `/api/bye` | Who is serving the page, the name of the data folder, which password lock is on, and when the last window closed |
| `/api/quit` | How a newer `Cairn.exe` asks this one to step aside |

`/api/quote` and `/api/search` are left from an earlier app, which searched tickers online. The page no longer calls them.

## Build

- The app: `npm ci` and `npm run build` in `app/`. It writes `dist/Cairn.html`, and the terms and sources as text from `docs/TERMS.md` and `docs/SOURCES.md`.
- `Cairn.exe`: `dotnet build Cairn.csproj -c Release -o out` on any OS with the .NET SDK 8 or later (NuGet supplies the .NET Framework 4.8 reference assemblies), or `build.bat` on Windows without the SDK. The SDK build is deterministic: the same source and SDK give the same file.
- The download: `scripts/package.sh out/Cairn.exe dist/Cairn` puts `Cairn.exe`, the page and the text files in one folder.

`Cairn.exe` is unsigned, so Windows SmartScreen warns on first run (More info, Run anyway) and Smart App Control on Windows 11 blocks it outright. A signature fixes the block, and SmartScreen stops warning once the signed file builds reputation. Options: Azure Artifact Signing (about $9.99 a month, individuals in the US and Canada), an OV certificate (about $150 to $300 a year), or the Microsoft Store as an MSIX, which Microsoft signs.

## Testing

`npm test` in `app/` runs these; after a failure, rerun only that one.

- `npm run check`: the types in `app/engine/`, in strict mode.
- `tests/setup.mjs`: the form for a person's numbers: it asks for all the main figures need, a blank stays unknown, and a brokerage balance counts once.
- `tests/homes.mjs`: no number can be typed in two places, apart from the monthly check-in.
- `tests/advice.mjs`: the first move, the questions, when a Plan step closes, the breakdowns, what changed and the job offer.
- `tests/checkin.mjs`: the monthly check-in: the plan's line, what moved it, what to do, older saves and undo.
- `tests/positions.mjs`: reading a Fidelity or Schwab positions file and putting it in the check-in.
- `tests/fit.mjs`: what you hold against your risk level, together and one account at a time, and which target-date year.
- `tests/spare.mjs`: where the money left over each month could go: it adds up after tax, in order, with the projection it leads to.
- `tests/crash.mjs`: a year like 2008, now and the year someone stops, by hand and against a second simulation written for the test, and the line on Overview for Plan's steps.
- `tests/pieces.mjs`: the bars of what you own and owe, account by account: they add up, each says its own value, and each opens somewhere.
- `tests/core.mjs`: reading a match, spreadsheets, the plan search, old saves, undo.
- `tests/math.mjs`: 27 households through taxes, balances, the mix, the odds and the Plan ranking, held to `math-expected.json` to the dollar. `ENGINE=<folder> node tests/math.mjs` runs another copy of the engine against the same results.
- `tests/gains.mjs`: tax on interest, dividends, gains and losses, state by state, itemizing, and what fund fees, spare cash, a mortgage that outlasts work, withdrawals before 59½ and the death of one of a couple do to a plan, along with health premiums, the Saver's Credit and Match, marketplace help, stopping work early, money set aside for goals and care late in life, against examples worked by hand.
- `tests/pebble.mjs`: every topic answers its own example question, about 1,100 typed phrases land where `tests/pebble-phrases.txt` says, and no question changes a saved number.
- `tests/ways.mjs`: Pebble's other explanations: none repeats the page or an earlier one, every step and figure has one, what they say is true of households that are blank, retired, overspent or close to stopping, each goes with its own question, and the sums in the examples are right.
- `tests/browser.cjs`: the built file in Chromium, including saving, the password lock and live prices through a stand-in for `Cairn.exe`. No test reaches the real price sites.
- `tests/standards.cjs`: page length, empty space, contrast, names, touch targets, labeled boxes, the three shapes for what can be pressed, speed and no network use.

GitHub runs them all on every push (`tests.yml`). The real `Cairn.exe` has two more, for Linux with mono (Windows Forms included) and xvfb:

- `node tests/exetest.js <package folder>`: start-up, the window, saving, the password lock on disk, an old save, a second launch, path traversal, closing.
- `node tests/upgrade.js <package folder> <an older one>`: the new exe replaces a running older one, and the window left open moves to the new app with its numbers. It runs with a plain save and a locked one, and checks that the data folder moved whole.

Untested: a real phone, Safari and Firefox (everything above runs in Chromium), and a real file downloaded from Fidelity or Schwab (`positions.mjs` uses made-up ones).

On Windows, `windows.yml` starts the packaged `Cairn.exe` and checks that it serves the page, saves, refuses other websites and quits.

## A new tax year

On January 1 every save moves to the new year's federal tables by itself, if this copy of Cairn has them. The IRS publishes them in October and November, so before each New Year:

1. Add the year to `IRS_BY_YEAR` in `app/engine/data.ts`, and to the year types and `getActiveTaxYear` beside it. HSA limits come out in May, the Social Security wage base in October.
2. Put the sources in `docs/SOURCES.md`, and release it in December, since a copy without the new tables stays on the last year it has.
3. Update the state tables (`states.ts`) and the Medicare premium (`MEDICARE`) when their sources publish. Those two hold one year each and don't move by themselves.

## Releasing

1. Raise `<Version>` in `Cairn.csproj` (every release, so a newer `Cairn.exe` replaces a running older one). Keep the number off the README, the website and the release.
2. Push to `main`. Both workflows run.
3. In the Actions tab, run Windows build on `main` with "Publish a release" ticked. It replaces the one release, "Cairn for Windows" (tag `windows`) with `Cairn-Windows.zip`, which the website's Download buttons point to.

## Website

The site is a separate repository, `caairn/caairn.github.io`, served at https://caairn.github.io/cairn/. After a release:

1. If a filmed page changed, `node scripts/clips.js site/clips` (about 3 minutes, or name one, such as `plan`), then check the numbers in the descriptions in `site/index.html`. `node scripts/images.js` then makes the README's moving pictures and the link preview from those clips. To replace only the picture each clip opens on, add `--pictures`, which takes a few seconds.
2. `scripts/build-site.sh <out> <Cairn-Windows.zip from the release>`.
3. Copy the result over the site repository's root and its `cairn/` folder, which are kept the same, and push its `main`.

The web demo is the app itself, unchanged. Adding `#demo` to its address starts the guided tour.
