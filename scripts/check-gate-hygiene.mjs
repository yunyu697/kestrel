// Gate hygiene: a gate must point at the same thing tomorrow.
//
// Two assertions in this repo were pinned to a fixed number of characters after
// a marker (`src.slice(0, 1800)`). Both went red while the code was correct —
// an unrelated comment grew past the budget — and one of them had been green
// only because the code it was supposed to check sat *beyond* the budget, so it
// had stopped checking anything at all (WT-705). Character budgets rot in both
// directions; read the enclosing block or arm instead (scripts/lib/text-scan.mjs).
//
// The same failure has a second face: asserting an identifier's spelling
// (`navHits.map(`) rather than the data flow it stands for. That one goes red
// on a rename that preserves behaviour (WT-706). It cannot be detected from the
// shape of the code alone, so this gate only guards the mechanical half —
// character budgets — and the review note travels with the ledger entry.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter((f) => /^(test|check)-.*\.mjs$/.test(f));

// `slice(<n>`, `slice(0, <n>)`, `substring(<n>` with a literal of 100+ on source
// text: any such window is a bet that the code will not grow.
const BUDGET = /\.(?:slice|substring|substr)\(\s*(?:\d+\s*,\s*)?(\d{3,})\s*[,)]/g;

const offenders = [];
for (const file of files) {
  const src = readFileSync(join(here, file), "utf8");
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    if (line.trimStart().startsWith("//") || line.trimStart().startsWith("*")) return;
    BUDGET.lastIndex = 0;
    let m;
    while ((m = BUDGET.exec(line))) {
      offenders.push(`${file}:${i + 1}  ${line.trim()}`);
    }
  });
}

if (offenders.length) {
  console.error("门禁把判据钉在字符预算上，代码一长就会假红或假绿：");
  for (const o of offenders) console.error(`  ${o}`);
  console.error("改用 scripts/lib/text-scan.mjs 的 rustArm / rustFn / jsBlock 读所属块。");
  process.exit(1);
}

console.log(`gate hygiene: ${files.length} 个门禁脚本，无字符预算判据`);
