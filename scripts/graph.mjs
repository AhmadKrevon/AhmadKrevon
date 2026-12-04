// Draws assets/graph-light.svg and assets/graph-dark.svg: the last year of contributions as
// highlighter marks on a taped-down sheet of paper, with pencil notes, in the handwriting from
// krevonstudios.com. The marks pop in week by week and today's square blinks like a cursor.
//
//   GITHUB_TOKEN=… node scripts/graph.mjs           fetch the calendar from the GitHub API
//   node scripts/graph.mjs calendar.json            or draw from a saved GraphQL response
//
// No dependencies. Runs daily in .github/workflows/graph.yml.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const USER = "AhmadKrevon";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const QUERY = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}`;

async function calendar() {
  const file = process.argv[2];
  if (file) return JSON.parse(readFileSync(file, "utf8"));
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Set GITHUB_TOKEN or pass a saved response.");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "profile-graph" },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  if (!res.ok) throw new Error(`GitHub API: ${res.status} ${await res.text()}`);
  return res.json();
}

const { data } = await calendar();
const cal = data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map((w) => w.contributionDays);
const days = weeks.flat();
const today = days.at(-1);

// ── Numbers ──
const busiest = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a));
let longest = 0;
let run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  longest = Math.max(longest, run);
}
let current = 0;
for (let i = days.length - 1 - (today.contributionCount ? 0 : 1); i >= 0 && days[i].contributionCount > 0; i--) current++;

// Four levels from the quartiles of the active days, like GitHub's own graph.
const active = days.map((d) => d.contributionCount).filter(Boolean).sort((a, b) => a - b);
const q = (p) => active[Math.min(active.length - 1, Math.floor(active.length * p))] ?? 1;
const cuts = [q(0.25), q(0.5), q(0.75)];
const level = (n) => (n === 0 ? 0 : n <= cuts[0] ? 1 : n <= cuts[1] ? 2 : n <= cuts[2] ? 3 : 4);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (iso) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
const fmt = (n) => n.toLocaleString("en-US");

// ── Look ──
const THEMES = {
  light: {
    wall: "#e4eedf",
    gridMinor: "#cddfc6",
    gridMajor: "#b2cba7",
    sheet: "#ffffff",
    sheetEdge: "rgba(19,17,22,0.08)",
    ink: "#131116",
    pencil: "#5f6b5c",
    empty: "rgba(19,17,22,0.07)",
    levels: ["#ffe9a3", "#ffd84d", "#ff9640", "#e0262d"],
    red: "#d0242b",
    tape: "rgba(222,216,200,0.75)",
    shadow: "rgba(0,0,0,0.18)",
  },
  dark: {
    wall: "#0f2c4f",
    gridMinor: "rgba(170,205,250,0.09)",
    gridMajor: "rgba(170,205,250,0.2)",
    sheet: "#18171c",
    sheetEdge: "rgba(236,233,228,0.1)",
    ink: "#ece9e4",
    pencil: "#a8c6ec",
    empty: "rgba(236,233,228,0.07)",
    levels: ["#5a4f1c", "#b8962a", "#f08a3a", "#ff5157"],
    red: "#ff5157",
    tape: "rgba(255,255,255,0.22)",
    shadow: "rgba(0,0,0,0.5)",
  },
};

const FONT = readFileSync(join(ROOT, "assets/fonts/shantell-sans.woff2")).toString("base64");

const W = 1200;
const H = 440;
const CELL = 15;
const PITCH = 19;
const GX = 140; // grid left
const GY = 186; // grid top
const SX = 40; // sheet
const SY = 34;
const SW = W - 80;
const SH = H - 64;

/** Same jitter every run, so the marks look hand-made but the file only changes when the data does. */
const jitter = (i) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
/** Rough width of handwriting at a size, to keep notes on the sheet. */
const textW = (s, size) => s.length * size * 0.52;

