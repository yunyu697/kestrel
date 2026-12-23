// The update job, shared by every panel that can show it.
//
// Three surfaces offer the same download: the banner in the launcher (also used
// by the Quick Switch card, which is a second webview), and the settings page.
// When the job lived in each panel's own `useState`, the numbers only existed in
// the one that had been clicked: the other one kept offering 「更新」, and hiding
// the launcher (or closing the card) and opening it again mounted a fresh panel
// that had never heard of the running transfer — the progress card was gone
// while the file kept downloading.
//
// Two things fix that, and both are needed:
//   - the backend answers `update_state` with the job it is running, so a panel
//     that just mounted can render it instead of waiting for the next event;
//   - the state lives here, once per webview, so every panel in this window
//     reads the same object and a remount is a re-subscribe, not a reset.

import { listen } from "@tauri-apps/api/event";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { api } from "./api";
import { t } from "./i18n";
import type { UpdateProgress } from "./types";

let current: UpdateProgress | null = null;
let listening = false;
let dispose: UnlistenFn | null = null;
/** The installer was handed over in this process; never stage a second one. */
let handedOver = false;

const subscribers = new Set<() => void>();

function emitChange() {
  for (const fn of [...subscribers]) fn();
}

/**
 * Take a state from the backend.
 *
 * `canceled` and `idle` are dropped rather than stored: no file was produced,
 * and the panel should be back to 「更新 / 仅下载」 instead of a card about a
 * transfer that is not running any more. `idle` is what the backend announces
 * when a finished job is dismissed in another window.
 */
function commit(next: UpdateProgress | null) {
  const state = next && next.status !== "canceled" && next.status !== "idle" ? next : null;
  const prev = current;
  current = state;
  if (
    prev?.id !== state?.id ||
    prev?.status !== state?.status ||
    prev?.received !== state?.received ||
    prev?.handover !== state?.handover ||
    prev?.path !== state?.path ||
    prev?.error !== state?.error
  ) {
    emitChange();
  }
}

/** Ask the backend what it is doing; used on mount and on regaining focus. */
export function refreshUpdateJob(): Promise<void> {
  return api
    .updateState()
    .then((state) => commit(state))
    .catch(() => {});
}

/**
 * Attach the progress listener once per webview and adopt the running job.
 *
 * Called by every consumer and idempotent, so it also runs on a panel that has
 * just been mounted after the launcher was hidden.
 */
export function initUpdateJob(): void {
  if (!listening) {
    listening = true;
    void listen<UpdateProgress>("update://progress", (ev) => {
      commit(ev.payload);
      // Install mode: the file is only useful once the installer runs, and the
      // app has to quit for that. Doing it here rather than in a panel keeps it
      // exactly once even if three panels are watching.
      const job = ev.payload;
      if (job.status === "done" && job.mode === "install" && !job.handover && !handedOver) {
        handedOver = true;
        void api.updateInstall(job.path).then((ok) => {
          if (ok) void api.quit();
          else handedOver = false;
        });
      }
    })
      .then((un) => {
        dispose = un;
        // A listener that arrived after the first event still gets the state.
        void refreshUpdateJob();
      })
      .catch(() => {
        listening = false;
      });
  }
  void refreshUpdateJob();
}

/** Hand a downloaded installer over on demand (the 「立即安装」 button). */
export function handOverInstall(path: string): Promise<boolean> {
  if (!path || handedOver) return Promise.resolve(true);
  handedOver = true;
  return api.updateInstall(path).then((ok) => {
    if (!ok) handedOver = false;
    return ok;
  });
}

/**
 * Share of the transfer already on disk, 0–100.
 *
 * 0 when the server never said how big the file is: an invented percentage is
 * worse than a bar that stays at the start.
 */
export function progressShare(job: UpdateProgress | null): number {
  if (!job || job.total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((job.received / job.total) * 100)));
}

/** The job this window should render, or null. */
export function updateJobSnapshot(): UpdateProgress | null {
  return current;
}

/**
 * One-line label for the banner strip, so the running transfer is readable
 * without expanding the card — and reads the same in all three surfaces.
 */
export function phaseLabelOfJob(job: UpdateProgress | null): string {
  if (!job) return "";
  if (job.status === "downloading") {
    const pct = job.total > 0 ? Math.min(100, Math.round((job.received / job.total) * 100)) : 0;
    return job.total > 0 ? `${t("正在下载更新")} ${pct}%` : t("正在下载更新");
  }
  if (job.status === "done") return job.mode === "download" ? t("下载完成") : t("正在安装更新");
  if (job.status === "error") return t("下载失败");
  return "";
}

/** Subscribe to job changes; returns the unsubscribe. */
export function subscribeUpdateJob(fn: () => void): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** Forget a finished job in every window (the banner's ✕). */
export function dismissUpdateJob(): Promise<void> {
  return api
    .updateDismiss()
    .then((ok) => {
      if (ok) commit(null);
    })
    .catch(() => {});
}

/** Detach the listener (tests and hot reload). */
export function stopUpdateJob(): void {
  dispose?.();
  dispose = null;
  listening = false;
}
