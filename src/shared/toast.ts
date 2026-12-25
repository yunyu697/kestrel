// The one-shot notice channel, shared by both windows.
//
// A toast is the only feedback surface that does not live in the layout: it
// appears over everything, holds, and leaves. That is exactly why its three
// readings have to be defined in one place — the launcher and the settings
// window both show it, and when each window owned its own copy the two drifted
// (same 1.6 s hold for "已复制路径" and "保存失败", same dark pill, no glyph), so
// a failure read as a confirmation unless you happened to read the sentence.
//
// The paint lives in theme.css next to these numbers; `test:styles` fails if the
// exit time and `--dur-fast` differ or if either window stops using this module.

export type ToastKind = "ok" | "warn" | "bad";

/** How long the toast spends leaving before its node is dropped. Mirrors
 *  `--dur-fast`: CSS runs the exit, this only decides when the element may be
 *  unmounted. */
export const TOAST_EXIT_MS = 120;

/** How long each reading holds before it starts leaving. A failure is worth
 *  nearly twice a confirmation: by the time the eye gets out of the list and to
 *  the bottom edge, 1.6 s is already gone. */
export const TOAST_HOLD: Record<ToastKind, number> = {
  ok: 1600,
  warn: 2400,
  bad: 3200,
};

/** The glyph that says which of the three this is before the sentence is read. */
export const TOAST_ICON: Record<ToastKind, "check" | "info" | "close"> = {
  ok: "check",
  warn: "info",
  bad: "close",
};
