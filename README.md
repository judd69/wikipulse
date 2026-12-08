# WikiPulse — what the world is reading, right now

Wikipedia is the world's most-read reference work, and its trending list is a
live pulse of what humanity cares about today — but the official trending page
is a bare table. WikiPulse turns it into something you can explore: today's
most-read articles with 7-day sparklines, 30-day view history for any article,
Hindi and English trending side by side, the fastest climbers, and what
happened on this day in history.

Live demo: **https://judd69.github.io/wikipulse/**
(Enable GitHub Pages on the repo first: Settings → Pages → branch `main`, folder `/docs`.)

## The problem

On 30 Nov 2026, "Ramayana: Part 1" was still the #6 most-read English
Wikipedia article with 235,094 views in a single day, and the 2026 Spanish
general election was #4 with 320,967 — but unless you already knew to look,
you'd never see that. There is no friendly way to ask "what is the world
reading today, and what's climbing?" WikiPulse answers exactly that.

## What it does

- **Today's top 50** most-read English Wikipedia articles, ranked, with view
  counts and a 7-day pageview sparkline per article.
- **Article detail** — click any article for its 30-day view-history chart,
  first paragraph and thumbnail from Wikipedia, plus a link to the full article.
- **Hindi / English side by side** — the India angle: today's most-read Hindi
  Wikipedia articles next to the English list.
- **On this day** — events, births, deaths and holidays for the date shown,
  from Wikipedia's On-this-day feed.
- **Search** — daily views over the last 30 days for any article.
- **Movers** — articles climbing fastest vs yesterday (rank gain of 10+ or
  new entries in the top 100).
- **Shareable `?date=` URLs**, a date picker, and a 60-minute auto-refresh.
  Wikimedia's top lists lag 1–2 days behind real time, so if the requested
  date has no data yet the app walks back to the newest available date and
  says so — it never invents a list.

## Honest data

Pageviews are Wikimedia's counted views. They include some automated traffic,
so treat small differences as noise, not signal. "Potentially" nothing here is
estimated: every number on the page comes from a live Wikimedia API response,
or — if the API is unreachable — from a clearly labelled saved snapshot of the
real 30 Nov 2026 top list (`examples/top-2026-11-30.json`). No sample articles
anywhere.

## Example outputs (from the saved snapshots, 30 Nov 2026)

English top 10, 30 Nov 2026:

| # | Article | Views |
|---|---------|-------|
| 1 | Main Page | 3,877,051 |
| 2 | Special:Search | 764,298 |
| 3 | Wikipedia:Featured pictures | 520,342 |
| 4 | 2026 Spanish general election | 320,967 |
| 5 | .xxx | 263,700 |
| 6 | Ramayana: Part 1 | 235,094 |
| 7 | Mike Love | 169,706 |
| 8 | List of highest-grossing Indian films | 159,702 |
| 9 | Deaths in 2026 | 134,064 |
| 10 | Star Wars: Starfighter | 118,726 |

Top-50 total for the day: **9,323,076 views**.

Ramayana: Part 1, 1–30 Nov 2026 (per-article endpoint, 30 daily points):
**13,140,976 total views**, peak **840,888 on 10 Nov 2026**, 235,094 on 30 Nov.

Movers, 29 → 30 Nov 2026: **41 articles** (14 new entries in the top 100,
27 climbers of 10+ ranks). Biggest climber: **Fernando Mendoza, #878 → #22**
(+856 places), views 9,118 → 84,500 (+826.7%). New at #10: Star Wars:
Starfighter, 118,726 views.

Hindi top 5, 30 Nov 2026: मुखपृष्ठ 8,785 · ब्लू मूवी 5,720 ·
रामायण (2026 फिल्म) 5,181 · ब्लू (2009 फ़िल्म) 3,679 · नीम करौली बाबा 2,662.
Hindi top-10 total: 36,323 views.

On this day, 2 Dec: 58 events, 230 births, 115 deaths, 17 holidays
(16 selected highlights).

Data lag, verified live: the top list for **1 Dec 2026 returns 404**
("data not loaded yet") — the app shows 30 Nov instead and labels it.

## How to run

```bash
npm install
npm test        # Vitest — 41 tests, all against the saved snapshots
npm run dev     # local dev server
npm run build   # tsc + Vite → docs/ (production build, relative paths)
```

Then serve `docs/` (e.g. `python3 -m http.server` inside `docs/`) — that is
exactly what GitHub Pages serves at https://judd69.github.io/wikipulse/.

## Stack

TypeScript + Vite + vanilla TS, zero runtime dependencies, Vitest tests.
Data: Wikimedia Pageviews API (`wikimedia.org/api/rest_v1/metrics/pageviews/`),
Wikipedia REST summary API (`/api/rest_v1/page/summary/`, for extracts and
thumbnails), Wikimedia Feed API (On this day). All free, keyless, CORS `*`.

## Design

Dropbox Brand colour-coded cards with Jeton restraint: paper `#FAFAF7`,
ink `#111111`, white cards, muted `#5B5B58`, one signature accent —
Wikipedia blue `#3366CC` — used sparingly. Green/red appear only as data
colours for movers deltas. Motion (Prompt Motion §7 shape morphing): each
sparkline draws itself on load, rank numbers morph in place on date change,
movers arrows morph colour and label, the 30-day chart draws on selection.
No emojis in the UI.

## Project structure

```
index.html          app shell
src/
  main.ts           app wiring: loading, views, date picker, auto-refresh
  api.ts            Wikimedia endpoints + response parsing
  format.ts         number/date formatting (en-IN grouping)
  movers.ts         climbers vs yesterday (pure, tested)
  sparkline.ts      dependency-free SVG sparklines + history charts
  style.css         the design system
tests/              Vitest — format, api, movers, sparkline
examples/           saved API snapshots (30 Nov / 29 Nov EN top lists,
                    Hindi top list, Ramayana per-article, 2 Dec on-this-day)
docs/               production Vite build (GitHub Pages serves this)
```

## Licence

MIT — see `LICENSE`.
