// A block that is opened and closed in place: preset groups, the exclude list,
// a release's notes, a minor line, the release archive.
//
// Every one of them used to be `{open && <div …>}` — a mount. The chevron above
// them already turned over `--dur` (190 ms) while the body arrived in the same
// frame, so the arrow announced a change its own box had already finished, and
// the cards below the group were shoved down by however tall the body was, in
// one frame. Measured on the 1.20.0 build (settings, first group, CDP at every
// frame): 42 px → 304 px in a single write, 0 ms of motion, while the chevron's
// turn was still running.
//
// The fix is a height beat, not an entrance: `grid-template-rows: 0fr → 1fr`
// on a wrapper whose child clips its overflow. The row count and the content
// are unchanged, so nothing inside re-lays-out mid-beat; only the track grows.
//
// The children stay mounted on purpose:
//   * a mount/unmount pair needs a timer to hold the node on stage while it
//     closes, and a timer that outlives the component is exactly how 「松手了」
//     gets recorded as a boolean and then reads wrong on the next open;
//   * a collapsed panel is a fixed, small amount of DOM (a few rows per group),
//     unlike the launcher's list which is virtualised, so keeping it costs
//     nothing a user can feel;
//   * an existing node means the attribute flip is the only change, so the
//     transition runs in both directions with no first-frame setup.
// Collapsed content is `inert`, so Tab and the accessibility tree skip it
// instead of walking into a 0 fr tall box.
//
// Reduced motion and `data-anim="off"` are honoured by the global rules in
// theme.css (transition-duration: 1ms), so the box still ends up at the right
// height; only the scroll-into-view below has to be told to skip its walk.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { layerMs, rowIntoView, still, walkTo } from "./motion";

/** The nearest ancestor that actually scrolls, or null when nothing does. */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

export function Collapse({
  open,
  className,
  children,
}: {
  open: boolean;
  /** Extra class for the wrapper — use it to keep a cell's own padding/margins. */
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);

  // `inert` is set as an attribute rather than as a prop: React 18 does not know
  // the attribute, and passing it through would render `inert="false"`, which is
  // still inert.
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    if (open) el.removeAttribute("inert");
    else el.setAttribute("inert", "");
  }, [open]);

  // A group that opens below the fold would grow out of sight: the head the user
  // just clicked stays where it was and the rows land off-screen. Wait for the
  // height beat to finish, then bring the box's far edge into view on the same
  // beat the box grew on.
  useEffect(() => {
    if (!open) return;
    const el = box.current;
    if (!el) return;
    const port = scrollParent(el);
    if (!port) return;
    const ms = still() ? 0 : layerMs() + 24;
    const t = window.setTimeout(() => {
      const target = rowIntoView(port, el, 0);
      if (target !== null) walkTo(port, target, layerMs());
    }, ms);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
    <div
      className={className ? `collapse ${className}` : "collapse"}
      data-open={open ? "true" : "false"}
      ref={box}
    >
      <div className="collapse-in" ref={inner}>
        {children}
      </div>
    </div>
  );
}
