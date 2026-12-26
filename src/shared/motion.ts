// Shared beat for anything the UI has to move itself: the launcher's scroll
// port, the settings page's page swap, and rows giving up their place.
//
// Everything here reads the same tokens the stylesheets animate with, so a skin
// that retunes a beat retunes these too, and `data-anim="off"` /
// `prefers-reduced-motion` stop all of it.
//
// Measured before the scroll half existed (1.10.0, CDP): pressing ↓ moved the
// selection tint with a 120 ms background transition while `scrollIntoView` had
// already teleported the port in the same frame — the row the user was being
// told to look at arrived before the mark that pointed at it. `behavior:
// "smooth"` is not the fix: its duration is the browser's (~300 ms, its own
// curve) and ignores both the beat tokens and the reduced-motion setting.

const FALLBACK_FAST_MS = 120;
const FALLBACK_EXIT_MS = 70;
const FALLBACK_LAYER_MS = 190;
const FALLBACK_SLOW_MS = 280;
const FALLBACK_INTERRUPT_MS = 90;
const FALLBACK_SLIDE_PX = 8;

/**
 * A duration token, in ms. The unit matters: the computed value of a custom
 * property is normalised, so `--dur-fast: 120ms` reads back as `".12s"`.
 * `parseFloat` alone turns that into 0.12, i.e. a 0.12 ms walk — measured on
 * the 1.11.0 build, the port jumped 39 px in the first frame and the whole
 * beat was invisible.
 */
function readMs(token: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const m = /^([\d.]+)\s*(ms|s)?$/.exec(raw);
  if (!m) return fallback;
  const n = Number.parseFloat(m[1]);
  const ms = m[2] === "s" ? n * 1000 : n;
  return Number.isFinite(ms) && ms > 0 ? ms : fallback;
}

/** Pointer-level acknowledgement; also the length of a scroll step. */
export function beatMs(): number {
  return readMs("--dur-fast", FALLBACK_FAST_MS);
}

/** An element giving up its state — a row leaving the list. */
export function exitMs(): number {
  return readMs("--dur-exit", FALLBACK_EXIT_MS);
}

/**
 * A whole layer arriving — a panel, a settings page. Anything that has to land
 * on the same beat as the layer it lives in reads this instead of `beatMs()`:
 * a restore that finishes a third of a beat early reads as the content sliding
 * under a page that is still fading in.
 */
export function layerMs(): number {
  return readMs("--dur", FALLBACK_LAYER_MS);
}

/**
 * A walk that has to be watched deliberately. `--dur-slow` exists for exactly
 * this and had no user until now: 120 ms is the right beat for stepping one row,
 * and the wrong one for crossing a whole list. Measured on the 1.19.0 build, End
 * in the 237-row app browser moved the port 8,331 px in nine writes over 128 ms,
 * with one frame carrying 4,586 px — that is a strobe, not a walk. On 1.20.0 the
 * same key takes 19 writes over 284 ms and the worst frame carries 1,930 px. The
 * first frames still move fast: `--ease-soft` is front-loaded, so a long walk
 * leaves the gate in a hurry and lands slowly. The band is per viewport, not a
 * fixed pixel budget, because "far" means "more than what is on screen".
 */
export function slowMs(): number {
  return readMs("--dur-slow", FALLBACK_SLOW_MS);
}

/**
 * An arrival that lands on top of one still in flight. Shorter than `layerMs()`
 * because the takeover starts from wherever the last one had got to, not from
 * its start line — see `takeOver()`.
 */
export function interruptMs(): number {
  return readMs("--dur-interrupt", FALLBACK_INTERRUPT_MS);
}

/**
 * A length token in px, for the few places that have to build a transform string
 * instead of letting a stylesheet write one (`--slide-panel`).
 */
export function lengthOf(token: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const m = /^(-?[\d.]+)px$/.exec(raw);
  const n = m ? Number.parseFloat(m[1]) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
}

/**
 * A curve token, verbatim, for the Web Animations API. Transitions read curves
 * from the stylesheet themselves; a flight built in script has to be handed the
 * same string or the two halves of one motion pull apart.
 */
export function curveOf(token: string, fallback: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return raw || fallback;
}

/** Tokens are cubic-bezier(); solve x → t, then read y. */
export function easing(): (t: number) => number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--ease-soft").trim();
  const m = /cubic-bezier\(([^)]+)\)/.exec(raw);
  if (!m) return (t) => t;
  const [x1, y1, x2, y2] = m[1].split(",").map((v) => Number.parseFloat(v));
  if (![x1, y1, x2, y2].every((v) => Number.isFinite(v))) return (t) => t;
  const curve = (t: number, a: number, b: number) => {
    const u = 1 - t;
    return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
  };
  return (p) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = p;
    for (let i = 0; i < 20; i++) {
      const x = curve(t, x1, x2);
      if (Math.abs(x - p) < 1e-4) break;
      if (x < p) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return curve(t, y1, y2);
  };
}