function draw(theme) {
  const t = THEMES[theme];
  const out = [];
  const add = (s) => out.push(s);

  add(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmt(cal.totalContributions)} contributions in the last year. Longest streak ${longest} days. Busiest day ${when(busiest.date)} with ${busiest.contributionCount}.">`);
  add(`<defs>
<pattern id="minor" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="${t.gridMinor}" stroke-width="1"/></pattern>
<pattern id="major" width="150" height="150" patternUnits="userSpaceOnUse"><path d="M150 0H0V150" fill="none" stroke="${t.gridMajor}" stroke-width="1.5"/></pattern>
<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="12" flood-color="${t.shadow}" flood-opacity="1"/></filter>
<style>
@font-face { font-family: Hand; src: url(data:font/woff2;base64,${FONT}) format("woff2"); font-weight: 300 800; }
text { font-family: Hand, "Comic Sans MS", cursive; fill: ${t.ink}; }
.title { font-size: 34px; font-weight: 700; }
.pencil { font-size: 21px; font-weight: 500; fill: ${t.pencil}; }
.small { font-size: 16px; font-weight: 500; fill: ${t.pencil}; }
.mark { transform-box: fill-box; transform-origin: center; animation: pop .45s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes pop { from { transform: scale(0); opacity: 0; } }
.ink { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw .8s ease-out forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.late { opacity: 0; animation: show .5s ease-out forwards; }
@keyframes show { to { opacity: 1; } }
.today { animation: pop .45s cubic-bezier(.34,1.56,.64,1) both, blink 1.1s steps(1) 2.4s infinite; }
@keyframes blink { 50% { opacity: 0; } }
</style>
</defs>`);

  // The desk, and the sheet taped to it.
  add(`<rect width="${W}" height="${H}" fill="${t.wall}"/><rect width="${W}" height="${H}" fill="url(#minor)"/><rect width="${W}" height="${H}" fill="url(#major)"/>`);
  add(`<g transform="rotate(-0.6 ${W / 2} ${H / 2})">`);
  add(`<rect x="${SX}" y="${SY}" width="${SW}" height="${SH}" rx="6" fill="${t.sheet}" stroke="${t.sheetEdge}" filter="url(#lift)"/>`);
  add(`<path d="M${W / 2 - 70} ${SY - 16}l6 4 6-4 116 0 6 5 6-5v34l-6-4-6 4h-116l-6-5-6 5z" fill="${t.tape}" transform="rotate(3 ${W / 2} ${SY})"/>`);

  // Heading, and the streaks in pencil on the right.
  add(`<text class="title" x="${GX - 64}" y="${SY + 62}">${fmt(cal.totalContributions)} contributions in the last year</text>`);
  add(`<text class="pencil" x="${GX - 64}" y="${SY + 96}">most of them in private repos, for the businesses that run on them</text>`);
  add(`<text class="pencil" x="${SX + SW - 40}" y="${SY + 56}" text-anchor="end">longest streak: ${longest} days</text>`);
  add(`<text class="pencil" x="${SX + SW - 40}" y="${SY + 86}" text-anchor="end">${current ? `on a ${current}-day streak right now` : "taking a breather today"}</text>`);

  // Month names over the weeks they start in.
  let lastMonth = -1;
  weeks.forEach((w, i) => {
    const m = Number(w[0].date.split("-")[1]) - 1;
    if (m !== lastMonth && i < weeks.length - 2) {
      if (lastMonth !== -1 || w[0].date.endsWith("-01") || Number(w[0].date.split("-")[2]) <= 7) {
        add(`<text class="small" x="${GX + i * PITCH}" y="${GY - 12}">${MONTHS[m]}</text>`);
      }
      lastMonth = m;
    }
  });
  for (const [row, name] of [[1, "Mon"], [3, "Wed"], [5, "Fri"]]) {
    add(`<text class="small" x="${GX - 14}" y="${GY + row * PITCH + 12}" text-anchor="end">${name}</text>`);
  }

  // The marks.
  let n = 0;
  weeks.forEach((w, col) => {
    for (const d of w) {
      const x = GX + col * PITCH;
      const y = GY + d.weekday * PITCH;
      const lv = level(d.contributionCount);
      const rot = (jitter(n) * 5).toFixed(1);
      const delay = (col * 0.022 + d.weekday * 0.03).toFixed(3);
      const isToday = d.date === today.date;
      const fill = lv ? t.levels[lv - 1] : t.empty;
      add(
        `<g transform="rotate(${rot} ${x + CELL / 2} ${y + CELL / 2})"><rect class="${isToday ? "mark today" : "mark"}" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="3.5" fill="${fill}"${isToday ? ` stroke="${t.ink}" stroke-width="2"` : ""}/></g>`,
      );
      n++;
    }
  });

  // Circle the busiest day in red pen and say so underneath.
  const bw = weeks.findIndex((w) => w.some((d) => d.date === busiest.date));
  const cx = GX + bw * PITCH + CELL / 2;
  const cy = GY + busiest.weekday * PITCH + CELL / 2;
  const after = 1.5 + weeks.length * 0.022;
  add(`<ellipse class="ink" style="animation-delay:${after.toFixed(2)}s" pathLength="1" cx="${cx}" cy="${cy}" rx="17" ry="14" fill="none" stroke="${t.red}" stroke-width="2.6" stroke-linecap="round" transform="rotate(-12 ${cx} ${cy})"/>`);
  const note = `busiest day: ${busiest.contributionCount}, on ${when(busiest.date)}`;
  const nw = textW(note, 21);
  // The legend sits bottom left; the note goes on whichever side of its arrow has room.
  const legendX = GX - 64;
  const legendEnd = legendX + 200;
  const rightX = cx + 34;
  const leftX = cx - 34 - nw;
  const right = rightX + nw < SX + SW - 30 && !(leftX >= legendEnd + 20);
  const nx = right ? Math.max(rightX, legendEnd + 20) : leftX;
  const baseY = GY + 7 * PITCH + 48;
  const arrow = right
    ? `M${nx - 6} ${baseY - 8}C${cx + 6} ${baseY - 10} ${cx + 2} ${cy + 34} ${cx + 1} ${cy + 18}M${cx - 6} ${cy + 27}l7 -9 6 9`
    : `M${nx + nw + 6} ${baseY - 8}C${cx - 6} ${baseY - 10} ${cx - 2} ${cy + 34} ${cx - 1} ${cy + 18}M${cx - 7} ${cy + 27}l6 -9 7 9`;
  add(`<path class="ink" style="animation-delay:${(after + 0.5).toFixed(2)}s" pathLength="1" d="${arrow}" fill="none" stroke="${t.red}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
  add(`<text class="pencil late" style="animation-delay:${(after + 0.8).toFixed(2)}s; fill:${t.red}" x="${nx}" y="${baseY}">${note}</text>`);

  // Legend.
  add(`<g class="late" style="animation-delay:${(after + 0.2).toFixed(2)}s">`);
  add(`<text class="small" x="${legendX}" y="${baseY - 2}">less</text>`);
  [t.empty, ...t.levels].forEach((c, i) => add(`<rect x="${legendX + 40 + i * 22}" y="${baseY - 15}" width="15" height="15" rx="3.5" fill="${c}"/>`));
  add(`<text class="small" x="${legendX + 40 + 5 * 22 + 4}" y="${baseY - 2}">more</text></g>`);

  add(`</g></svg>`);
  return out.join("\n");
}

for (const theme of ["light", "dark"]) {
  writeFileSync(join(ROOT, `assets/graph-${theme}.svg`), draw(theme));
}
console.log(`${fmt(cal.totalContributions)} contributions, longest streak ${longest}, current ${current}, busiest ${busiest.contributionCount} on ${busiest.date}`);
