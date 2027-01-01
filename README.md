<p align="center">
  <img src="site/img/mark.svg" width="72" height="72" alt="">
</p>

<h1 align="center">Cairn</h1>

<p align="center"><strong>A clear plan from your own numbers.</strong><br>
A free, private personal finance planner for Windows.</p>

<p align="center">
  <a href="https://caairn.github.io/cairn/app/">Try it in your browser</a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://github.com/caairn/cairn/releases/latest">Download for Windows</a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://caairn.github.io/cairn/">Website</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="site/clips/next-wide.webp">
    <img src="docs/clips/next.webp" alt="Cairn's first page with a made-up household. It shows a net worth of $261,016, with a gray line for where the investments are heading and a green one for the same with the steps done. The next step is raising the 401(k) from 4% to 6%, so the employer adds $1,280 a year. One button shows how, and once it's set, paying off the rewards card is the next step.">
  </picture>
</p>

Type in your pay, savings and debts, and Cairn ranks the steps you could take next, with an estimate of what each one could be worth. What you type stays on your computer.

## Try a step before you do it

Cairn opens on one step and what it could be worth. One press shows how to do it and what it would do to your retirement odds, your tax and your take-home pay. Beside it is your net worth, with a chart of where your investments are heading and where the steps could take them. Press a headline number to see where it came from. On Accounts, every account and debt has its own piece of a bar. Point at one to see its name and value, or press it to open that account.

The Plan page lists the rest, sized to what you have left each month. Each one says why it's there and how to do it, down to the percent to enter on your payroll site. Open a step and try it to see its effect. Nothing is saved until you say so. When you come back later, Cairn shows what moved since your last visit and how much of that came from each change you made.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="site/clips/plan-wide.webp">
    <img src="docs/clips/plan.webp" width="620" alt="The Plan page. The first step is opened and tried before it's done, and the odds that the money lasts go from 67% to 73%.">
  </picture>
</p>

## Look up what your employer adds

You can search about 55,000 401(k) and 403(b) plans from the Labor Department's public filings. For 106 large employers Cairn already has the match, read from a document that states it, with a link so you can check. For any other plan, paste what HR sent you and Cairn reads the match from that.

## See when you could retire

Drag your retirement age and the odds move with it. Cairn runs your numbers through 600 simulated markets and counts how often the money lasts. It includes Social Security for one or two people, the cost of health cover before 65 with the marketplace help you'd get, a mortgage that outlasts your job, fund fees and the tax on what you take out. Couples also see how the one who's left would do. You can also see what a year like 2008 would do, today or right when you stop. These projections are hypothetical.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="site/clips/retirement-wide.webp">
    <img src="docs/clips/retirement.webp" alt="The Retirement page. Dragging the retirement age from 58 to 62 raises the odds that the money lasts to 95 from 67 to 91 in 100. A crash like 2008 in the year they stop brings that down to 81.">
  </picture>
</p>

## Weigh a job offer

Cairn puts an offer beside today's job after tax, counting the match, health premiums and one-time money. It also works out the salary where the two come out even.

## Check your taxes and investments

Federal income tax for 2026 and 2027 comes from the IRS tables, with Social Security, Medicare and state income tax for all 50 states and DC. Long-term gains and qualified dividends get their own lower rates, and Cairn shows what selling an investment would cost if you've held it a year or less, or longer. It itemizes for you when that beats the standard deduction. It compares Roth with pre-tax saving, finds how much you have room to convert, and shows what moving to another state would change.

The Investing page checks whether your accounts fit your risk level, together and one at a time, and adds up what your fund fees cost by retirement. If your plan has a brokerage window, such as Schwab PCRA, it works out whether opening it would pay off.

## Ask Pebble

Pebble is the helper built into the app. It answers from the numbers you typed in and can try a change without saving it. It works offline from a fixed set of rules.

## Your numbers stay on your computer

You type them in yourself, so there's no bank to connect and no account to create. Cairn saves them on your PC in `%LOCALAPPDATA%\CairnPlanner\state.json`, with a backup copy beside it, and you can export a backup file at any time.

Cairn works offline. It goes online only if you turn on live prices in the menu, and then it sends the ticker symbols you hold to Yahoo Finance, with Nasdaq and Stooq as backups. It sends nothing else. The [terms of use](docs/TERMS.md) say more about prices.

You can also turn on a password lock, which encrypts everything Cairn saves and any new backups. A lost password can't be recovered.

## Get Cairn

