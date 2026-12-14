// Usage: npm run circuit [-- slug ...]
// Compiles each track's minimator layout, reports closure and size, and
// renders shots/<slug>.png for the slugs named (all tracks report only).
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import sharp from "sharp";
import { compile, parseTrack, svg } from "../src/circuit.ts";

const dir = new URL("../src/tracks/", import.meta.url);
const named = process.argv.slice(2);
const slugs = named.length ? named : readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();
let failed = 0;

for (const slug of slugs) {
  const track = parseTrack(slug, readFileSync(new URL(`${slug}.md`, dir), "utf8"));
  if (!track.layout) {
    console.log(`·  ${slug}: no layout yet`);
    continue;
  }
  try {
    const c = compile(track);
    const size = `${c.width}×${c.height} dots, ${c.segments.length} elements, ${c.distance.toFixed(1)} dots long, ${c.metresPerDot.toFixed(1)} m/dot`;
    if (c.closed) console.log(`✓  ${slug}: ${size}`);
    else {
      failed++;
      console.log(`✗  ${slug}: NOT CLOSED, ends at [${c.end}] heading ${c.endHeading}; must end at [0,0] heading ${c.heading}. ${size}`);
    }
    if (named.length) {
      mkdirSync(new URL("../shots/", import.meta.url), { recursive: true });
      const file = new URL(`../shots/${slug}.png`, import.meta.url).pathname;
      await sharp(Buffer.from(svg(c, { paper: "#fff" })))
        .resize({ width: 1400, height: 1400, fit: "inside" })
        .png()
        .toFile(file);
      console.log(`   → ${file}`);
    }
  } catch (error) {
    failed++;
    console.log(`✗  ${slug}: ${error.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
