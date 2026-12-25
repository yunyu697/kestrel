import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import {
  applyMirror,
  assetFileName,
  MIRRORS,
  mirrorIdFor,
  mirrorPrefix,
  phaseOfJob,
  sha256Of,
  type UpdatePhase,
} from "./updater";
import { handOverInstall, refreshUpdateJob } from "./updateJob";
import { useUpdateJob } from "./useUpdateJob";
import { t, useLang } from "./i18n";
import "./update.css";

export interface UpdateActionsProps {
  /** Direct download URL of the installer (without a mirror prefix). */
  assetUrl: string;
  /** `sha256:<hex>` of that installer, straight from the release metadata. */
  assetSha256?: string;
  /** Expected byte count, straight from the release metadata. */
  assetSize?: number;
  /** The release page — what "打开下载页面" opens. */
  htmlUrl: string;
  /** Mirror prefix from the settings ("" = direct GitHub). */
  mirror: string;
  /** Persist a mirror chosen here, so the settings page agrees next time. */
  onMirrorChange?: (prefix: string) => void;
  /**
   * The installer is machine-wide, so Windows will ask for elevation. Worth
   * saying up front: the app quits and the UAC prompt appears afterwards, which
   * otherwise reads as "it closed and nothing happened".
   */
  needsElevation?: boolean;
  /** Compact layout, used inside the launcher banner. */
  compact?: boolean;
  /**
   * Only mirror the job that is already running (no start buttons, no asset).
   *
   * The settings page uses it for a transfer that was started from the
   * launcher: that page has no release record of its own, and the point is to
   * show the same progress, not to offer a second download.
   */
  jobOnly?: boolean;
}

type Phase = UpdatePhase;

/** "https://gh-proxy.com/" -> "gh-proxy.com" for the drop-down label. */
function hostOf(prefix: string): string {
  try {
    return new URL(prefix).host;
  } catch {
    return prefix.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  }
}

/**
 * The three actions an update offers: install right away, only download the
 * installer, or open the release page — plus a drop-down that picks the
 * mirror both download buttons will use.
 *
 * The transfer itself belongs to the backend and to `./updateJob`, not to this
 * component: the launcher banner, the Quick Switch card and the settings page
 * all render the same job, so they agree while it runs and still agree after
 * one of them was hidden and re-shown.
 */
