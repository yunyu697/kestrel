import { useEffect, useSyncExternalStore } from "react";
import type { UpdateProgress } from "./types";
import {
  initUpdateJob,
  refreshUpdateJob,
  subscribeUpdateJob,
  updateJobSnapshot,
} from "./updateJob";

/**
 * The update job this window should show, live.
 *
 * `useSyncExternalStore` because the state is not owned by a component: two
 * panels in the same window (the banner and, in the settings window, the update
 * section) must render the same transfer, and a panel that mounts late has to
 * pick up the job that is already running — the backend is asked on mount and
 * again whenever the window comes back to the foreground.
 */
export function useUpdateJob(): UpdateProgress | null {
  const job = useSyncExternalStore(subscribeUpdateJob, updateJobSnapshot, updateJobSnapshot);
  useEffect(() => {
    const onFocus = () => void refreshUpdateJob();
    initUpdateJob();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  return job;
}
