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
location: Place Name, Country Name
city: City Name
country: Country Name
direction: Clockwise
length: 5793
turns: 11
status: current
enabled: true
url: https://en.wikipedia.org/wiki/Example_Circuit
---
Info.
```
