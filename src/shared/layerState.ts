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
//
// Measured reason to keep the timer off the render path: the dismissed node owns
// focus. Unmounting it in the same tick as the click is what makes Vim-style
// keyboard users lose the caret; the beat gives the caller a frame to put it
// back.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { exitMs, still } from "./motion";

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
        if (busy.current) return;
        if (still()) {
          commit(null);
          return;
        }
        busy.current = true;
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
