# Cairn design guide

This covers the app in `app/` and the website in `site/`. Read it before changing anything people see.

A cairn is a stack of stones that hikers leave to mark a trail. Cairn does the same for money: it marks the next step. When a design choice is open, pick the one that makes the next step easier to find and easier to take. The stones give Cairn its shapes and colors.

The people using it are mostly doing this for the first time. Assume they know their salary and their rent, and don't know what an expense ratio is.

## Writing

Write the way you'd explain it to a friend at a kitchen table. Say what the person can do and what they'll get, with the number.

- Headings are something a person would do or ask. "Weigh a job offer." "Can you retire at 58?"
- One idea to a sentence. If a sentence needs a colon or a semicolon to hold together, make it two.
- Use the everyday word first and the official one second. "The most your employer will add, called the match."
- Buttons name what happens. "Add holding", "Turn on live prices".
- Sentence case everywhere, with no all caps, emoji, em dashes or arrows.
- An empty page says what to do next. An error says what went wrong and how to fix it.
- Call an estimate an estimate once, next to the number.
- In the app, use as few words as you can. A label and a number come first, and a sentence is there only when the number can't be understood without it. Anything longer goes behind a word that opens it.

These habits make writing sound like it came from a machine. Take them out wherever you see them.

- A heading with a tag after a comma, like "Your next steps, in order" or "What changed, and why". Write "Your next steps".
- Headings that start with "How it's" or "Why it".
- Saying what something isn't in order to say what it is, like "a plan, not a guess".
- Lists of no's, like "No account, no bank login, no tracking". Say the one that matters, in a full sentence.
- Three of everything. Use two or four if that's how many there are.
- A short punchy line at the end of a paragraph to sum it up.
- Praise for Cairn, like "tiny", "careful", "real" or "honest".
- "Unlock", "journey", "seamless", "supercharge", "effortless".

Some rewrites:

- "Every number, explained" becomes "Press a number to see where it came from."
- "No bank login. You type your numbers; nothing is linked." becomes "You type in your own numbers, so there's no bank to connect."
- "It isn't an AI model" becomes "Pebble answers from a fixed set of rules."
- "Do it, tick it off, and every page updates." becomes "Finish a step and your other pages update."

## Color

Names are in `app/src/style.css` and `site/index.html`. Use the names in code.

In the app, the page is a pale gray, or near black in dark mode, and white means it can be pressed or typed in. What's only there to read sits straight on the gray. That goes for a button, a box, a row, a figure that opens its working and the picked tab, and nothing else is white. In dark mode a lighter gray does the same job. What opens over a page, such as a figure's working or a chart's label, follows the page: white with a soft shadow by day, and a gray lighter than the tiles in dark mode. Nothing dark opens on a light page, and nothing white on a dark one.

There is one green. It fills the main button and the bars, draws the line on a chart, and marks a gain, a link and the edge of the box being typed in. Red is for what's owed, a shortfall or a delete, and orange for something that needs attention. Always pair the color with a word or a sign. Charts use `--s1` to `--s5` in that order. The logo keeps its stone colors.

The website is where color gets loud. Each feature has its own stone, and its section is filled with that color from edge to edge.

- Pine `#1F4F40`, for the plan and for downloading
- Slate `#2B4C70`, for the 401(k) finder
- Clay `#8F4019`, for retirement
- Plum `#5E3A66`, for job offers and moving
- Moss `#55601F`, for Pebble

White text reads at 4.5 to 1 or better on all five. If the app ever gives a page its own color, use the same stone for the same feature.

## Type

Hanken Grotesk everywhere, built into the app and served with the site, with figures that line up. In the app, each page has one large number at most, and it's the only thin type there is: 50 to 68 pixels at weight 300. Figures come next at about 25 pixels, then what's in a box. Labels and notes are the smallest, never under 13 pixels. On the website, headings are big and heavy, and paragraphs are 18 pixels or more.

## Layout

- Start from what the page is for and draw that. Don't start from a grid of cards.
- One thing on the page is clearly the biggest, and there is one main button.
- No tables, and no rows with a label on one side and its number on the other.
- A number's name comes before it, on the line above. The name is a few plain words, such as "Left over each month".
- Neighboring sections shouldn't have the same shape. If two in a row look alike, change one.
- Group with space and headings first. Add a box only if that isn't enough.

### Pages in the app

