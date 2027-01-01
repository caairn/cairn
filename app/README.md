# The app

One offline file: `npm ci`, `npm run build`, open `dist/Cairn.html`. React for the screens in `src/`, TypeScript for the math in `engine/`. The Windows launcher and releases are in [docs/DEVELOPING.md](../docs/DEVELOPING.md).

## Where to look

Read only the file you need. Don't open `data/` to change code, and don't open `dist/` at all.

| To change | Open |
| --- | --- |
| A page | `src/views/<Page>.jsx`: Overview, Plan, Accounts, Finder, Taxes, Investing, Retirement, Goals |
| The one next move on Overview | `Overview.jsx` draws it; the words, small steps and before-and-after come from `src/core/plan.js` |
| What's still blank after setup, and the next question Pebble would ask | `src/core/ask.js`; "Finish setting up" is `src/views/Unfinished.jsx` |
| What a headline figure opens when pressed | `src/core/explain.js`, one entry per figure |
| What changed since last time | `src/core/changes.js` |
| The monthly check-in: what's kept, the plan's line, ahead or behind, and why | `src/core/checkin.js`; drawn in `src/views/CheckIn.jsx`, with the chart in `src/ui/charts.jsx` |
| Filling the check-in from a file Fidelity or Schwab lets you download: which columns it reads, which account each one is | `src/core/positions.js`; drawn in `src/views/CheckIn.jsx` |
| Whether what you hold fits your risk level, together and one account at a time, where to change it, and which target-date year | `src/core/fit.js`; drawn in `src/views/Investing.jsx` |
| The move to a new tax year each January | `src/core/taxyear.js`; the yearly tables are in `engine/data.ts` |
| The dates ahead: payoffs, goals, and what changes at 50, 55, 59½, 65 and later | `src/core/ahead.js`; drawn in `src/views/Ahead.jsx` |
| The job offer comparison | `src/core/offer.js`, `src/views/Offer.jsx` |
| The password lock | `src/core/lock.js`, `src/views/Lock.jsx` |
| The form for a person's numbers, in setup and later: what each group asks, and which fields it's the only home of | `src/core/setup.js`; drawn in `src/views/Setup.jsx`. A page opens it with `editAnswer("cash")` in `src/core/ui.js`, which also lists the few inputs that live on a page |
| Dialogs, the demo, the frame around the pages | `src/views/` Modals, Demo, App |
| The paycheck helper in a Plan step | `src/views/Paycheck.jsx`; its sums are in `src/core/paycheck.js` |
| Pieces several pages share | `src/views/PlanParts.jsx` (employer plan, match, brokerage window), `src/views/Lists.jsx` (debts, holdings, goals) |
| Buttons, inputs, cards, charts | `src/ui/kit.jsx`, `src/ui/charts.jsx`, `src/style.css` |
| The icons, and which one a debt gets from its name | `src/ui/icons.jsx` |
| An input's label, limits, choices, or the words Pebble knows it by | `src/core/fields.js` (one line each) |
| The steps on Plan: order, small steps, what closes each one, which can be tried, the results shown before and after | `src/core/plan.js`; the ranking itself is `buildSixPagePlan` in `engine/engine.ts` |
| Changes being tried but not saved, on Plan, on Retirement or by Pebble | `src/core/trying.js` |
| Take-home pay, spare money, windfalls, Roth against pre-tax | `src/core/extras.js` |
| Where the money left over each month could go, for the step on Plan and for Pebble | `src/core/spare.js`; the step's inside is `src/views/Spare.jsx` |
| A year like 2008, now or the year someone stops working, for Retirement, Investing and Pebble | `src/core/crash.js`; the crash year itself is `crashAt` and `computeMonteCarlo` in `engine/engine.ts` |
| Where the investments head with Plan's steps done, on Overview | `src/core/heading.js`; drawn by `Paths` in `src/ui/charts.jsx` |
| The bars of what you own and owe: one piece for each account and debt, what it says and what it opens | `src/core/pieces.js`; drawn by `Pieces` in `src/ui/charts.jsx` |
| How much a plan at work or an IRA can really take for one person | `src/core/room.js` |
| When a brokerage window is recommended, and why | `src/core/window.js` |
| Saving, undo, backups | `src/core/store.js`; the save format is `normalizeState` in `engine/data.ts`, its shape is `State` in `engine/types.ts` |
| Saving to disk through `Cairn.exe` | `src/core/desktop.js` |
| Live prices | `src/core/prices.js`; the row on Accounts is `PriceLine` in `src/views/Lists.jsx`, the switch is `Prices` in `src/views/Modals.jsx` |
| Saves from the earlier single file | `src/core/import-v3.js` |
| What Pebble says about a topic | `src/pebble/answers.js`, one `topic(...)` each. More of them, one `on(...)` each: `money.js` (pay, debts, saving, homes), `everyday.js` (questions people ask out loud), `yours.js` (your plan and how Cairn works) |
| Events in someone's life, small talk, and sums with typed numbers | `src/pebble/life.js`, `talk.js`, `sums.js` |
| What Pebble says about an employer match | `src/pebble/match.js` |
| How Pebble reads numbers and changes from a sentence | `src/pebble/language.js` |
| The order Pebble tries things in, when it asks before saving, and what it suggests when it's lost | `src/pebble/brain.js` |
| Words Pebble can define | `src/pebble/glossary.js` |
| Pebble's faces, the bigger drawings and the marks on your messages | `src/ui/Mascot.jsx`, moves in `src/style.css` under `.peb` |
| Finding, reading and importing employer plans | `src/plans/` directory, match, csv |

