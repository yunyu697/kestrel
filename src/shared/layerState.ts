// A layer that goes away also has a beat: the scrim, the panel and the row that
// opened it used to vanish in the frame `setX(null)` landed. Entrance had
// `fade-in` / `pop-in` since 1.7.31; leaving had nothing, so every Escape, every
// click on the dimmed plane and every 取消 was a cut.
//
// The state itself stays the source of truth — this only delays the write by
// `--dur-exit` so the element is still in the tree while it plays out. Three
// things it has to get right:
//   * `still()` (reduced motion / `data-anim="off"`) must skip the wait, not
//     shorten it: a 1 ms transition with a 94 ms timer still freezes the layer.
//   * A window reset (`launcher://shown`, `quickswitch://show`) is not a
//     dismissal. Those paths call `reset()` so the layer is gone before the
//     window is shown, without a ghost fading over the freshly painted card.
//   * Re-opening while the exit is still running must win: `set(truthy)` cancels
//     the timer, otherwise the pending commit closes the layer the user just
//     opened.
//   * Closing while the *entrance* is still running must leave from where the
//     layer is, not from the settled frame — the keyframes only name their end
//     state, so the CSS exit would start at opacity 1. `exitFromHere` (below)
//     takes that flight over.
//   * Closing *again* while that exit is running must land at once: the beat
//     already committed to the dismissal, so a second click on the same entrance
//     is 「别等了，马上关」 — never a cancel. Swallowing it while `busy` was a dead
//     button for the length of the beat (batch X: click at 590, gone at 707).
//
// Measured reason to keep the timer off the render path: the dismissed node owns
// focus. Unmounting it in the same tick as the click is what makes Vim-style
// keyboard users lose the caret; the beat gives the caller a frame to put it
// back.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { exitFromHere, exitMs, opacitySnapshot, still } from "./motion";

/** Same calling convention as a `useState` setter, minus the close shortcut. */
export type LayerSet<T> = (next: SetStateAction<T | null>) => void;

/**
 * `[value, set, leaving, reset]`.
 *
 * `set(null)` (or `set(false)` for a boolean layer) plays the exit beat and then
 * commits. Any other value lands immediately. `reset()` skips the beat — use it
 * for resets that happen while the window is parked, never for a user gesture.
 * Write `leaving` to `data-leaving` on the scrim so the CSS can pick the exit
 * frame.
 */
export function useLayerState<T>(
  initial: T | null,
): [T | null, LayerSet<T>, boolean, (next?: T | null) => void] {
  const [value, setValue] = useState<T | null>(initial);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | null>(null);
  const busy = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    busy.current = false;
  }, []);

  useEffect(() => cancel, [cancel]);

  // The exit keyframes state only their end frame, so the CSS animation starts
  // from the element's base opacity (1) rather than from whatever the entrance
  // had reached. A layer dismissed inside its own entrance would brighten first
  // and then fade — measured on 1.26.0: 0.764 → 1.000 on the next frame. Every
  // node that just took `data-leaving` is handed to `exitFromHere`, which flies
  // it away from where it actually is. Idempotent, so a second layer leaving in
  // the same beat costs nothing.
  //
  // `held` is filled by the close path *before* `setLeaving(true)` renders: by
  // the time this effect runs the exit rule has already claimed the property, so
  // a read here would be 1.000 and the flight would be skipped (measured on a
  // 1.27.0 build).
  const held = useRef(new Map<Element, number>());
  useEffect(() => {
    if (!leaving) return;
    const from = held.current;
    document.querySelectorAll<HTMLElement>('[data-leaving="true"]').forEach((el) => exitFromHere(el, from.get(el)));
  }, [leaving]);

  const commit = useCallback(
    (next?: T | null) => {
      cancel();
      setLeaving(false);
      setValue(next ?? null);
    },
    [cancel],
  );

  const set = useCallback<LayerSet<T>>(
    (next) => {
      // Function form is only ever used for in-place edits (`idx`, `name`), never
      // to close — let React own it.
      if (typeof next === "function") {
        setValue(next as (prev: T | null) => T | null);
        return;
      }
      if (next === null || next === false) {
        // Closing an already-closing layer means "now", not "never mind": the
        // exit beat has already committed to the dismissal, so a second click
        // on the same entrance cannot mean its opposite. Swallowing it (the
        // 1.27.0 shape, `if (busy.current) return`) left the click dead for the
        // rest of the beat — measured in batch X: click at t=590, layer gone at
        // t=707, 117 ms of a button that does nothing.
        if (busy.current) {
          commit(null);
          return;
        }
        if (still()) {
          commit(null);
          return;
        }
        busy.current = true;
        held.current = opacitySnapshot();
        setLeaving(true);
        timer.current = window.setTimeout(() => {
          timer.current = null;
          busy.current = false;
          setLeaving(false);
          setValue(null);
        }, exitMs() + 24);
        return;
      }
      commit(next as T);
    },
    [commit],
  );

  return [value, set, leaving, commit];
}