Every page starts the same way, so finding your way around one is finding it around all of them: the page's name, one line in gray, and the number the page is about, large and thin. Beside it on a wide window, or under it on a narrow one, comes one picture, then a few figures, then boxes for what the person can change.

All eight pages are tabs across the top, and they're always in view. On a wide window they share the line with the name and the tools. When there's less room they take a line of their own, and on a phone they sit four across in two lines with shorter names. The name and the tools scroll away on a phone, and the tabs stay. No page is ever behind the menu, which holds settings and windows.

A page uses the width it has, so there's less to scroll. On a computer the title and its line share a line, the large number has what it's made of beside it (`Opens` in `kit.jsx`), and short groups of boxes sit in pairs (`.two`). Plan has the first step on the left and the ones after it on the right. Retirement has its chart on the left and its sliders on the right, so what a slider does is in sight while it moves. A page is up to 1,240 pixels wide, and sentences stop well before that. In a window 1,280 by 650, no page is taller than 1.7 windows. One that's over 1.5 can't leave the right side empty for more than 45% of its height.

Boxes look like one set. They all have the same corner (`--box`), their words start as far in from the edge (`--in`), and the edge is part of the box, so a box lines up with what's over and under it. Where a page has two sides, both start level, by the top of the letters or of the box. On Overview they end level too, because the chart takes the height that's left. Overview and Retirement have three columns all the way down: the left side takes two and the right side the third, so the next step, Coming up and Retirement's sliders stand exactly over the last figure and the last row. With two or four figures, the first of each pair is as wide as the left side. Retirement's fourth goes over its third, in the space under the sliders, so the page stays short.

- Everything typed or picked is in a box with a short name at the top and its unit at the side. The whole box can be pressed. Related boxes sit together in a row, and take the full width on a phone.
- A box to type in has a dark edge. On a page, a box with the person's number has a small pencil, and opens the form at that box. A box that goes to another page has an arrow in its place.
- A figure Cairn worked out opens its working when it's on a white tile with a small arrow. All of the tile can be pressed. A figure with nothing behind it has no tile.
- Something with several boxes of its own, such as a debt or a goal, is one box that says the sum of it. "$1,200 saved, $250 a month to Jul 2027". Pressing it opens its boxes where they live. A goal's are on that page, so they open right under it, one goal at a time, and pressing it again shuts them. A debt's are in "Your numbers", like the rest of what someone owns and owes, so the form opens there. Anything wrong with it, such as a date that has passed, shows while it's shut.
- A short note under a box says only what the name can't, such as a yearly limit.
- More about a box shows under its group while the cursor is in it (`foot` on `Boxes`). Something people get wrong without it, such as whether growth is before fees, shows there all the time.
- A label has to be true by itself. Before a sentence becomes one, check what the number counts and leaves out, and keep what it leaves out in the note.
- A sum lists every part, so it reaches its total. What counts against it has a minus sign.
- Things someone adds, such as a debt or an old account, open their boxes only once "Add" is pressed.
- Labels and buttons use "you" and "your".
- Anything a page doesn't need up front is a row under "Also here", and opens in the page's place with the way back on top. With room for it, those rows sit three across.
- One large picture to a page at most. A line can't stand alone: its name is over it, its start and end are under it, and a sentence says where it gets to. Pointing at it reads any point.

Overview's picture answers what doing the steps on Plan is worth. A gray line is where the investments head as things are, a green one is the same with the steps done, and the gap between them is filled. What's enough to stop on is a dotted line with its amount, and a dot marks the year the green line gets there. One sentence under it says what the steps add and what that does to the odds, and that every spare dollar until then is in it when it is. The line follows Plan's own steps in Plan's order, spare money included. It leaves out the ones the budget can't cover, or all that cost anything while someone's spending is blank, and then it says so. Doing a step never takes its gain off the picture: money set to go to a debt first is still followed to where it goes after. When no step moves it, or the person has retired, the lines are a middle and a poor market instead, and for someone retired they run to the end of the plan. The next step sits beside the large number, and right under it on a phone, before the picture.

A chart's scale fits the plan. The best markets can dwarf everything else, so they run off the top, and the line under the chart says so. The age by which 1 in 10 run out has a red dot and its words. No line runs through a chart's words and no two sit on each other, for anyone's numbers: when there's no clear spot, the words move to the top of the chart or into the line under it.

