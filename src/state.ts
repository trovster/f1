// Pure browsing logic: ordering, filtering, wrapping and gestures. No DOM.
import type { Track } from "./circuit.ts";

export type Status = Track["status"];
export interface Filter {
  query: string;
  status: Status | "all";
  country: string;
}
export const NO_FILTER: Filter = { query: "", status: "all", country: "" };

// The calendar first, what is coming next, then history.
export const STATUS_ORDER: readonly Status[] = ["current", "future", "former"];
export const STATUS_LABEL: Record<Status, string> = {
  current: "Current",
  future: "Future",
  former: "Former",
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

// Current, then future, then former; alphabetical (accent-blind) inside each.
export function orderTracks<T extends Pick<Track, "status" | "title">>(items: readonly T[]): T[] {
  return [...items].sort(
    (a, b) =>
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      fold(a.title).localeCompare(fold(b.title)),
  );
}

type Searchable = Pick<Track, "title" | "location" | "city" | "country" | "status">;

// Every word typed must appear somewhere in the track's text.
export function matches(track: Searchable, filter: Filter): boolean {
  if (filter.status !== "all" && track.status !== filter.status) return false;
  if (filter.country && track.country !== filter.country) return false;
  const haystack = fold(`${track.title} ${track.location} ${track.city} ${track.country} ${track.status}`);
  return fold(filter.query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

export const countries = (items: readonly Pick<Track, "country">[]) =>
  [...new Set(items.map((item) => item.country))].sort((a, b) => fold(a).localeCompare(fold(b)));

export const wrap = (index: number, count: number) => (((index % count) + count) % count);

// "#silverstone-circuit" → its index, or 0 when the hash names nothing.
export const indexFromHash = (hash: string, slugs: readonly string[]) =>
  Math.max(0, slugs.indexOf(decodeURIComponent(hash.replace(/^#/, ""))));

export const kilometres = (metres: number) => (metres / 1000).toFixed(3);

// A mostly horizontal drag past the threshold: -1 → next (swipe left), 1 → previous, 0 → nothing.
export function swipe(dx: number, dy: number, threshold = 48): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? -1 : 1;
}
