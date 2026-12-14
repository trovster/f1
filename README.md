# F1 Circuits

Every Formula One circuit, current, former and future, drawn with the rules of [minimator](https://github.com/maxwellito/minimator): horizontal lines, vertical lines and quarter circles on a dense dot grid. Move between circuits and each layout morphs into the next.

## Stack

- [Vite](https://vite.dev) and TypeScript, no framework
- `src/circuit.ts` compiles each track into minimator elements, then straightens its diagonals for display
- [Hugeicons](https://hugeicons.com) for icons
- `node --test` for checks; Node runs the TypeScript directly

## Development

Requires Node.js `>=24`.

Flock serves the dev site at https://f1-circuits.trovster.test and runs Vite itself. To set up another checkout:

```bash
flock link --domain f1-circuits.trovster.test
flock type node
flock secure
cp .env.example .env.local
```

Without Flock, skip `.env.local`, run `npm run dev` and open http://127.0.0.1:5198.

```bash
npm ci
npm run check     # TypeScript
npm test          # every enabled track must compile, close and run the right way
npm run build     # dist/, deployed to GitHub Pages at https://f1-circuits.trovster.com
npm run brand     # app icons from public/favicon.svg, and public/og-image.png (uses local Chrome)
```

## Tracks

Each track is a markdown file in `src/tracks/`. Its layout is a minimator "turtle" path:

```md
---
title: "Silverstone Circuit"
location: "Silverstone, United Kingdom"
city: "Silverstone"
country: "United Kingdom"
direction: "Clockwise"
length: 5891
turns: 18
status: "current"
enabled: true
heading: "E"
layout: "S30 R6 S12 (L1 R1)*4 S8 R2 R2 ..."
url: "https://en.wikipedia.org/wiki/Silverstone_Circuit"
---
Info.
```

The path starts on the start/finish line at dot `[0,0]`, travelling `heading` (`N`, `E`, `S` or `W`, with north up), and must return there facing the same way.

| Token     | Meaning                                                         |
| --------- | --------------------------------------------------------------- |
| `S<n>`    | Straight for `n` dots                                           |
| `R<r>`    | Quarter turn right, radius `r` dots                             |
| `L<r>`    | Quarter turn left, radius `r` dots                              |
| `(...)*k` | Repeat a group `k` times; `(L1 R1)*6` is a 45° staircase        |

Clockwise circuits net four right-hand quarter turns, anti-clockwise four left, and a figure of eight none. The tests enforce this.

minimator can only step a diagonal, so a straight at an angle is drawn as a staircase of small alternating turns. For display, `straighten()` in `src/circuit.ts` turns each staircase back into the straight line it stands for and blends it into its neighbours. Real corners, chicanes and esses are kept. The markdown stays pure minimator, and the tests check that every displayed lap stays within 3 dots of its minimator drawing.

Preview a track while drawing it:

```bash
npm run circuit -- silverstone-circuit   # reports closure and scale, writes shots/silverstone-circuit.png
npm run circuit                          # reports every track
```