A crash someone picks counts everywhere on the page: the odds, the chart, every suggestion, what's safe to spend and whether there's room. Each account falls by the same share. Pebble, Investing and Retirement get it from the same place, so they never disagree. Bonds and cash gained in 2008, so someone who holds little else reads "higher", never a fall.

On Accounts, what someone owns and owes is drawn as two bars on one scale, starting at the same point, so their lengths compare. There's a piece for each account and each debt.

- Pointing at a piece, or tabbing to it, says what it is and how much is in it, in a sentence that points at that piece and stays off the page's large number. A press opens that account where it's written out, and lights it up.
- Every piece is at least 24 pixels wide, so it can be pressed. When that would make small ones look much bigger than they are, the smallest share one piece that names them.
- When the names don't all fit on a bar's pieces, they go in one line over the bar, never in a narrow column beside it.
- Shades go by kind of account. The words carry the meaning, so nobody has to tell two greens apart.

### Icons

There's an icon over each tab's name, before the name on Accounts' boxes for what someone has and owes, and on "Ask Pebble". Nothing else has one. A figure, a row and a numbered step say enough in words, and a goal has a name of the person's own, so Cairn can't know what to draw.

- An icon is a thin line and one solid stone (the car has two, its headlights), both in the color of the words it's with, by day and in dark mode.
- The name is always beside or under it. An icon never stands in for a word, and a screen reader skips it.
- An account of one kind has the same icon wherever it's listed. A debt's icon goes by its name, and a name Cairn doesn't know gets a plain bill.
- Where room is short the names stand alone: on the tabs in a window under 480 pixels tall, such as a phone on its side, and on boxes in one under 336 wide.
- They're drawn for Cairn on a 20 by 20 grid, in `app/src/ui/icons.jsx`. A new one keeps to one line and one stone.

### What can be pressed

If it's white, it can be pressed or typed in, and if it can be pressed, it's white. The main button is the exception, filled with green so it's found first. Something to press also has one of three shapes, so nobody has to guess what's a control, and a page never ends in a pile of green words.

- A button does the thing the page or step is for. One is filled. One more can sit beside it, in white, for the other likely answer. Never three. On a phone they share the width.
- A row is for everything else: one to a line, in a white list with a thin line between, dark words and a small mark at the end. The mark points right when the row does something or goes somewhere, and down when it unfolds there. A row that unfolds closes the same way.
- A link is a few underlined words inside a sentence that's about them. "You own $220,000. Add a debt if you have one." It never stands alone and never sits beside a button.

A few small parts keep one look each everywhere: the tabs and tools in the header, the way back with its mark pointing left, "Add" with a dashed edge, the cross that takes something away or closes it, and choices side by side in a darker strip, where the picked one is raised. An "Add" goes under what it adds to, not beside a button. If something new fits none of these, change what it says until it does. Don't add a fourth shape.

After a press, what comes next takes the main button's place, so a message at the bottom of a phone doesn't cover it. When a step or a window has more than two things to press, ask which ones are needed at all before making rows of them. Steps already done, or put aside, fold into one row that counts them.

Too much to press at once is as tiring as too much to read. Show the few things most people came for, and put the rest behind one row that names what's in it, such as "Stock, signing bonus, health premiums and costs". A row never hides something that's wrong, due or already in use: a slider someone is trying shows, and paperwork shows when it's all that's left. A warning about a box in a shut row has a link that opens the row and goes to the box. What opens has to be in sight, so the page moves if it isn't, and the cursor never ends up on something that's gone. Boxes for adding something open when "Add" is pressed. A page doesn't link to another page the tabs already open unless it's the next thing to do.

## Movement

Movement shows what changed and where it went. A number that changes counts to its new value, a bar slides, a finished step settles into place like a stone. Keep it under half a second, start it from something the person did, and never make them wait for it. Nothing that's being read should move by itself.

In the app, a page comes in while the mark behind the picked tab slides over, its line and bars are drawn from the left, a window grows out of what opened it and fades when it closes, and a row unfolds. They're together under "Movement" in `style.css`, and a new part uses one of them.

Everything still works with reduced motion on, where changes are instant.

## App rules

These are settled. Raise it before changing one.

