const fs = require("fs");

const mdPath = "design/DESIGN-CONTRACT.md";
const contract = JSON.parse(fs.readFileSync("design/design-contract.json", "utf8"));
const baseline = JSON.parse(fs.readFileSync("design/render-audit/design-baseline.json", "utf8"));

const SKINS = [
  { key: "fluent", head: "## Fluent 2（`data-style=\"fluent\"`）" },
  { key: "apple", head: "## HIG（Apple）（`data-style=\"apple\"`）" },
  { key: "material", head: "## Material 3（`data-style=\"material\"`）" },
  { key: "ant", head: "## Ant Design（`data-style=\"ant\"`）" },
];

const ELEMENTS = [
  ["box", "卡片（根）"],
  ["bar", "搜索栏（含上边距）"],
  ["group", "组头"],
  ["row", "结果行"],
  ["selected", "结果行（选中）"],
  ["foot", "底栏"],
  ["icon", "行首图标"],
  ["name", "名称文本"],
];

const TOKENS = [
  "--qs-head-h",
  "--qs-input-h",
  "--qs-row-h",
  "--foot-h",
  "--qs-ic",
  "--qs-dir-fs",
  "--qs-group-fs",
  "--qs-foot-fs",
  "--qs-list-pad",
  "--radius-qs",
  "--qs-row-r",
];

const num = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  return String(v).replace(/px$/, "");
};

function elementTable(skin) {
  const src = baseline[skin];
  const lines = [
    "| 元素 | x | y | w | h | 圆角 | 字号 | 字重 | 底色 | 内距 | 间距 | 描边 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const [key, label] of ELEMENTS) {
    const e = src[key];
    lines.push(
      `| ${label} | ${num(e.x)} | ${num(e.y)} | ${num(e.w)} | ${num(e.h)} | ${num(e.radius)} | ${num(
        e.font,
      )} | ${num(e.weight)} | ${e.bg || "—"} | ${e.pad || "—"} | ${num(e.gap)} | ${e.border || "—"} |`,
    );
  }
  return lines;
}

function tokenTable(skin) {
  const t = contract.skins[skin].tokens;
  const lines = ["| 令牌 | 值 |", "| --- | --- |"];
  for (const k of TOKENS) lines.push(`| \`${k}\` | ${t[k]} |`);
  return lines;
}

let md = fs.readFileSync(mdPath, "utf8").split("\n");
const out = [];
let section = null;

for (let i = 0; i < md.length; i++) {
  const line = md[i];
  const hit = SKINS.find((s) => line.trim() === s.head);
  if (hit) {
    section = hit.key;
    out.push(line);
    continue;
  }
  if (line.startsWith("## ")) section = null;

  if (section && line.trim() === "| 令牌 | 值 |") {
    out.push(...tokenTable(section));
    i += 2; // skip the old header + separator
    while (i + 1 < md.length && md[i + 1].startsWith("| `--")) i++;
    continue;
  }
  if (section && line.trim().startsWith("| 元素 | x |")) {
    out.push(...elementTable(section));
    i += 2;
    while (i + 1 < md.length && md[i + 1].startsWith("| ")) i++;
    continue;
  }
  out.push(line);
}

fs.writeFileSync(mdPath, out.join("\n"), "utf8");
console.log("DESIGN-CONTRACT.md tables regenerated from baseline + contract");