/** Motion is off for either of the two reasons the app already honours. */
export function still(): boolean {
  return (
    document.documentElement.dataset.anim === "off" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

let frame = 0;
let flight: Animation | null = null;

/**
 * Fly `el` from wherever it currently is to its resting state, on one beat.
 *
 * The whole point is the word *currently*. A CSS `animation` restarted on a
 * shared element (the launcher's `.body`, which every panel reuses) always
 * begins at its `from` frame, so a second panel swap 60 ms into the first one
 * snapped the half-arrived body back to opacity 0 and pushed it out to the slide
 * offset again — measured on the 1.25.0 build: interrupted at 0.855 / 1.16 px,
 * next frame 0 / −8 px, i.e. a full flash. A flight built in script can start
 * from the live computed values instead: a running flight is taken over at its
 * current position (`interruptMs()`), a body at rest starts from the slide
 * offset on `layerMs()`.
 *
 * `offsetPx` is the side the panel lives on: `--slide-panel` with the sign the
 * direction asks for. Fill is `none`, so nothing keeps a composited layer once
 * the beat is over.
 */
export function arriveFlight(el: HTMLElement, offsetPx: number, curveToken = "--ease"): void {
  const cs = getComputedStyle(el);
  const wasFlying = flight !== null && flight.playState === "running";
  // Read before cancelling: after `cancel()` the element is back to its
  // stylesheet state, which is exactly the value that caused the flash.
  const here = { opacity: Number(cs.opacity), transform: cs.transform };
  flight?.cancel();
  flight = null;
  if (still()) return;
  const from = wasFlying
    ? { opacity: here.opacity, transform: here.transform === "none" ? "none" : here.transform }
    : { opacity: 0, transform: `translateX(${offsetPx}px)` };
  flight = el.animate([from, { opacity: 1, transform: "none" }], {
    duration: wasFlying ? interruptMs() : layerMs(),
    easing: curveOf(curveToken, "cubic-bezier(0.16, 1, 0.3, 1)"),
    fill: "none",
  });
}

/**
 * Walk `port` to `target` over one beat, replacing any walk already in flight.
 * Holding ↓ fires a step per keypress; queueing one animation per step would
 * leave the list drifting after the keys stop, so the newest destination wins.
 */
export function glideTo(port: HTMLElement, target: number): void {
  const limit = Math.max(0, port.scrollHeight - port.clientHeight);
  const to = Math.max(0, Math.min(limit, target));
  // One row is a step; more than a screen is travel. Both get a walk, on
  // different beats — see `slowMs`. Anything shorter than half a pixel is not a
  // walk at all.
  const far = Math.abs(to - port.scrollTop) > port.clientHeight;
  walkTo(port, to, far ? slowMs() : beatMs());
}

/**
 * Walk `port` to an already-clamped `target` over exactly `ms`, replacing any
 * walk in flight. The caller picks the beat when it knows which one belongs to
 * the gesture — a page restore travels on the layer's beat, not on the
 * pointer-level one.
 */
export function walkTo(port: HTMLElement, target: number, ms: number): void {
  if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  const limit = Math.max(0, port.scrollHeight - port.clientHeight);
  const to = Math.max(0, Math.min(limit, target));
  const from = port.scrollTop;
  const delta = to - from;
  if (Math.abs(delta) < 0.5) return;
  if (still()) {
    port.scrollTop = to;
    return;
  }
  const ease = easing();
  const start = performance.now();
  const step = (now: number) => {
    const p = Math.min(1, (now - start) / ms);
    port.scrollTop = from + delta * ease(p);
    if (p < 1) frame = requestAnimationFrame(step);
    else frame = 0;
  };
  frame = requestAnimationFrame(step);
}

/**
 * Where `scrollIntoView({ block: "nearest" })` would put the port, plus the
 * sticky-label budget: a jump that lands a row flush with the port's top edge
 * puts it under the letter band, which is what the old extra 8 px correction in
 * the launcher was patching after the fact. Computed before the scroll instead,
 * so the walk has one destination and never overshoots then snaps back.
 */
export function rowIntoView(
  port: HTMLElement | null,
  row: HTMLElement | null,
  band = 0,
): number | null {
  if (!port || !row) return null;
  const p = port.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const topEdge = p.top + band;
  let target = port.scrollTop;
  if (r.top < topEdge) target += r.top - topEdge;
  else if (r.bottom > p.bottom) target += r.bottom - p.bottom;
  const limit = Math.max(0, port.scrollHeight - port.clientHeight);
  return Math.max(0, Math.min(limit, target));
}

/** Convenience: compute and walk in one call. */
export function glideRowIntoView(
  port: HTMLElement | null,
  row: HTMLElement | null,
  band = 0,
): void {
  const target = rowIntoView(port, row, band);
  if (target !== null && port) glideTo(port, target);
}

/**
 * Take a row out of a list the way it arrived: collapse its height and fade it
 * over `--dur-exit`, then let the caller drop the data.
 *
 * Removing the row first and letting the list snap would make every row below
 * jump by a row height in one frame — the same churn the entrance beat exists to
 * avoid, at the other end of a row's life. These rows are 1–2 lines tall, so the
 * height is measured once and written back as a start value; no token can stand
 * in for it.
 */
export function exitRow(el: HTMLElement | null, done: () => void): void {
  if (!el || still()) {
    done();
    return;
  }
  const ms = exitMs();
  const height = el.offsetHeight;
  el.dataset.leaving = "true";
  el.style.maxHeight = `${height}px`;
  // Flush the start value before the change, or both writes land in one style
  // recalc and the transition has nothing to interpolate from.
  void el.offsetHeight;
  requestAnimationFrame(() => {
    el.style.maxHeight = "0px";
  });
  window.setTimeout(done, ms + 24);
}