1. Plan is the only to-do list. A step closes when the numbers show it's done, or with a button if Cairn can't see it, like paperwork. The only boxes to tick are the small steps inside one that's open.
2. Overview opens with one next step, its value and its button, all visible without scrolling. Every page, Pebble and the printout read that step from `checklist(state).first` in `core/plan.js`.
3. Each number is typed in one place. Anything setup asks for, lists included, lives in the setup form, and pressing the number anywhere opens the form at that box over the page you're on. The few inputs setup doesn't ask for live on the page they affect. The monthly check-in is the one exception, since it records balances on a date. `tests/homes.mjs` fails if a second place appears.
4. Never fill in a number for someone. A result waits for what it needs, and anything assumed is stated beside it. An empty box is different from a typed 0.
5. A click never moves the page by surprise. A button that opens another page says which one.
6. Trying a change saves nothing until "Keep this", which reads the same everywhere. What's being tried is one row that names it, with the odds under it, and a press lists each change and what else moves, always counted from the saved plan. Today's number stays beside the new one until then, and any saved change can be undone. A box is different: Enter, Tab or clicking away saves it. If something typed can't be saved, the form stays put once and says why. An Undo goes away once something else has changed, so it only takes back the change it's about. Where a change could mean two things, ask once, on the page, with both answers spelled out, and until then keep what they typed. A listed holding changed by hand is one: "Is your brokerage total still $100,000?" Don't ask when only one answer makes sense. Nothing with a number in it goes off a list without a word and an Undo. On a phone, what's being tried is one short row at the bottom, so the large number and its chart fit between the tabs and it.
7. Ask up front. Setup covers what the main figures need in about 20 questions, each one answerable from memory or a pay stub, and the rest waits under More details. A blank stays unknown, and one "Finish setting up" button leads back to it. The sample household never shows that button, and neither does someone who has entered nothing: they get "Set up with my numbers". Pages don't grow questions of their own.
8. Every headline number opens the sum behind it, and the parts add up.
9. One view for everyone. There is no simple or advanced mode.
10. Use the usual format for things people already know, such as asking for a match as a percent and a limit.
11. A step with real downsides lists them. Opening a brokerage window is the one step with a tag beside its name, which says how well it fits. They're named in the step, and Investing says more about each.
12. An opened step says why in a line or two, then what to do. The longer reason and the math wait behind "Why, and the math". Anything that decides whether the step fits someone, such as an income limit or a tax, stays in sight. Its main button comes next with at most one beside it, then rows for the rest, always in the same order: the reason and the math, another answer, "Not for me". Where the boxes above the button already say what to do, the small steps and what changes on a paycheck fold into a row above it.
13. Whatever can be pressed is a button, a row or a link, as described under "What can be pressed".
14. White is kept for what can be pressed or typed in.
15. All eight tabs are in view at every width, wherever the page is scrolled to.
16. Icons have one color and a name beside or under them, and keep to the three places named under "Icons".

17. The first time someone gets in, five short prompts show them around: the next step, a number that opens, a box to change, a slider to try and Pebble. One shows at a time, with a ring around the part it's about. Skip, Escape or going somewhere else ends it, it never starts by itself twice, and "Show me around" in the menu brings it back. It never presses or changes anything of theirs.
18. Investing keeps the risk check beside the risk level, and its top line says whether everything together is bolder than, calmer than or close to that level. Someone who hasn't said what their accounts hold is asked, and gets no verdict until they do.
19. Accounts says where the numbers are saved, with a row that opens Backup and restore. The sample household doesn't get one.
20. A limit reads the same everywhere. Where the yearly 401(k) limit is what stops someone, the finder, the slider and Pebble all give the share of pay that reaches it, rounded the same way (`limitPct` in `core/room.js`).

Build pages from `app/src/ui/kit.jsx` and `charts.jsx`. `Top` is a page's name and its line, and `Key` its large number, with `tools` for a choice that changes what's drawn below. `H` is the title of a part that takes the page's place, and `P` a sentence, in sizes `a` to `d`. `N` is a number. `Figs` holds the figures, one `Fig` each, and a `Fig` turns into a white tile by itself when its `N` opens something. An input is one line in `app/src/core/fields.js`, with its name in `short` and its unit in `unit`, and `<Field name="cash" />` draws its box in its one home. Everywhere else, `<Yours name="cash" />` shows the value in a box that opens the form there. `Boxes` lays boxes out, and `Cell` is a box for anything that isn't in `fields.js`. Two or three short choices are a `Seg`, more are a `Select`. `Also` lists what else a page has, and `Sub` is one of those opened. `Acts` holds one or two `Btn`. `Rows` is a list of `Row`, of `Fold` for a row that opens where it is, and of `Said` for a line with a small button at its end. `Link` goes inside a `P`. A warning never goes behind a word. `Line` draws one line over time, `Paths` two of them with the gap filled, `FanChart` the simulation, and `Pieces` the bars of accounts and debts. `Pill` is how far along a goal is, inside its box.

