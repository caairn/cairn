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

In the app, the page is a quiet background and color points at things. Green means the main button, a link, or on track. Orange means it needs attention. Red means a shortfall or a delete. Always pair the color with a word or a sign. Charts use `--s1` to `--s5` in that order.

The website is where color gets loud. Each feature has its own stone, and its section is filled with that color from edge to edge.

- Pine `#1F4F40`, for the plan and for downloading
- Slate `#2B4C70`, for the 401(k) finder
- Clay `#8F4019`, for retirement
- Plum `#5E3A66`, for job offers and moving
- Moss `#55601F`, for Pebble

White text reads at 4.5 to 1 or better on all five. If the app ever gives a page its own color, use the same stone for the same feature.

## Type

Hanken Grotesk everywhere, built into the app and served with the site. Figures are tabular so columns line up. In the app, one number or heading on a page is large and the rest stays near 14 pixels. On the website, headings are big and heavy, and paragraphs are 18 pixels or more.

## Layout

- Start from what the page is for and draw that. Don't start from a grid of cards.
- One thing on the page is clearly the biggest, and there is one main button.
- Use a table only when someone will compare numbers across columns. Words never go in a table, and neither do lists of features.
- Don't line up a row of three or four matching boxes with a big number and a caption in each, unless the person came to that page to read those numbers.
- Neighboring sections shouldn't have the same shape. If two in a row look alike, change one.
- Group with space and headings first. Add a box only if that isn't enough.

## Movement

Movement shows what changed and where it went. A number that changes counts to its new value, a bar slides, a finished step settles into place like a stone. Keep it under half a second, start it from something the person did, and never make them wait for it. Nothing that's being read should move by itself.

Everything still works with reduced motion on, where changes are instant.

## App rules

These are settled. Raise it before changing one.

1. Plan is the only to-do list. A step closes when the numbers show it's done, or with a button if Cairn can't see it, like paperwork. The only boxes to tick are the small steps inside one that's open.
2. Overview opens with one next step, its value and its button, all visible without scrolling. Every page, Pebble and the printout read that step from `checklist(state).first` in `core/plan.js`.
3. Each number is typed in one place. Anything setup asks for, lists included, lives in the setup form, and Edit opens the form at that box over the page you're on. The few inputs setup doesn't ask for live on the page they affect. The monthly check-in is the one exception, since it records balances on a date. `tests/homes.mjs` fails if a second place appears.
4. Never fill in a number for someone. A result waits for what it needs, and anything assumed is stated beside it. An empty box is different from a typed 0.
5. A click never moves the page by surprise. A button that opens another page says which one.
6. Trying a change saves nothing until "Keep this", which reads the same everywhere. Today's number stays beside the new one until then, and any saved change can be undone. A box is different: Enter, Tab or clicking away saves it. If something typed can't be saved, the form stays put once and says why. An Undo goes away once something else has changed, so it only takes back the change it's about. Where a change could mean two things, ask once, on the page, with both answers spelled out, and until then keep what they typed. A listed holding changed by hand is one: "Is your brokerage total still $100,000?" Don't ask when only one answer makes sense. Nothing with a number in it goes off a list without a word and an Undo.
7. Ask up front. Setup covers what the main figures need in about 20 questions, each one answerable from memory or a pay stub, and the rest waits under More details. A blank stays unknown, and one "Finish setting up" button leads back to it. The sample household never shows that button, and neither does someone who has entered nothing: they get "Set up with my numbers". Pages don't grow questions of their own.
8. Every headline number opens the sum behind it, and the parts add up.
9. One view for everyone. There is no simple or advanced mode.
10. Use the usual format for things people already know, such as asking for a match as a percent and a limit.
11. A step with real downsides lists them. Opening a brokerage window is the one step with a tag beside its name, which says how well it fits.

Build pages from `app/src/ui/kit.jsx` and `charts.jsx`. An input is one line in `app/src/core/fields.js`, and `<Field name="cash" />` draws its box in its one home. Everywhere else, `<Shown name="cash" />` shows the value with Edit. Two or three short choices are a `Seg`, more are a `Select`. Extra detail goes in a `Fold` whose title says what's inside. A warning never goes in a fold. Lists of holdings, debts and goals use `.line` rows, which wrap by the space they have.

Where 0 is an answer someone might give, such as no salary, mark the field `zeroed` so a typed 0 shows. A Plan step that costs money every month is sized to what's left in the budget before it's shown.

`tests/standards.cjs` fails a page taller than 3 phone screens or 2 desktop screens, text under 4.5 to 1, or a touch target under 24 pixels.

## Pebble

Pebble has one plain voice. Its face follows what's being said or done and never guesses how the person feels. The twenty faces are in `Mascot.jsx`, and each makes one small move when it appears.

- Nine of them come with a bigger drawing above the answer, such as a stone added to a stack or a coin toss (`BIG` in `Mascot.jsx`). They're for news and for moments in someone's life. An ordinary answer gets a face and nothing more. All of it sits still with less motion turned on.
- A small heart, star or laugh lands on your own message when you say something kind, reach a milestone or tell a joke. The words underneath say the same thing, so nobody needs the mark.
- Pebble saves a number only when the sentence is about you, now. A question never saves anything. When a sentence is about the past, about people in general, or about someone else, or when it would move a figure of $1,000 or more to over five times or under a fifth of what it was, Pebble asks first and puts the answer on a button.
- When a sentence could mean two things that work out differently, ask which, with a button for each. "My employer puts in 4%" is one of those.
- Pebble shows a step's small steps as a numbered list, with the same button the step has on Plan. It doesn't bring up that it works offline, and it answers if someone asks.
- When Pebble doesn't follow, it says so and offers the closest questions it can answer.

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
