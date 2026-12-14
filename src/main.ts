import "./style.css";
import { GAP, lapPath, MARGIN, svg as standaloneSvg, unit } from "./circuit.ts";
import { mountIcons } from "./icons.ts";
import { createStage } from "./stage.ts";
import { entries } from "./tracks.ts";
import { countries, indexFromHash, kilometres, matches, NO_FILTER, STATUS_LABEL, STATUS_ORDER, swipe, wrap, type Filter, type Status } from "./state.ts";

function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (!result) throw Error(`Missing element: ${id}`);
  return result as T;
}
const text = (id: string, value: string) => (element(id).textContent = value);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const pad = (n: number) => String(n).padStart(2, "0");

if (!entries.length) {
  element("empty").hidden = false;
  document.body.classList.add("is-empty");
  throw Error("No circuits with a layout yet");
}

const stageSvg = document.getElementById("stage") as unknown as SVGSVGElement;
const index = element<HTMLDialogElement>("index");
const count = entries.length;
const events = new AbortController();
const on = <T extends EventTarget>(target: T, name: string, handler: (event: any) => void) => target.addEventListener(name, handler, { signal: events.signal });

let current = indexFromHash(location.hash, entries.map((e) => e.track.slug));
// The numbers on show, so a morph can tick them from where they are to where they go.
const shown = { metres: 0, turns: 0, scale: 0 };
let goal = { ...shown };
let origin = { ...shown };

const stage = createStage({
  svg: stageSvg,
  canvas: element<HTMLCanvasElement>("dots"),
  frame: element("frame"),
  onTick(eased) {
    const at = (key: keyof typeof shown) => origin[key] + (goal[key] - origin[key]) * eased;
    shown.metres = at("metres");
    shown.turns = at("turns");
    shown.scale = at("scale");
    text("length", kilometres(shown.metres));
    text("turns", String(Math.round(shown.turns)));
    text("scale", shown.scale.toFixed(1));
  },
});
mountIcons();

// Direction hint for the details transition: "next" slides in from the right.
function transition(update: () => void, direction: number) {
  if (!document.startViewTransition || motion.matches) return update();
  document.documentElement.dataset.direction = direction < 0 ? "previous" : "next";
  // A newer transition skipping this one is normal when keys repeat, not an error.
  const view = document.startViewTransition(update);
  for (const done of [view.ready, view.finished, view.updateCallbackDone]) done.catch(() => {});
}

function renderDetails() {
  const { track, circuit } = entries[current];
  const prev = entries[wrap(current - 1, count)].track;
  const next = entries[wrap(current + 1, count)].track;
  text("position", `${pad(current + 1)} / ${pad(count)}`);
  const status = element("status");
  status.textContent = STATUS_LABEL[track.status];
  status.dataset.status = track.status;
  text("track-title", track.title);
  const longest = Math.max(...track.title.split(/[\s-]+/).map((word) => word.length));
  element("track-title").style.setProperty("--longest", String(longest));
  text("place", track.location);
  text("direction", track.direction);
  text("body", track.body);
  text("previous-name", prev.title);
  text("next-name", next.title);
  element("previous").setAttribute("aria-label", `Previous circuit: ${prev.title}`);
  element("next").setAttribute("aria-label", `Next circuit: ${next.title}`);
  const link = element<HTMLAnchorElement>("wikipedia");
  link.hidden = !track.url;
  link.href = track.url ?? "";
  link.setAttribute("aria-label", `${track.title} on Wikipedia (opens in a new tab)`);
  const summary = `${track.title}, ${track.location}. ${kilometres(track.length)} kilometres, ${track.turns} turns, ${track.direction.toLowerCase()}. Drawn at ${circuit.metresPerDot.toFixed(1)} metres per dot.`;
  text("stage-title", track.title);
  text("stage-desc", `${summary} The lap is drawn with minimator on a dot grid; a red mark shows the start line and an arrow the direction of travel.`);
  text("announce", `${current + 1} of ${count}: ${summary}`);
  document.title = `${track.title} · F1 Circuits`;
  for (const card of index.querySelectorAll<HTMLElement>("[aria-current]")) card.removeAttribute("aria-current");
  index.querySelector(`[data-slug="${track.slug}"]`)?.setAttribute("aria-current", "true");
}

function select(next: number, { animate = true, replace = true } = {}) {
  const target = wrap(next, count);
  if (target === current) return;
  const direction = Math.sign(next - current) || 1;
  const { circuit, track } = entries[target];
  const motionOn = animate && !motion.matches;
  current = target;
  origin = { ...shown };
  goal = { metres: track.length, turns: track.turns, scale: circuit.metresPerDot };
  transition(renderDetails, direction);
  stage.show(entries[current], motionOn);
  if (replace) history.replaceState(null, "", `#${track.slug}`);
}
const go = (step: number) => select(current + step);