Money left over each month has one step, "Put your spare money to work", in place of a separate step for each account it could go to. It comes back only when there's more left over than the person chose to keep.

Where 0 is an answer someone might give, such as no salary, mark the field `zeroed` so a typed 0 shows. A Plan step that costs money every month is sized to what's left in the budget before it's shown.

`tests/standards.cjs` fails a page taller than 3 phone screens or 2 desktop screens, text under 4.5 to 1, a touch target under 24 pixels, a table, anything white that can't be pressed, anything pressed that isn't white, a second large number, anything dark that opens by day or white that opens at night, a computer page that's too tall or half empty, an icon with a color of its own, without a name or out of place, a title or a control in use left hidden under the tabs, boxes with different corners or margins, two sides of a page that don't start level, or a tab out of view at any width from 320 pixels up. On a window 1,200 pixels wide or more, where Pebble sits beside the page, that holds with Pebble open too. On a narrower one Pebble opens over the page until it's closed. It also counts the words on each page, in each opened Plan step and in each step of setup against a limit, counts what there is to press on each page the same way, and fails anything typed or picked without a labeled box, three buttons side by side, a link that isn't in a sentence, or anything else to press that has a look of its own.

## Pebble

Pebble has one plain voice. Its face follows what's being said or done and never guesses how the person feels. The twenty faces are in `Mascot.jsx`, and each makes one small move when it appears.

- Nine of them come with a bigger drawing above the answer, such as a stone added to a stack or a coin toss (`BIG` in `Mascot.jsx`). They're for news and for moments in someone's life. An ordinary answer gets a face and nothing more. All of it sits still with less motion turned on.
- A small heart, star or laugh lands on your own message when you say something kind, reach a milestone or tell a joke. The words underneath say the same thing, so nobody needs the mark.
- Pebble saves a number only when the sentence is about you, now. A question never saves anything. When a sentence is about the past, about people in general, or about someone else, or when it would move a figure of $1,000 or more to over five times or under a fifth of what it was, Pebble asks first and puts the answer on a button.
- When a sentence could mean two things that work out differently, ask which, with a button for each. "My employer puts in 4%" is one of those.
- Pebble shows a step's small steps as a numbered list, with the same button the step has on Plan. It doesn't bring up that it works offline, and it answers if someone asks.
- When Pebble doesn't follow, it says so and offers the closest questions it can answer.
- Pebble never reads the page back to someone. Asked about a step or a number that's in front of them, it explains it in different words and offers up to four ways on: another way of putting it, an example with round numbers, what happens if they skip it, who it doesn't suit, or a related question. Each is used once, and when they run out Pebble says so. A sentence that says something about the person is shown only when it's true of them: nobody who has stopped working hears about their job, and a goal that fits isn't called too much. Where no other explanation fits the question there's no button for one, because something nearby is worse than nothing. They're all in `app/src/pebble/ways.js`, one entry to a subject, and `tests/ways.mjs` fails if one repeats the page or itself, says something untrue of a household it's shown to, answers a different question, or gets a sum in an example wrong.

## Website

The page is itself a cairn. A pale sky holds the title, then each feature is a wide stone resting on the one below, and the download sits on the biggest stone at the bottom.

- Show the app being used. Each stone holds one short clip of a single action from start to finish, 5 to 12 seconds, silent and looping, with a visible pointer. Leave the end on screen long enough to read.
- Film the app as it ships with the sample household. `scripts/clips.js` makes every clip again in one run, so do that for any release that changes a filmed page.
- Phones get their own clips, filmed at phone width, so the words can be read.
- Clips play only while they're on screen. Each has a pause button, and with reduced motion they wait for a press.
- Two or three sentences to a stone. If it needs more, it's two stones or it belongs in the app.
- Say only what the current download does. Keep the version number off the page.

## Always true

Cairn is educational. It talks about kinds of funds and mixes and never tells anyone which investment to buy or sell. Projections are called hypothetical wherever they're shown. Every figure has a source in `docs/SOURCES.md`, and `docs/COMPLIANCE.md` has the wording that has to stay.
