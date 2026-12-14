// Usage: npm run brand
// Renders the app icons from public/favicon.svg, and public/og-image.png (1200 × 630)
// from the circuit data and the site's typeface in headless Chrome.
// CHROME picks another Chrome binary.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { compile, GAP, lapPath, MARGIN, parseTrack, straighten, unit } from "../src/circuit.ts";
import { orderTracks } from "../src/state.ts";

const root = new URL("../", import.meta.url);
const file = (path) => new URL(path, root).pathname;
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const favicon = readFileSync(file("public/favicon.svg"));
for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
  await sharp(favicon, { density: 72 * (size / 32) }).resize(size, size).png().toFile(file(`public/${name}`));
  console.log(`public/${name}`);
}

// The current calendar, drawn the way the site draws them.
const tracks = orderTracks(
  readdirSync(file("src/tracks"))
    .map((f) => parseTrack(f.slice(0, -3), readFileSync(file(`src/tracks/${f}`), "utf8")))
    .filter((t) => t.enabled && t.layout && t.status === "current"),
).slice(0, 12);
const cells = tracks
  .map((track) => {
    const circuit = compile(track);
    const lap = straighten(circuit);
    const crop = (MARGIN - 1) * GAP;
    const w = circuit.width * GAP - crop * 2;
    const h = circuit.height * GAP - crop * 2;
    const stroke = Math.max(w, h) / 34;
    return `<svg viewBox="${crop} ${crop} ${w} ${h}"><path d="${lapPath(lap)}" stroke-width="${stroke.toFixed(1)}"/><circle cx="${unit(lap[0][0])}" cy="${unit(lap[0][1])}" r="${stroke.toFixed(1)}"/></svg>`;
  })
  .join("");
const mark = favicon.toString().replace("<svg ", '<svg class="mark" ');

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: "Hubot Sans"; src: url("${new URL("src/fonts/hubot-sans.woff2", root)}") format("woff2"); font-weight: 200 900; font-stretch: 75% 125%; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; display: grid; grid-template-columns: 500px 1fr; gap: 36px; padding: 64px 64px 64px 72px;
  background: #0e0f12 radial-gradient(circle, #2c2e35 1.2px, transparent 1.4px) 0 0 / 14px 14px; color: #f6f5f1; font-family: "Hubot Sans", sans-serif; }
.copy { display: flex; flex-direction: column; }
.mark { width: 84px; height: 84px; }
h1 { margin-top: auto; font-size: 128px; font-weight: 800; font-stretch: 78%; line-height: 0.86; letter-spacing: -0.01em; text-transform: uppercase; }
h1 span { color: #e10600; }
p { margin-top: 28px; font-size: 27px; line-height: 1.3; color: #b8b8bf; text-wrap: balance; }
small { display: block; margin-top: 18px; font-size: 16px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8a93; }
.grid { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: 26px 22px; align-content: center; }
.grid svg { width: 100%; height: 100%; max-height: 130px; fill: none; stroke: #f6f5f1; stroke-linejoin: round; stroke-linecap: round; overflow: visible; }
.grid circle { fill: #e10600; stroke: none; }
</style>
<div class="copy">${mark}<h1><span>F1</span><br>Circuits</h1><p>Every Formula One circuit, drawn on a dot grid.</p><small>Current · Former · Future</small></div>
<div class="grid">${cells}</div>`;

mkdirSync(file("shots"), { recursive: true });
writeFileSync(file("shots/og-image.html"), html);
execFileSync(chrome, ["--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=3000", `--screenshot=${file("public/og-image.png")}`, `file://${file("shots/og-image.html")}`], { stdio: "ignore" });
console.log("public/og-image.png");