// Index dialog: every track's thumbnail is drawn from the same circuit data.
function thumbnail({ circuit, lap }: (typeof entries)[number]) {
  const crop = (MARGIN - 1) * GAP;
  const w = circuit.width * GAP - crop * 2;
  const h = circuit.height * GAP - crop * 2;
  const stroke = Math.max(circuit.thickness, Math.max(w, h) / 24);
  const [sx, sy] = lap[0];
  return `<svg viewBox="${crop} ${crop} ${w} ${h}" aria-hidden="true" focusable="false"><path d="${lapPath(lap)}" fill="none" stroke-width="${stroke.toFixed(1)}"/><circle cx="${unit(sx)}" cy="${unit(sy)}" r="${(stroke * 0.9).toFixed(1)}"/></svg>`;
}

const GROUP_TITLE: Record<Status, string> = { current: "Current calendar", future: "Future", former: "Former" };
index.querySelector<HTMLElement>("#index-body")!.innerHTML = STATUS_ORDER.map((status) => {
  const cards = entries
    .map((entry, i) => ({ entry, i }))
    .filter(({ entry }) => entry.track.status === status)
    .map(({ entry, i }) => {
      const { track } = entry;
      return `<a class="card" href="#${track.slug}" data-slug="${track.slug}" data-index="${i}">${thumbnail(entry)}<span class="card-title">${track.title}</span><span class="card-meta">${track.country} · ${(track.length / 1000).toFixed(2)} km</span></a>`;
    })
    .join("");
  return cards ? `<section class="group" data-status="${status}"><h3>${GROUP_TITLE[status]}</h3><div class="cards">${cards}</div></section>` : "";
}).join("");
const cards = [...index.querySelectorAll<HTMLAnchorElement>(".card")];
const search = element<HTMLInputElement>("search");
const countrySelect = element<HTMLSelectElement>("country");
countrySelect.insertAdjacentHTML("beforeend", countries(entries.map((e) => e.track)).map((c) => `<option>${c}</option>`).join(""));

function applyFilter() {
  const filter: Filter = {
    ...NO_FILTER,
    query: search.value,
    country: countrySelect.value,
    status: (index.querySelector<HTMLInputElement>("input[name=status]:checked")?.value ?? "all") as Filter["status"],
  };
  let visible = 0;
  for (const card of cards) {
    const show = matches(entries[Number(card.dataset.index)].track, filter);
    card.hidden = !show;
    if (show) visible++;
  }
  text("count", visible === count ? `${count} circuits` : `${visible} of ${count} circuits`);
  index.classList.toggle("is-empty", visible === 0);
}
on(element("filters"), "input", applyFilter);
on(element("filters"), "change", applyFilter);
applyFilter();

function openIndex() {
  if (index.open) return;
  index.showModal();
  search.select();
  index.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
}
on(element("open-index"), "click", openIndex);
on(element("close-index"), "click", () => index.close());
on(index, "click", (event: MouseEvent) => {
  // The backdrop is the dialog itself; the card links close it.
  if (event.target === index || (event.target as Element).closest(".card")) index.close();
});

on(element("previous"), "click", () => go(-1));
on(element("next"), "click", () => go(1));
on(window, "hashchange", () => {
  const next = indexFromHash(location.hash, entries.map((e) => e.track.slug));
  if (next !== current) select(next, { replace: false });
});

on(element("download"), "click", () => {
  const { track, circuit } = entries[current];
  const url = URL.createObjectURL(new Blob([standaloneSvg(circuit)], { type: "image/svg+xml" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${track.slug}.svg` });
  link.click();
  URL.revokeObjectURL(url);
});

const typing = (target: EventTarget | null) => target instanceof HTMLElement && target.closest("input, select, textarea, [contenteditable]") !== null;
on(document, "keydown", (event: KeyboardEvent) => {
  if (event.metaKey || event.ctrlKey || event.altKey || index.open || typing(event.target)) return;
  if (event.key === "ArrowRight") go(1);
  else if (event.key === "ArrowLeft") go(-1);
  else if (event.key === "Home") select(0);
  else if (event.key === "End") select(count - 1);
  else if (event.key === "/" || event.key === "i") openIndex();
  else return;
  event.preventDefault();
});

// Swipe left for the next circuit, right for the previous.
const main = element("main");
let touch: { x: number; y: number } | undefined;
on(main, "pointerdown", (event: PointerEvent) => {
  touch = event.pointerType === "mouse" ? undefined : { x: event.clientX, y: event.clientY };
});
on(main, "pointerup", (event: PointerEvent) => {
  if (touch) go(-swipe(event.clientX - touch.x, event.clientY - touch.y));
  touch = undefined;
});
on(main, "pointercancel", () => (touch = undefined));

let resizeFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => stage.resize());
}).observe(element("frame"));
on(matchMedia("(prefers-color-scheme: dark)"), "change", () => stage.repaint());

// First paint: details at once, the circuit grows in once fonts have settled the layout.
origin = { ...shown };
goal = { metres: entries[current].track.length, turns: entries[current].track.turns, scale: entries[current].circuit.metresPerDot };
renderDetails();
stage.resize();
stage.show(entries[current], !motion.matches);
