/* Cairn's icons: each is a thin line and one solid stone, drawn on a 20 by 20 grid. The word is always beside or under it, so to a screen reader
   there's no icon at all. Line and stone take the color of the words they're with (style.css). DESIGN.md says where one belongs. */

const dot = (x, y) => `M${x - 0.4} ${y}h.8`, round = (cx, cy, r) => <circle cx={cx} cy={cy} r={r} />;
/* name: [the line, the stone] */
const DRAWN = {
  // The eight pages.
  overview: ["M11.75 5.35c0-.9.7-1.6 1.6-1.6h1.3c.9 0 1.6.7 1.6 1.6v1.3c0 .9-.7 1.6-1.6 1.6h-1.3c-.9 0-1.6-.7-1.6-1.6zM3.75 13.35c0-.9.7-1.6 1.6-1.6h1.3c.9 0 1.6.7 1.6 1.6v1.3c0 .9-.7 1.6-1.6 1.6H5.35c-.9 0-1.6-.7-1.6-1.6zM11.75 13.35c0-.9.7-1.6 1.6-1.6h1.3c.9 0 1.6.7 1.6 1.6v1.3c0 .9-.7 1.6-1.6 1.6h-1.3c-.9 0-1.6-.7-1.6-1.6z", <rect x="3" y="3" width="6" height="6" rx="2.2" />],
  plan: ["M9.25 4.75h8M9.25 10.25h8M9.25 15.75h8" + dot(4.5, 10.25) + dot(4.5, 15.75), round(4.5, 4.75, 2.3)],
  accounts: ["M3 6.5v8.25a2.25 2.25 0 0 0 2.25 2.25h9.75a2.25 2.25 0 0 0 2.25-2.25v-6A2.25 2.25 0 0 0 15 6.5zm0 0a2 2 0 0 1 1.55-1.95l7.8-1.75a1.15 1.15 0 0 1 1.4 1.12V6.5", round(13.4, 11.75, 1.9)],
  finder: ["M14.75 8.75a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM13.2 13.2l4.05 4.05", round(8.75, 8.75, 2.5)],
  taxes: ["M4.5 17.25V4.25a1.5 1.5 0 0 1 1.5-1.5h8a1.5 1.5 0 0 1 1.5 1.5v13l-1.85-1.35-1.8 1.35L10 15.9l-1.85 1.35-1.8-1.35zM7.75 6.5h4.5", <rect x="7" y="9.2" width="6" height="3.2" rx="1.6" />],
  investing: ["M8.75 4.35a6.5 6.5 0 1 0 6.9 6.9h-5.4a1.5 1.5 0 0 1-1.5-1.5z", <path d="M11 3.3c0-.5.4-.9.9-.85a6 6 0 0 1 5.65 5.65c.05.5-.35.9-.85.9h-4.8a.9.9 0 0 1-.9-.9z" />],
  retirement: ["M2.25 14h15.5M6 17.25h8M10 3.25v2M4.25 6l1.4 1.4M15.75 6l-1.4 1.4", <path d="M5.75 14.25a4.25 4.25 0 0 1 8.5 0z" />],
  goals: ["M4.75 2.75v14.5M2.75 17.25h4", <path d="M5.5 3.9c3.3-1.7 6 1.3 10.2.05.5-.15.9.35.65.8L14.9 7.65l1.45 2.9c.2.4 0 .85-.45.95-4.1 1-6.9-1.7-10.4-.1z" />],
  // What someone has and owes.
  work: ["M7 6.25V5a1.75 1.75 0 0 1 1.75-1.75h2.5A1.75 1.75 0 0 1 13 5v1.25M5 6.25h10a2.25 2.25 0 0 1 2.25 2.25v6A2.25 2.25 0 0 1 15 16.75H5a2.25 2.25 0 0 1-2.25-2.25v-6A2.25 2.25 0 0 1 5 6.25z", <rect x="7.75" y="9.8" width="4.5" height="3.4" rx="1.7" />],
  grow: ["M10 17.25V11.5M6.25 17.25h7.5M10 11.75c0-3.4-2.3-5.5-6.75-5.5 0 3.7 2.4 5.5 6.75 5.5z", <path d="M10.75 9.3c-.35.05-.65-.25-.65-.6.1-3.7 2.6-5.95 7-5.95.4 0 .75.35.75.75-.1 3.7-2.6 5.65-7.1 5.8z" />],
  health: ["M10 16.75S2.75 12.9 2.75 7.7A3.9 3.9 0 0 1 6.65 3.75c1.45 0 2.65.75 3.35 1.9.7-1.15 1.9-1.9 3.35-1.9a3.9 3.9 0 0 1 3.9 3.95c0 5.2-7.25 9.05-7.25 9.05z", <path d="M9 7.9c0-.4.3-.7.7-.7h.6c.4 0 .7.3.7.7v1h1c.4 0 .7.3.7.7v.6c0 .4-.3.7-.7.7h-1v1c0 .4-.3.7-.7.7h-.6a.7.7 0 0 1-.7-.7v-1H8a.7.7 0 0 1-.7-.7v-.6c0-.4.3-.7.7-.7h1z" />],
  cash: ["M4.5 4.75h11a2.25 2.25 0 0 1 2.25 2.25v6a2.25 2.25 0 0 1-2.25 2.25h-11A2.25 2.25 0 0 1 2.25 13V7A2.25 2.25 0 0 1 4.5 4.75z" + dot(5.1, 10) + dot(14.9, 10), round(10, 10, 2.4)],
  market: ["M2.75 15.75l4.25-5 3.25 2.75 3.5-5.25", round(15, 5.75, 2.5)],
  home: ["M2.75 9.25L10 3l7.25 6.25M4.75 8v7.25a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V8", <path d="M7.9 16v-3.1a2.1 2.1 0 0 1 4.2 0V16z" />],
  car: ["M4.25 9l1.5-3.9a2.1 2.1 0 0 1 1.95-1.35h4.6a2.1 2.1 0 0 1 1.95 1.35L15.75 9M4.75 9h10.5A2 2 0 0 1 17.25 11v4H2.75v-4a2 2 0 0 1 2-2zM5 15v1.75M15 15v1.75", <>{round(6.1, 12, 1.4)}{round(13.9, 12, 1.4)}</>],
  school: ["M10 3.75l8 3.75-8 3.75L2 7.5zM5.25 9.25v4.1c1.2 1.25 2.8 1.9 4.75 1.9s3.55-.65 4.75-1.9v-4.1M17.5 8v4", round(17.5, 13.75, 1.6)],
  card: ["M4.5 4.25h11a2.25 2.25 0 0 1 2.25 2.25v7a2.25 2.25 0 0 1-2.25 2.25h-11a2.25 2.25 0 0 1-2.25-2.25v-7A2.25 2.25 0 0 1 4.5 4.25zM5.5 12.75h2.5", <rect x="2.5" y="7" width="15" height="2.8" />],
  owe: ["M9 17.25H5.5a1.5 1.5 0 0 1-1.5-1.5V4.25a1.5 1.5 0 0 1 1.5-1.5h7a1.5 1.5 0 0 1 1.5 1.5v4.25M7 6.5h4M7 9.75h2.25", round(13.75, 14, 3)],
};
export const Icon = ({ name, size = 20 }) => { const [line, stone] = DRAWN[name]; return <svg width={size} height={size} viewBox="0 0 20 20" className="ic" aria-hidden="true"><path d={line} className="ic-line" /><g className="ic-stone">{stone}</g></svg>; };