export default function UpdateActions({
  assetUrl,
  assetSha256 = "",
  assetSize = 0,
  htmlUrl,
  mirror,
  onMirrorChange,
  needsElevation = false,
  compact = false,
  jobOnly = false,
}: UpdateActionsProps) {
  // Re-render on a language change so every label below is translated.
  const lang = useLang();
  void lang;

  const job = useUpdateJob();
  // A failure that has no job behind it: a missing digest, a rejected start,
  // a hand-over the helper refused.
  const [localError, setLocalError] = useState("");
  const phase: Phase = localError ? "error" : phaseOfJob(job);
  const progress = job;
  const path = job?.path ?? "";
  const errorText = localError || job?.error || t("下载失败");

  // The mirror chosen here. It starts from the settings and is written back
  // through onMirrorChange, so the launcher and the settings page stay in sync.
  const [prefix, setPrefix] = useState(mirror);
  const [customOpen, setCustomOpen] = useState(mirrorIdFor(mirror) === "custom");

  useEffect(() => {
    setPrefix(mirror);
    setCustomOpen(mirrorIdFor(mirror) === "custom");
  }, [mirror]);

  const start = useCallback(
    async (mode: "install" | "download") => {
      if (!assetUrl) return;
      // Without a digest the download could not be checked against the release,
      // and an unchecked package must not reach the installer. Saying so is
      // better than downloading 3 MB that will be thrown away.
      const sha = sha256Of(assetSha256);
      if (!sha) {
        setLocalError(t("这个版本没有可校验的安装包，请到发布页手动下载"));
        return;
      }
      setLocalError("");
      try {
        const url = applyMirror(assetUrl, prefix);
        const fileName = assetFileName(assetUrl, "kestrel-update.bin");
        await api.updateDownload(url, fileName, mode, sha, assetSize);
        // The state is the backend's, so read it back instead of assuming: a
        // second job would have been refused and handed back by id.
        await refreshUpdateJob();
      } catch (e) {
        setLocalError(String(e));
      }
    },
    [assetUrl, assetSha256, assetSize, prefix],
  );

  const cancel = useCallback(() => {
    if (job) void api.updateCancel(job.id);
  }, [job]);

  const install = useCallback(() => {
    if (!path) return;
    setLocalError("");
    void handOverInstall(path).then((ok) => {
      if (ok) void api.quit();
      else setLocalError(t("无法启动安装程序"));
    });
  }, [path]);

  const chooseMirror = (id: string) => {
    if (id === "custom") {
      // Keep a real custom prefix when there is one; otherwise start empty so
      // the user can type one without erasing a built-in choice.
      if (mirrorIdFor(prefix) !== "custom") setPrefix("");
      setCustomOpen(true);
      return;
    }
    setCustomOpen(false);
    const next = MIRRORS.find((m) => m.id === id)?.prefix ?? "";
    setPrefix(next);
    onMirrorChange?.(next);
  };

  const mirrorId = mirrorIdFor(prefix);
  const mirrorLabel =
    mirrorId === "custom"
      ? `${t("自定义")}${hostOf(prefix) ? ` — ${hostOf(prefix)}` : ""}`
      : mirrorId === "direct"
        ? t("官方直连")
        : (MIRRORS.find((m) => m.id === mirrorId)?.name ?? t("官方直连"));

  const mirrorPicker = (
    <div className="upd-mirror">
      <label className="upd-mirror-label" htmlFor="upd-mirror-select">
        {t("下载镜像")}
      </label>
      <select
        id="upd-mirror-select"
        className="select upd-mirror-select"
        value={mirrorId}
        onChange={(e) => chooseMirror(e.target.value)}
      >
        {MIRRORS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.id === "direct" ? t(m.name) : m.name}
          </option>
        ))}
        <option value="custom">{t("自定义")}…</option>
      </select>
      {/* beat:instant — 选了自定义镜像才出现的输入框，跟着字段 */}
      {customOpen && (
        <input
          className="input upd-mirror-custom"
          value={prefix}
          placeholder={t("自定义镜像前缀")}
          spellCheck={false}
          onChange={(e) => setPrefix(e.target.value)}
          onBlur={() => {
            // Empty means "no custom prefix yet" — don't overwrite the saved
            // setting with it, or the drop-down would jump back to Direct.
            if (prefix.trim()) onMirrorChange?.(mirrorPrefix({ updateMirror: prefix }));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && prefix.trim()) {
              onMirrorChange?.(mirrorPrefix({ updateMirror: prefix }));
              e.currentTarget.blur();
            }
          }}
        />
      )}
    </div>
  );

  if (!assetUrl && phase === "idle") {
    // Nothing to install (the version was found through the fallback source,
    // which carries no assets) — the release page is all we can offer.
    return (
      <div className="upd-actions">
        <button className="btn" data-variant="primary" data-size="sm" onClick={() => void api.openUrl(htmlUrl)}>
          {t("打开下载页面")}
        </button>
      </div>
    );
  }

  let body: ReactNode;
  if (phase === "downloading") {
    const received = progress?.received ?? 0;
    const total = progress?.total ?? 0;
    const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
    const speed = progress && progress.ms > 0 ? (received / 1024 / (progress.ms / 1000)).toFixed(1) : "0";
    body = (
      <div className="upd-prog" data-compact={compact}>
        <div className="upd-prog-head">
          <span>{t("正在下载更新")}</span>
          <span className="upd-prog-num">
            {total > 0 ? `${pct}%` : ""} {formatBytes(received)} / {total > 0 ? formatBytes(total) : "?"}
          </span>
        </div>
        <div className="upd-prog-bar">
          <div className="upd-prog-fill" style={{ width: `${total > 0 ? pct : 8}%` }} />
        </div>
        <div className="upd-prog-foot">
          <span>{mirrorLabel} · {t("速度")} {speed} KB/s</span>
          <button className="btn" data-size="sm" onClick={cancel}>
            {t("取消")}
          </button>
        </div>
      </div>
    );
  } else if (phase === "installing") {
    // Nothing to press: the installer owns the machine from here and the app
    // is on its way out. The path stays visible so a UAC prompt that never
    // appeared still leaves the user with something to double-click.
    body = (
      <div className="upd-done-wrap">
        <div className="upd-done">
          <span className="upd-done-text">{t("正在安装更新")}</span>
        </div>
        <div className="upd-hint">{t("安装程序已启动，Kestrel 会自动退出")}</div>
        {/* beat:instant — 路径行是值，不是层 */}
        {path && (
          <div className="upd-path" title={path}>
            {t("已保存到")} {path}
          </div>
        )}
      </div>
    );
  } else if (phase === "done") {
    // Only 「仅下载」 ends here: the installer is the deliverable, so the manual
    // install button belongs on this card and nowhere else.
    body = (
      <div className="upd-done-wrap">
        <div className="upd-done">
          <span className="upd-done-text">{t("下载完成")}</span>
          {/* beat:instant — 动作行是值，不是层 */}
          {!jobOnly && (
            <div className="upd-actions">
              <button className="btn" data-variant="primary" data-size="sm" onClick={install}>
                {t("立即安装")}
              </button>
              <button className="btn" data-size="sm" onClick={() => void api.updateReveal(path)}>
                {t("打开所在文件夹")}
              </button>
            </div>
          )}
        </div>
        {/* beat:instant — 路径行是值，不是层 */}
        {path && (
          <div className="upd-path" title={path}>
            {t("已保存到")} {path}
          </div>
        )}
      </div>
    );
  } else if (phase === "error") {
    body = (
      <div className="upd-done">
        <span className="upd-done-text upd-err">{t("下载失败")}：{errorText}</span>
        <div className="upd-actions">
          <button
            className="btn"
            data-variant="primary"
            data-size="sm"
            onClick={() => void start(job?.mode ?? "install")}
          >
            {t("重试")}
          </button>
          <button className="btn" data-size="sm" onClick={() => void api.openUrl(htmlUrl)}>
            {t("打开下载页面")}
          </button>
        </div>
      </div>
    );
  } else {
    body = (
      <>
        <div className="upd-actions">
          <button className="btn" data-variant="primary" data-size="sm" onClick={() => void start("install")}>
            {t("更新")}
          </button>
          <button className="btn" data-size="sm" onClick={() => void start("download")}>
            {t("仅下载")}
          </button>
          <button className="btn" data-size="sm" onClick={() => void api.openUrl(htmlUrl)}>
            {t("打开下载页面")}
          </button>
        </div>
        <div className="upd-hint">
          {t("「仅下载」会保存到系统的「下载」文件夹，完成后可随时安装")}
        </div>
        {/* beat:instant — 权限提示是值，跟着已入场的结果块 */}
        {needsElevation && (
          <div className="upd-hint">
            {t("安装需要管理员权限：程序会先退出，随后弹出 UAC 确认，请点「是」")}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="upd-block" data-compact={compact}>
      {/* Idle: pick before pressing 更新 / 仅下载. Error: swap a mirror that
          failed before retrying. During a download or after it finished the
          picker would only be misleading, so it stays hidden. A panel that only
          mirrors a running job never shows it at all. */}
      {!jobOnly && (phase === "idle" || phase === "error") && mirrorPicker}
      {body}
    </div>
  );
}

/** 1234567 -> "1.2 MB" */
function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
