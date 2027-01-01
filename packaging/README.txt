Cairn for Windows
=================

A private personal finance planner. It shows where your money stands, where it
is heading, and what to do next. Your data stays on this computer.

Start
-----
1. Unzip this folder anywhere, for example to Documents\Cairn.
2. Double-click Cairn.exe. Cairn opens in its own window.

The first time, Windows may show "Windows protected your PC", because Cairn.exe
isn't signed with a paid certificate yet. Click "More info", then "Run anyway".
If Windows blocks it with no "Run anyway" (Smart App Control), open
app\Cairn.html in Edge or Chrome instead. Everything works there except live
prices and saving to disk, and your data stays in that browser.

Cairn needs Windows 10 or 11. It opens in Microsoft Edge, which comes with
Windows (or in Chrome), and runs on the .NET Framework that comes with Windows.

Updating from an older version
------------------------------
Unzip this version to a new folder and open its Cairn.exe. If an older Cairn is
still running, the new one closes it and opens in its place; close any older
Cairn window that stays open. Your numbers aren't kept
in that folder, so they carry over. Then delete the old folder: an older
Cairn.exe can't see the moved numbers and would start empty.

Your data
---------
- Saved in the Cairn window's browser storage and in
  %LOCALAPPDATA%\CairnPlanner\state.json, with a .bak of the previous save.
- Menu > Backup and restore saves one backup file you can open anywhere.
- Menu > Password lock encrypts your numbers and new backups. A lost password
  can't be recovered. Delete any older Cairn once it's on: early versions
  can't open locked numbers, and start empty.
- Nothing leaves this computer unless you turn on Menu > Live prices. Then
  Cairn asks Yahoo Finance (or Nasdaq or Stooq) for delayed prices of the
  ticker symbols you hold, on your behalf. "Terms of use.txt" says what that
  means.

Not advice
----------
Cairn is free, educational software. Its figures are estimates for planning,
not investment, tax or legal advice, and it doesn't sell or recommend any
investment. "Sources and limits.txt" lists where the figures come from and
what Cairn simplifies. "Terms of use.txt" has the terms for using Cairn.

Files
-----
Cairn.exe              Starts Cairn
app\                   The app itself. Keep it next to Cairn.exe.
Sources and limits.txt Where the figures come from
Terms of use.txt       The terms for using Cairn, including live prices
License.txt            The MIT license for the code. The font has its own,
                       in app\.
