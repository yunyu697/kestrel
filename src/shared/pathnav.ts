/**
 * Quick Switch path navigation.
 *
 * Inside a file dialog the box knows where the dialog is standing, so a typed
 * path can be resolved right there and entered directly. The shortcuts are the
 * ones every shell understands (`..`, `\`, `D:`, `~`), and a half-typed name
 * is completed from the folders that actually exist.
 *
 * Kept out of the component so the rules can be tested on their own.
 */

export function trimEnd(p: string): string {
  return p.replace(/[\\/]+$/, "");
}

/**
 * A folder without a trailing separator — except a drive root, where dropping
 * the backslash would turn `C:\` into `C:` and every join below it into
 * nonsense (`C:sub`).
 */
export function normFolder(p: string): string {
  const x = trimEnd(p);
  return /^[A-Za-z]:$/.test(x) ? x + "\\" : x;
}

/** Parent folder. Stops at the drive root — there is nothing above `C:\`. */
export function upOne(p: string): string {
  const t = normFolder(p);
  if (/^[A-Za-z]:[\\/]?$/.test(t)) return normFolder(t);
  // A share is the top of a UNC path: `\\NAS` alone is the machine, not a
  // folder, so climbing out of the share would aim the dialog at nothing.
  const root = uncRoot(t);
  if (root && sameFolder(root, t)) return root;
  const i = Math.max(t.lastIndexOf("\\"), t.lastIndexOf("/"));
  if (i < 0) return t;
  return normFolder(t.slice(0, i));
}

/**
 * The share a UNC path lives in (`\\server\share`), or "" for a local path.
 * Forward slashes are folded first: people paste `//nas/media` out of other
 * tools, and Windows accepts both.
 */
export function uncRoot(p: string): string {
  const m = normFolder(p.replace(/\//g, "\\")).match(/^\\\\([^\\]+)\\([^\\]+)/);
  return m ? `\\\\${m[1]}\\${m[2]}` : "";
}

export function joinPath(a: string, b: string): string {
  // Fold forward slashes into backslashes and drop separators on both ends:
  // the result is always shown to the user, and `a/b` inside `C:\Users`
  // should read as `C:\Users\a\b`.
  const y = trimEnd(b.replace(/^[\\/]+/, "")).replace(/\//g, "\\");
  const x = normFolder(a);
  if (!y) return x;
  return x.endsWith("\\") ? x + y : x + "\\" + y;
}

/** Two paths are the same place even if they differ in case, separators or a trailing `\`. */
export function sameFolder(a: string, b: string): boolean {
  return folderKey(a) === folderKey(b);
}

function folderKey(p: string): string {
  return normFolder(p.replace(/\//g, "\\")).toLowerCase();
}

export function driveRoot(p: string): string {
  const m = p.match(/^([A-Za-z]:)/);
  return m ? m[1].toUpperCase() + "\\" : "";
}

export function baseName(p: string): string {
  const t = trimEnd(p);
  // A drive root is its own name.
  if (/^[A-Za-z]:$/.test(t)) return t + "\\";
  const i = Math.max(t.lastIndexOf("\\"), t.lastIndexOf("/"));
  return i < 0 ? t : t.slice(i + 1);
}

/**
 * Resolve what was typed into an absolute folder, or `null` when there is not
 * enough context (no known location and no home folder).
 */
export function resolvePath(input: string, folder: string | null, home: string): string | null {
  let s = input.trim();
  // `%USERPROFILE%` is what people copy out of Explorer's address bar and from
  // other tools' docs; it means the same place `~` does, so fold it first.
  s = s.replace(/^%userprofile%/i, "~");
  // `\\server\share` — and `//server/share` — is an absolute place of its own,
  // not "rooted on the current drive". Without this branch it fell through to
  // the single-separator rule below and came back as `C:\server\share`, so a
  // typed network folder jumped to a local path that does not exist.
  if (/^[\\/]{2}/.test(s)) {
    const unc = normFolder(s.replace(/\//g, "\\"));
    return /^\\\\[^\\]+\\[^\\]+/.test(unc) ? unc : null;
  }
  // `D:` or `D:\sub` — switching drive needs no context at all, so it is
  // handled before the "do we know where we are" check below.
  const dm = s.match(/^([A-Za-z]:)(.*)$/);
  if (dm) {
    const drive = dm[1].toUpperCase() + "\\";
    return dm[2] ? joinPath(drive, dm[2]) : drive;
  }
  const base = normFolder(folder || home);
  if (!s) return base || null;
  if (!base) return null;

  if (s === "~") return normFolder(home) || base;
  if (s.startsWith("~/") || s.startsWith("~\\")) return joinPath(home || base, s.slice(2));
  // A leading separator means "from the top of where I am": the drive root
  // locally, the share root inside a network folder.
  const top = uncRoot(base) || driveRoot(base) || base;
  if (s === "\\" || s === "/") return top;
  if (s.startsWith("\\") || s.startsWith("/")) return joinPath(top, s.slice(1));
  if (s === ".") return base;
  if (s.startsWith("./") || s.startsWith(".\\")) return joinPath(base, s.slice(2));
  if (s.startsWith("..")) {
    let target = base;
    let rest = s;
    // `..\..` climbs two levels; the loop stops at the first real name.
    while (rest === ".." || rest.startsWith("../") || rest.startsWith("..\\")) {
      target = upOne(target);
      rest = rest.slice(2).replace(/^[\\/]/, "");
    }
    return rest ? joinPath(target, rest) : target;
  }
  return joinPath(base, s);
}

/**
 * Does the typed text read as a path rather than a search term?
 * A separator or one of the shortcut forms is what gives it away.
 */
export function isPathLike(s: string): boolean {
  const v = s.trim();
  if (!v) return false;
  if (/^[\\/~%]/.test(v)) return true;
  if (/^[A-Za-z]:/.test(v)) return true;
  if (/^\.\.?($|[\\/])/.test(v)) return true;
  return /[\\/]/.test(v);
}

/** Folders whose name starts with `name`, then ones merely containing it. */
export function matchKids(kids: string[], name: string): string[] {
  const low = name.toLowerCase();
  const starts = kids.filter((k) => baseName(k).toLowerCase().startsWith(low));
  if (starts.length) return starts;
  return kids.filter((k) => baseName(k).toLowerCase().includes(low));
}

/**
 * The name to filter sibling folders by, or `null` when the text means
 * something else.
 *
 * Quick Switch stands *inside* a folder: a bare word there is far more likely
 * to be the start of a subfolder name than a query for the whole index. Paths
 * (`..\x`, `D:`) keep their resolution rules, and search syntax (`ext:pdf`)
 * keeps belonging to the index — otherwise the box would quietly reinterpret
 * a filter as a folder name and offer a folder called `ext:pdf`.
 */
export function folderQuery(s: string): string | null {
  const v = s.trim();
  if (!v || isPathLike(v) || v.includes(":")) return null;
  return v;
}

/** Subfolders of the current directory that answer a bare typed name. */
export function folderMatches(kids: string[], s: string): string[] {
  const q = folderQuery(s);
  return q ? matchKids(kids, q) : [];
}

/**
 * Recent folders worth offering: the one the dialog already stands in is not a
 * destination, and the same place listed twice (case, trailing separator) is
 * one place.
 */
export function recentDirs(dirs: string[], folder: string | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of dirs) {
    const k = folderKey(d);
    if (seen.has(k)) continue;
    if (folder && k === folderKey(folder)) continue;
    seen.add(k);
    out.push(d);
  }
  return out;
}
