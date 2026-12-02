// Fails when a button is drawn with an empty click handler.
//
// Kestrel has shipped this twice: a control that looks live, is reachable by
// click, and does nothing at all (1.3.x's command row, 1.4.0's preview "run"
// button). A person cannot tell it apart from a broken feature, and the audit
// only finds it by reading every branch. The pattern is trivial to grep for, so
// let the build refuse it instead.
//
// The fix is never "add a handler here": it is to route the button through the
// same executor the keyboard uses (see runHit in src/launcher/Launcher.tsx),
// so the button and Enter cannot disagree.
import fs from "fs";

const files = [];
function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = d + "/" + f;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (f !== "node_modules") walk(p);
    } else if (/\.(tsx|ts)$/.test(f)) files.push(p);
  }
}
walk("src");

// `onClick={() => {}}`, `onClick={() => { }}`, and the same with a noop alias.
const empty = /\bon(?:Click|Change|Submit)\s*=\s*\{\s*\(\s*\)\s*=>\s*\{\s*\}\s*\}/g;
const noop = /\bon(?:Click|Change|Submit)\s*=\s*\{\s*noop\s*\}/g;

let bad = 0;
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  for (const [name, re] of [
    ["empty handler", empty],
    ["noop handler", noop],
  ]) {
    for (const m of src.matchAll(re)) {
      const line = src.slice(0, m.index).split("\n").length;
      console.log(`${f}:${line}: ${name} ${m[0]}`);
      bad++;
    }
  }
}

console.log(bad ? `found ${bad} dead control(s)` : "no dead controls");
process.exit(bad ? 1 : 0);
