# Photo Website

A recreation of Formula One tracks using minimator and built with [11ty](https://www.11ty.dev).

## Stack

- 11ty for static site generation
- WebC for layouts and components
- Tailwind CSS via PostCSS for styling

## Development

Requires Node.js `>=24`.

```bash
npm install
npm start
```

Build a production version with:

```bash
npm run build
```

## Adding Tracks

Create a new file in `src/tracks/` for each track.

```md
---
title: Track Name
length: 5793
location: Place Name
city: City Name
country: Country Name
type: Race circuit
direction: Clockwise
lengthKm: 5.793
lengthMiles: 3.600
turns: 11
grandsPrix: ["Example Grand Prix"]
seasons: "1950–2025"
grandsPrixHeld: 75
status: current
url: https://en.wikipedia.org/wiki/Example_Circuit
source: https://en.wikipedia.org/wiki/List_of_Formula_One_circuits#Circuits
---
Info.
```