The math is five files in `engine/` that add their functions to one object, `window.Cairn` (`C` in code). `engine/types.ts` lists every function and shape. The build strips the types and doesn't check them, so run `npm run check` after changing the math.

How the parts meet: state is one plain object that never changes in place. `store.js` replaces it, pages read it with `useStore()`, and `model(state)` in `src/core/engine.js` works out every result once per state. `patched(state, {...})` gives a copy to test a change on, which is how Plan and Pebble show "before and after". Both read what's being tried from `trying.js`, so a step switched on and a question to Pebble add up.

## Facts, each in its own file

| File | Holds | Source and date |
| --- | --- | --- |
| `engine/data.ts` | Federal limits and brackets, Medicare, college costs | At the top of the file |
| `engine/states.ts` | State income tax | At the top of the file |
| `engine/tdf.ts` | Target-date fund mixes | On every fund |
| `data/employer-matches.csv` | 119 large employers. `checked` names the document the match was read in and `source_url` links it. A row without `checked` shows no match and asks for it on Plan. `filing` is the plan's EIN and plan number, which ties it to its Labor Department filing | `docs/SOURCES.md` |
| `data/plan-directory.tsv.gz` | 55,633 plans from Labor Department filings, packed so nobody opens it by accident. Made by `tools/build-directory.py`; don't edit it | The year is on every row |

## Adding employer plans

No code changes for any of these.

- One: add a line to `data/employer-matches.csv`. `100@3+50@2` means 100% of the first 3% of pay, then 50% of the next 2%. `50@limit` means half of everything put in. `100@$6000+50@$11000` sets the steps in dollars. Only fill in what the source says; leave the rest blank.
- Where to read a match: every plan with 100 or more people attaches audited notes to its Form 5500. The PDF is at `https://efast2-filings-public.s3.amazonaws.com/prd/<yyyy>/<mm>/<dd>/<ACK_ID>.pdf`; the ACK_ID is in the F_5500 file, and its first 8 digits are the date.
- Many: paste rows with the same headings. The app's "Add many from a spreadsheet" reads the same columns, so a list can be tried there first.
- All of them, once a year: `python3 -I tools/build-directory.py F_5500_2025.zip F_5500_2024.zip F_SCH_H_2025.zip F_SCH_H_2024.zip`, with the files from the Labor Department's Form 5500 datasets page. It takes about 10 seconds. The list says whether a plan has a match and a brokerage window and what the employer put in per person, not the formula.

## Tests

`npm test` runs all of these. After a failure, rerun only that one.

- `npm run check`: the math's types, in strict mode.
- `tests/advice.mjs`: the first move for five households, the questions, breakdowns that add up, what changed, the dates ahead against the loan and growth formulas, a job offer worked by hand from the tax tables, and pensions, the pre-tax share and raises against plain sums.
- `tests/checkin.mjs`: monthly check-ins against sums worked by hand, and 28 households through 16 kinds of month whose parts have to add up.
- `tests/positions.mjs`: broker files, made up in `tests/files/`: what's read from each, where it goes, and that new holdings aren't called growth.
- `tests/fit.mjs`: accounts that have to add up to the whole for 27 households, cash and brokerage windows worked by hand, and the target-date year for every family at several ages and risk levels.
- `tests/spare.mjs`: the spare money step: every dollar has a place after tax in 27 households, costs and months worked by hand, what typing an amount does, what brings the step back, and Pebble giving the same split.
- `tests/pieces.mjs`: the bars of what you own and owe: a piece for each account and debt, adding up in 27 households, true to scale and wide enough to press.
- `tests/core.mjs`: match reading, CSV, search, old saves, undo, trying steps, the paycheck helper, and take-home pay adding up in every state.
- `tests/setup.mjs`: the form asks for everything a headline figure waits on, a blank stays unknown, and a brokerage balance is counted once.
- `tests/homes.mjs`: no field can be typed in two places, apart from the monthly check-in.
- `tests/math.mjs`: 27 households held to the results in `tests/math-expected.json`, to the dollar. When a rule or limit changes on purpose, check the differences it prints, then run it with `--update`.
- `tests/pebble.mjs`: every topic answers its own example question and every suggested question leads somewhere. `node tests/pebble.mjs "a phrase"` prints the reply. `tests/pebble-phrases.txt` lists what about 1,100 phrases should do. To add some, put `the phrase => ?` at the end, run it with `--update`, and read the difference before you keep it: a wrong `saves` is a wrong number in someone's plan.
- `tests/browser.cjs`: the built file in Chromium, with `tests/launcher.cjs` standing in for `Cairn.exe`. `node tests/browser.cjs - new demo` runs just those parts; give a folder instead of `-` for screenshots. It needs Playwright (`npm install --no-save playwright && npx playwright install chromium`).
- `tests/standards.cjs`: page length, sideways scroll, contrast, control names, touch targets, labeled boxes, the three shapes for what can be pressed, speed on a processor slowed four times, and no network use. The limits are at the top of the file.

`tests/saves/` has one save from each older version. Add one whenever the save format changes.