The [browser version](https://caairn.github.io/cairn/app/) is the same app, with a sample household to look around in and a [guided tour](https://caairn.github.io/cairn/app/#demo). What you enter stays in that browser. Live prices and saving to a file need the Windows app.

For Windows 10 or 11, download `Cairn-Windows.zip` from [Releases](https://github.com/caairn/cairn/releases/latest), unzip it anywhere and open `Cairn.exe`. Windows may warn you the first time because the app isn't signed yet. Choose More info, then Run anyway. If Smart App Control blocks it, open `app\Cairn.html` in Edge or Chrome instead.

Cairn is untested on a real phone, in Safari and in Firefox. The tests run in Chromium, at phone and desktop sizes. The monthly check-in can fill in balances from a file you download from Fidelity or Schwab, and that is untested with a real file from either one, so check what it fills in.

## Read the code

The screens are React and the math is TypeScript. esbuild and Tailwind turn `app/` into one HTML file with the code, plan data and font inside it, which opens in about a tenth of a second with no network. On Windows, a 50 KB C# program called `Cairn.exe` serves that file on 127.0.0.1, saves your numbers to disk and fetches delayed prices.

The math lives apart from the screens, in strict TypeScript. Every push compares 27 test households with known results to the dollar. The federal income tax was also checked against [Tax-Calculator](https://github.com/PSLmodels/Tax-Calculator), an open-source tax model, for 4,000 made-up households. 94% came out within $5. The rest were within $200, apart from the few who owe the alternative minimum tax, which Cairn leaves out. [Sources and limits](docs/SOURCES.md#checks) says where they differ.

The retirement odds come from 600 seeded Monte Carlo runs that follow a glide path. They were checked against U.S. market history from 1871 to 2025, using Shiller's data. A 4% withdrawal over 30 years, with half in stocks and half in bonds, lasted in 95.2% of historical periods and 95.8% of Cairn's simulated markets.

A Python script turns the Labor Department's yearly Form 5500 files into a 1 MB search index in about ten seconds. Adding an employer's match takes one line in a spreadsheet, with a link to the document it came from.

`Cairn.exe` is about 1,300 lines of C# 5, so the compiler that ships inside Windows can build it. The .NET SDK can build it too, and that build is deterministic. The program saves with atomic writes, refuses requests from other websites, and closes when its window does.

In the tests, Playwright takes a new person through setup, opens every page at desktop and phone width in light and dark, loads saves from older versions and plays the guided tour. GitHub Actions builds `Cairn.exe` on Windows with both compilers and runs it.

Start with the code map in [app/README.md](app/README.md). Every figure Cairn uses has a source in [docs/SOURCES.md](docs/SOURCES.md), and the rules for how it looks and reads are in [docs/DESIGN.md](docs/DESIGN.md).

- `app/` is the app, with screens in `src/`, the math in `engine/`, plan data in `data/` and tests in `tests/`.
- `src/` and `assets/` are the Windows launcher and its icon. `Cairn.csproj` builds it with the .NET SDK, and `build.bat` with the compiler inside Windows.
- `tests/` runs the finished `Cairn.exe`.
- `site/` is the website and its clips.
- `scripts/` and `packaging/` make the download, the website and the clips.
- `docs/` has the developer guide, sources, terms and compliance notes.

## Build it yourself

```text
cd app && npm ci && npm run build               # app/dist/Cairn.html; open it in any browser
npm test                                        # types, the math, advice, Pebble and the pages
cd ..
dotnet build Cairn.csproj -c Release -o out     # Cairn.exe, on any OS with the .NET SDK 8 or later
scripts/package.sh out/Cairn.exe dist/Cairn     # the folder people download
```

[docs/DEVELOPING.md](docs/DEVELOPING.md) covers testing the launcher, releasing and publishing the website.

## About Cairn

Cairn grew out of preparing financial plans for clients. It follows the same steps, from gathering the numbers to ranking what to do next, in free software anyone can run privately.

Cairn is free, educational software. Its figures are estimates for planning, not investment, tax or legal advice. Cairn is not a registered investment adviser, and it doesn't sell or recommend any investment. Tickers appear only to value what you hold and in labeled sample data. Projections are hypothetical, don't reflect actual investment results and aren't guarantees of future results. See the [terms of use](docs/TERMS.md) and [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## License

Cairn's code is under the [MIT license](LICENSE). Anyone can use, copy, change and share it, including in something they sell, as long as the copyright notice and license text stay with it. It comes with no warranty.

Third-party parts keep their own licenses. The font, Hanken Grotesk, is under the [SIL Open Font License](app/fonts/OFL.txt), and React is under MIT. The names of employers, plans and funds belong to their owners.
