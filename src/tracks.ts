import { compile, parseTrack, straighten, type Circuit, type Point, type Track } from "./circuit.ts";
import { orderTracks } from "./state.ts";

export interface Entry {
  track: Track;
  circuit: Circuit;
  lap: Point[]; // the drawing as shown: staircased diagonals straightened
}

const files = import.meta.glob<string>("./tracks/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

// Tracks with no layout yet, or one that fails to compile or close, are left out.
const circuits = new Map<Track, Circuit>();
for (const [path, source] of Object.entries(files)) {
  try {
    const track = parseTrack(path.replace(/^.*\/(.*)\.md$/, "$1"), source);
    const circuit = track.enabled === false ? undefined : compile(track);
    if (circuit?.closed) circuits.set(track, circuit);
  } catch {
    // skipped on purpose: a bad layout must never take the site down
  }
}

export const entries: Entry[] = orderTracks([...circuits.keys()]).map((track) => ({
  track,
  circuit: circuits.get(track)!,
  lap: straighten(circuits.get(track)!),
}));
