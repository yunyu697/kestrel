// Structural readers for gate scripts.
//
// Two gates used to pin a behaviour to a *character budget* — `src.slice(0,
// 1800)` after a marker — and both went red while the code was correct: an
// unrelated comment grew, the budget no longer reached the statement, and the
// gate reported a regression that did not exist (WT-705). A gate is only worth
// its red if it points at the same thing tomorrow: read the enclosing block or
// the enclosing match arm, never a fixed number of characters.
//
//   import { rustArm, rustFn, jsBlock } from "./lib/text-scan.mjs";

const CLOSERS = { "{": "}", "(": ")", "[": "]" };

// A quoted string, template literal or char literal. Char literals are only
// taken as strings when they really hold one character, so Rust lifetimes
// (`&'a str`) are left alone.
function stringEnd(src, i) {
  const q = src[i];
  if (q === "'") {
    const m = /^'(?:\\.|[^'\\])'/.exec(src.slice(i, i + 6));
    if (!m) return -1;
    return i + m[0].length;
  }
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === q) return j + 1;
    j++;
  }
  return src.length;
}

// Rust `r"..."` / `r#"..."#`.
function rawStringEnd(src, i) {
  let j = i + 1;
  let hashes = 0;
  while (src[j] === "#") {
    hashes++;
    j++;
  }
  if (src[j] !== '"') return -1;
  const close = '"' + "#".repeat(hashes);
  const end = src.indexOf(close, j + 1);
  return end < 0 ? src.length : end + close.length;
}

// Index just past the bracket that closes the one at `start`.
export function delimitedEnd(src, start) {
  const close = CLOSERS[src[start]];
  if (!close) throw new Error(`not an opener: ${JSON.stringify(src[start])}`);
  const stack = [close];
  let i = start + 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i);
      i = nl < 0 ? src.length : nl + 1;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
      continue;
    }
    if (c === "r" && (src[i + 1] === '"' || src[i + 1] === "#") && !/[\w$]/.test(src[i - 1] ?? "")) {
      const end = rawStringEnd(src, i);
      if (end > 0) {
        i = end;
        continue;
      }
    }
    if (c === '"' || c === "`" || c === "'") {
      const end = stringEnd(src, i);
      if (end > 0) {
        i = end;
        continue;
      }
    }
    if (CLOSERS[c]) {
      stack.push(CLOSERS[c]);
      i++;
      continue;
    }
    if (c === stack[stack.length - 1]) {
      stack.pop();
      if (!stack.length) return i + 1;
      i++;
      continue;
    }
    i++;
  }
  return src.length;
}

// Text of the `match` arm that starts at `marker`: from the marker to the next
// sibling arm (`WindowEvent::… =>` or `_ =>`), whichever comes first. Comments
// and formatting inside the arm change nothing.
export function rustArm(src, marker) {
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`arm marker not found: ${marker}`);
  const rest = src.slice(start + marker.length);
  const next = /\n[ \t]*(?:[A-Za-z_][\w:]*::[^\n]*=>|_ =>)/.exec(rest);
  const end = next ? start + marker.length + next.index : src.length;
  return src.slice(start, end);
}

// Text of the item (usually a function) that starts at `marker`: from the
// marker to the end of its brace-balanced body.
export function rustFn(src, marker) {
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`fn marker not found: ${marker}`);
  const body = src.indexOf("{", start);
  if (body < 0) throw new Error(`no body after ${marker}`);
  return src.slice(start, delimitedEnd(src, body));
}

// Text of the JS/TS brace block that starts at `marker` (object literal,
// function body or `useMemo` callback — whichever `{` follows).
export function jsBlock(src, marker) {
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`block marker not found: ${marker}`);
  const body = src.indexOf("{", start);
  if (body < 0) throw new Error(`no block after ${marker}`);
  return src.slice(start, delimitedEnd(src, body));
}