/* Pebble is a stone already, so its icon is the stone with a face. */
export const PebbleIcon = ({ size = 20 }) => <svg width={size} height={size} viewBox="0 0 20 20" className="ic ic-pebble" aria-hidden="true"><path className="ic-stone" d="M1.75 11.4C1.75 7 5.3 3.75 10.2 3.75c4.7 0 8.05 3.1 8.05 7.4 0 4.2-3.3 5.35-8.1 5.35-5 0-8.4-.8-8.4-5.1z" /><g className="ic-face"><circle cx="7.2" cy="9.7" r="1.15" /><circle cx="12.8" cy="9.7" r="1.15" /><path d="M8.3 12.5c.9.8 2.5.8 3.4 0" /></g></svg>;

/* Which picture a debt gets. The mortgage is known; the others go by the name, which starts as the button that added it. A brand of card counts unless the
   name says it's a loan, and "home" alone isn't enough to be a house: a motor home, a nursing home. A name that fits none gets the plain bill. */
const NAMED = [["card", /\b(credit|master)?cards?\b/], ["school", /\b(students?|college|school|tuition)\b/], ["home", /\b(mortgages?|house|heloc|home (loan|equity|improvement))\b|^home$/], ["car", /\b(cars?|autos?|trucks?|vehicles?)\b/], ["card", /^(?!.*\bloans?\b).*\b(visa|amex|american express|discover|home depot)\b/]];
export const debtIcon = (d, p) => (d.id === p.mortgageDebtId ? "home" : (NAMED.find(([, words]) => words.test((d.name || "").toLowerCase().trim())) || ["owe"])[0]);
export const extraIcon = (a) => (a.type === "k401" ? "work" : "grow");
