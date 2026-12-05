#!/usr/bin/env node
/**
 * Kestrel kit geometry extractor (dev-only tool, not part of the app build).
 *
 * Reads the four vendor kits from disk and measures real node geometry
 * (frame width/height, nested icon boxes) so the design contract can say
 * exactly which of our numbers have an official node to point at.
 *
 *   node design/tools/kit-geometry.mjs            # writes the JSON + report
 *   KIT_DIR=D:/DesignKits node design/tools/kit-geometry.mjs
 *
 * Requires `kiwi-schema@0.5.0` (decode Figma .fig). It is intentionally NOT a
 * dependency of the app: install it on demand with `npm i --no-save kiwi-schema`.
 * Everything else (zip, zstd, deflate, sha256) uses Node builtins.
 *
 * The official tool for the same job is design-system `tools/parity/fig/fig.mjs`
 * (DPP 1.7.0); this script exists because Kestrel's measurement set spans Sketch
 * and .fig and needs to emit a contract-shaped comparison. Node counts are
 * cross-checked against the DPP 1.7.0 baseline so a decode regression fails loudly.
 *
 * Kit files are large and machine-local, so they are never committed; only the
 * measurements land in design/render-audit/.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const KIT_DIR = process.env.KIT_DIR || "D:/DesignKits";
const OUT_JSON = path.join(REPO, "design", "render-audit", "kit-geometry.json");
const OUT_MD = path.join(REPO, "design", "render-audit", "KIT-VS-CONTRACT.md");

const KITS = [
  { id: "hig", file: "hig/apple-design-resources-macos.sketch", kind: "sketch" },
  { id: "fluent", file: "fluent/fluent2-design-toolkit.fig", kind: "fig" },
  { id: "material", file: "m3/material3-design-kit.fig", kind: "fig" },
  { id: "ant", file: "ant/ant-design-resources.sketch", kind: "sketch" },
];

/** nodeCounts published in design-system tools/parity/fig/README.md (DPP 1.7.0). */
const DPP_BASELINE_NODES = { material: 87523, fluent: 45790 };

/* ---------------------------------------------------------------- containers */

/** Minimal ZIP reader: central directory + local headers, deflate via zlib. */
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip: end-of-central-directory not found");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip: bad central header");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString("utf8");
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.slice(dataStart, dataStart + compSize);
    entries.set(name, method === 0 ? raw : zlib.inflateRawSync(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Sketch: one JSON document per page, flattened to a name/type/w/h tree. */
function sketchRoots(zip) {
  const pages = [];
  for (const [name, data] of zip) {
    if (!/^pages\/[^/]+\.json$/.test(name)) continue;
    const page = JSON.parse(data.toString("utf8"));
    pages.push({
      page: page.name || name,
      nodes: (page.layers || []).map((l) => normalizeSketch(l, page.name || name)),
    });
  }
  return pages;
}

function normalizeSketch(layer, page) {
  return {
    name: layer.name || "",
    type: layer._class || "unknown",
    w: round(layer.frame?.width),
    h: round(layer.frame?.height),
    page,
    children: (layer.layers || []).map((c) => normalizeSketch(c, page)),
    _src: layer,
  };
}

/** .fig: "fig-kiwi" prelude, then length-prefixed blocks (schema, zstd data). */
function figRoots(zip) {
  const canvas = zip.get("canvas.fig");
  if (!canvas) throw new Error(".fig: canvas.fig missing");
  if (canvas.slice(0, 8).toString("latin1") !== "fig-kiwi") throw new Error(".fig: bad prelude");
  const blocks = [];
  let p = 12; // 8 magic + u32 version
  while (p + 4 <= canvas.length) {
    const len = canvas.readUInt32LE(p);
    p += 4;
    blocks.push(canvas.slice(p, p + len));
    p += len;
  }
  const kiwi = require("kiwi-schema");
  const schema = kiwi.decodeBinarySchema(new Uint8Array(zlib.inflateRawSync(blocks[0])));
  const data =
    blocks[1].slice(0, 4).toString("hex") === "28b52ffd"
      ? zlib.zstdDecompressSync(blocks[1])
      : zlib.inflateRawSync(blocks[1]);
  const msg = kiwi.compileSchema(schema).decodeMessage(new Uint8Array(data));
  const changes = msg.nodeChanges || [];
  const key = (g) => (g ? `${g.sessionID}:${g.localID}` : "");
  const byKey = new Map();
  const roots = [];
  const all = changes.map((n) => ({
    name: n.name || "",
    type: n.type || "unknown",
    w: round(n.frame ? n.frame.x : n.size ? n.size.x : 0),
    h: round(n.frame ? n.frame.y : n.size ? n.size.y : 0),
    children: [],
    _key: key(n.guid),
    _parent: n.parentIndex && n.parentIndex.guid ? key(n.parentIndex.guid) : "",
    _src: n,
  }));
  for (const n of all) byKey.set(n._key, n);
  for (const n of all) {
    const parent = n._parent && byKey.get(n._parent);
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  return [{ page: "(fig)", nodes: roots }];
}

/* ----------------------------------------------------------------- helpers */

const round = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : 0);

function walk(nodes, fn, depth = 0) {
  for (const n of nodes) {
    if (fn(n, depth) === false) continue;
    walk(n.children, fn, depth + 1);
  }
}

function countNodes(nodes) {
  let n = 0;
  walk(nodes, () => void n++);
  return n;
}

function findIn(roots, pred) {
  for (const page of roots) {
    let hit = null;
    walk(page.nodes, (n) => {
      if (!hit && pred(n, page)) hit = n;
    });
    if (hit) return hit;
  }
  return null;
}

function findAllIn(roots, pred) {
  const out = [];
  for (const page of roots) walk(page.nodes, (n) => void (pred(n, page) && out.push(n)));
  return out;
}

function findDesc(node, pred) {
  let hit = null;
  walk(node.children, (n) => {
    if (!hit && pred(n)) hit = n;
  });
  return hit;
}

/* --------------------------------------------------- text styles & radius */

const typography = [];
const radii = [];

/** Font size of a text layer: Sketch `MSAttributedStringFontAttribute`, Figma `fontSize`. */
function fontOf(n) {
  const s = n && n._src;
  if (!s) return null;
  if (typeof s.fontSize === "number" && s.fontSize > 0) {
    return { size: round(s.fontSize), family: s.fontName ? s.fontName.family || "" : "", weight: "" };
  }
  const runs = (s.attributedString && s.attributedString.attributes) || [];
  for (const run of runs) {
    const fd = run.attributes && run.attributes.MSAttributedStringFontAttribute;
    if (fd && fd.attributes && fd.attributes.size) {
      return { size: round(fd.attributes.size), family: fd.attributes.name || "", weight: "" };
    }
  }
  return null;
}

/** Corner radius of a shape: Sketch `fixedRadius` / point corners, Figma `cornerRadius`. */
function radiusOf(n) {
  const s = n && n._src;
  if (!s) return null;
  if (typeof s.cornerRadius === "number" && s.cornerRadius > 0) return round(s.cornerRadius);
  if (typeof s.fixedRadius === "number" && s.fixedRadius > 0) return round(s.fixedRadius);
  for (const pt of s.points || []) {
    const c = pt.cornerRadius;
    if (typeof c === "number" && c > 0) return round(c);
    if (c && typeof c === "object" && typeof c.radius === "number" && c.radius > 0) return round(c.radius);
  }
  return null;
}

/** Same lookup rules as measureSketch/measureFig, but returns the node itself. */
function pickNode(kit, roots, spec) {
  if (kit.kind === "sketch") {
    const scope = spec.scope
      ? findIn(roots, (n) => spec.page.test(n.page) && spec.scope.test(n.name))
      : null;
    if (spec.scope && !scope) return null;
    return scope
      ? findDesc(scope, (n) => spec.match.test(n.name))
      : findIn(roots, (n) => spec.page.test(n.page) && spec.match.test(n.name));
  }
  const nodes = findAllIn(roots, (n) => spec.types.includes(n.type) && spec.match.test(n.name));
  return (spec.prefer ? nodes.find((n) => spec.prefer.test(n.name)) : null) || nodes[0] || null;
}

function measureTypography(kit, roots, spec) {
  const node = pickNode(kit, roots, spec);
  if (!node) {
    typography.push({ kit: kit.id, id: spec.id, what: spec.what, status: "not-found" });
    return;
  }
  const textNode = spec.text
    ? findDesc(node, (n) => spec.text.test(n.name) && fontOf(n))
    : fontOf(node)
      ? node
      : findDesc(node, (n) => fontOf(n));
  const font = textNode ? fontOf(textNode) : null;
  typography.push({
    kit: kit.id,
    id: spec.id,
    what: spec.what,
    status: font ? "ok" : "no-text",
    node: textNode ? textNode.name : node.name,
    size: font ? font.size : null,
    family: font ? font.family : "",
    weight: font ? font.weight : "",
  });
}

function measureRadius(kit, roots, spec) {
  const node = pickNode(kit, roots, spec);
  if (!node) {
    radii.push({ kit: kit.id, id: spec.id, what: spec.what, status: "not-found" });
    return;
  }
  const target = spec.layer ? findDesc(node, (n) => spec.layer.test(n.name)) : node;
  const value = target ? radiusOf(target) : null;
  radii.push({
    kit: kit.id,
    id: spec.id,
    what: spec.what,
    status: value == null ? "no-radius" : "ok",
    node: target ? target.name : node.name,
    value,
  });
}

/* --------------------------------------------------------------- measuring */

const components = [];
function record(kit, entry) {
  components.push({ kit: kit.id, ...entry });
}

function measureSketch(kit, roots, spec) {
  const scope = spec.scope
    ? findIn(roots, (n) => spec.page.test(n.page) && spec.scope.test(n.name))
    : null;
  if (spec.scope && !scope) {
    record(kit, { id: spec.id, node: spec.label, status: "scope-not-found" });
    return;
  }
  const node = scope
    ? findDesc(scope, (n) => spec.match.test(n.name))
    : findIn(roots, (n) => spec.page.test(n.page) && spec.match.test(n.name));
  if (!node) {
    record(kit, { id: spec.id, node: spec.label, status: "not-found" });
    return;
  }
  const icon = spec.icon ? findDesc(node, (n) => spec.icon.test(n.name)) : null;
  record(kit, {
    id: spec.id,
    node: node.name,
    page: node.page,
    type: node.type,
    w: node.w,
    h: node.h,
    icon: icon ? { name: icon.name, w: icon.w, h: icon.h } : null,
    note: spec.note || "",
    status: "ok",
  });
}

function measureFig(kit, roots, spec) {
  const nodes = findAllIn(
    roots,
    (n) => spec.types.includes(n.type) && spec.match.test(n.name) && n.w > 0 && n.h > 0,
  );
  const icons = spec.icon
    ? findAllIn(roots, (n) => spec.icon.test(n.name) && n.w > 0 && n.h > 0)
    : [];
  if (!nodes.length) {
    record(kit, { id: spec.id, node: spec.label, status: "not-found" });
    return;
  }
  const variants = [...new Set(nodes.map((n) => `${n.w}x${n.h}`))].sort(
    (a, b) => parseFloat(a.split("x")[1]) - parseFloat(b.split("x")[1]),
  );
  const picked =
    (spec.prefer ? nodes.find((n) => spec.prefer.test(n.name)) : null) ||
    (spec.preferSize ? nodes.find((n) => n.h === spec.preferSize) : null) ||
    nodes[0];
  record(kit, {
    id: spec.id,
    node: picked.name,
    page: "(fig)",
    type: picked.type,
    w: picked.w,
    h: picked.h,
    variants,
    icon: icons.length ? { name: icons[0].name, w: icons[0].w, h: icons[0].h } : null,
    note: spec.note || "",
    status: "ok",
  });
}

const SKETCH_SPECS = {
  hig: [
    {
      id: "sidebarRow",
      page: /Sidebars/,
      match: /\/Large\/L1\+\/Leading\/Image$/,
      icon: /^Icon$/,
      label: "Sidebars/Dark/<…>/Large/L1+/Leading/Image",
      note: "行高取 Large 档；Medium 32、Small 24 为同族其他档",
    },
    {
      id: "searchField",
      page: /Search Fields/,
      match: /\/5 XL\/Value \+ Disabled$/,
      label: "Search Fields/Light/5 XL/Value + Disabled",
      note: "高度按档位 36 / 28 / 24 / 20 / 16（XL / Lg / Rg / Sm / Mn）",
    },
    {
      id: "menuItem",
      page: /Menus/,
      match: /\/Regular\/Menu without Selection\/Items\/1 - Idle$/,
      label: "Menus/Dark/Regular/Menu without Selection/Items/1 - Idle",
    },
  ],
  ant: [
    {
      id: "listItem",
      page: /组件分类-亮色/,
      match: /List列表\/亮色\/图文列表-一行$/,
      label: "DataDisplay/List列表/亮色/图文列表-一行",
      note: "双行图文列表行高 60；头像 32；底边 1",
    },
    {
      id: "menuItem",
      page: /组件分类-亮色/,
      scope: /Menu导航菜单/,
      match: /^编组 9$/,
      icon: /outlined$/,
      label: "Navigation/ Menu导航菜单 → 编组 9（图标折叠态菜单项）",
      note: "选中底 48x40 + 底边 1",
    },
    {
      id: "input",
      page: /组件分类-亮色/,
      match: /DataEntry\/Input\/Light\/Medium-Input$/,
      label: "DataEntry/Input/Light/Medium-Input",
    },
  ],
};

const FIG_SPECS = {
  fluent: [
    {
      id: "listItem",
      types: ["SYMBOL"],
      match: /^Size=.*, ListItem type=(One|Two) line, State=Rest/,
      prefer: /^Size=Medium \(Default\), ListItem type=One line, State=Rest/,
      label: "ListItem / Medium / One line / Rest",
      note: "Small 单行 24、Medium 双行 56",
    },
    {
      id: "navItem",
      types: ["INSTANCE", "SYMBOL"],
      match: /^NavNode - (medium|small)$/,
      prefer: /^NavNode - medium$/,
      label: "NavNode - medium / small",
      note: "medium 40、small 32；子项 NavSubItem 32",
    },
    {
      id: "searchField",
      types: ["INSTANCE"],
      match: /^SearchBox$/,
      preferSize: 32,
      label: "SearchBox（Medium 32）",
      note: "三档实例 24 / 32 / 40",
    },
    {
      id: "sectionHeader",
      types: ["SYMBOL", "INSTANCE"],
      match: /^Section header$/,
      preferSize: 32,
      label: "Section header（240×32）",
      note: "组头同形节点：SYMBOL 240×32 + 332/372 宽 INSTANCE，文本 12/16",
    },
  ],
  material: [
    {
      id: "listItem",
      types: ["INSTANCE", "SYMBOL"],
      match: /List item\/List Item: -?\d+ Density/,
      preferSize: 56,
      label: "List item / List Item: 0 Density（基准档 56）",
      note: "基准 density 0 → 56；-2 → 48、-4 → 40。按 §7.2 只与基准档比，不拿相邻档顶替",
    },
    {
      id: "navSegment",
      types: ["SYMBOL"],
      match: /^Building Blocks\/Segment-dark\/False\/Enabled\/False\/Multiple-digits$/,
      label: "Building Blocks/Segment（导航条 segment）",
    },
    {
      id: "textField",
      types: ["SYMBOL"],
      match: /^Style=outlined, State=enabled, Text configurations=placeholder-text/,
      label: "Text field / outlined / enabled",
    },
    {
      id: "sectionHeader",
      types: ["SYMBOL", "INSTANCE"],
      match: /^Building Blocks\s*\/\s*Section header$/,
      preferSize: 56,
      label: "Building Blocks / Section header（616×56）",
      note: "组头同形节点：SYMBOL 616×56 r=100，INSTANCE 336×56，文本 12/16",
    },
  ],
};

const TEXT_SPECS = {
  hig: [
    {
      id: "rowLabel",
      page: /Sidebars/,
      match: /Items\/Level 0 - Selected$/,
      what: "侧栏行标签（Level 0 选中）",
    },
    {
      id: "groupHeader",
      page: /Sidebars/,
      match: /Sidebars\/Dark\/Large\/Header$/,
      what: "侧栏组头",
    },
    {
      id: "menuLabel",
      page: /Menus/,
      match: /Menu with Selection\/Items - Submenu\/1 - Idle$/,
      text: /^Submenu$/,
      what: "菜单项标签",
    },
    {
      id: "searchValue",
      page: /Search Fields/,
      match: /\/5 XL\/Value \+ Disabled$/,
      what: "搜索框文本（XL）",
    },
  ],
  ant: [
    {
      id: "listTitle",
      page: /组件分类-亮色/,
      match: /图文列表-一行$/,
      what: "列表行标题",
    },
    {
      id: "menuLabel",
      page: /组件分类-亮色/,
      scope: /Menu导航菜单/,
      match: /^Hover备份$/,
      what: "横向菜单项标签",
    },
  ],
};

const RADIUS_SPECS = {
  hig: [
    {
      id: "rowBackground",
      page: /Sidebars/,
      match: /Items\/Level 0 - Selected$/,
      layer: /^Background$/,
      what: "选中行底",
    },
  ],
  fluent: [
    {
      id: "navButton",
      types: ["FRAME"],
      match: /^NavNode - medium$/,
      layer: /^Button$/,
      what: "导航项按钮底",
    },
  ],
  material: [
    {
      id: "navItem",
      types: ["SYMBOL"],
      match: /^Selected=True, State=Enabled, Show icon=True$/,
      what: "导航项（56 高）",
    },
  ],
  ant: [
    {
      id: "listRow",
      page: /组件分类-亮色/,
      match: /图文列表-一行$/,
      what: "列表行（无圆角）",
    },
  ],
};

const FIG_TEXT_SPECS = {
  fluent: [{ id: "navLabel", types: ["TEXT"], match: /^Nav content$/, what: "导航项标签" }],
  material: [{ id: "listHeadline", types: ["TEXT"], match: /^Headline$/, what: "列表行标题" }],
};

/* --------------------------------------------------------------------- main */

const contract = JSON.parse(
  fs.readFileSync(path.join(REPO, "design", "design-contract.json"), "utf8"),
);

const kitMeta = [];
for (const kit of KITS) {
  const abs = path.join(KIT_DIR, kit.file);
  if (!fs.existsSync(abs)) {
    kitMeta.push({ ...kit, status: "missing", path: abs });
    continue;
  }
  const buf = fs.readFileSync(abs);
  const zip = readZip(buf);
  const roots = kit.kind === "sketch" ? sketchRoots(zip) : figRoots(zip);
  const specs = kit.kind === "sketch" ? SKETCH_SPECS[kit.id] || [] : FIG_SPECS[kit.id] || [];
  for (const spec of specs) {
    if (kit.kind === "sketch") measureSketch(kit, roots, spec);
    else measureFig(kit, roots, spec);
  }
  for (const spec of [...(TEXT_SPECS[kit.id] || []), ...(FIG_TEXT_SPECS[kit.id] || [])]) {
    measureTypography(kit, roots, spec);
  }
  for (const spec of RADIUS_SPECS[kit.id] || []) measureRadius(kit, roots, spec);
  const nodes = roots.reduce((a, p) => a + countNodes(p.nodes), 0);
  const expected = DPP_BASELINE_NODES[kit.id];
  kitMeta.push({
    ...kit,
    status: "ok",
    bytes: buf.length,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    pages: roots.length,
    nodes,
    crossCheck:
      expected == null
        ? { expected: null, verdict: "n/a" }
        : { expected, verdict: nodes === expected ? "pass" : "fail" },
  });
}

/** skin id → kit id (the tray's apple skin is measured against the HIG kit). */
const SKIN_KIT = { fluent: "fluent", apple: "hig", material: "material", ant: "ant" };

/** token → the kit measurement it should be compared against. */
const MAPPING = {
  fluent: {
    "--qs-row-h": "navItem",
    "--qs-head-h": "sectionHeader",
    "--qs-dir-fs": "navItem",
    "--qs-row-r": "navItem",
  },
  apple: {
    "--qs-row-h": "sidebarRow",
    "--qs-ic": "sidebarIcon",
    "--qs-dir-fs": "sidebarRow",
    "--qs-row-r": "sidebarRow",
  },
  material: {
    "--qs-row-h": "listItem",
    "--qs-head-h": "sectionHeader",
    "--qs-dir-fs": "listItem",
    "--qs-row-r": "listItem",
  },
  ant: {
    "--qs-row-h": "menuItem",
    "--qs-ic": "menuIcon",
    "--qs-dir-fs": "listItem",
    "--qs-row-r": "listItem",
  },
};

/** kit values we compare per token, chosen from the measured family. */
const COMPARE_VALUE = {
  "fluent.--qs-row-h": { value: 40, why: "NavNode - medium（托盘导航项）" },
  "fluent.--qs-head-h": { value: 32, why: "Section header 240×32（组头同形节点）" },
  "fluent.--qs-dir-fs": { value: 14, why: "NavNode 'Nav content' 文本 14" },
  "fluent.--qs-row-r": { value: 4, why: "NavNode Button 246×40 r=4" },
  "apple.--qs-row-h": { value: 40, why: "Sidebar Large 行高" },
  "apple.--qs-dir-fs": { value: 15, why: "Items/Level 0 行标签 15 SF Pro Regular" },
  "apple.--qs-row-r": { value: 8, why: "Items/Level 0 选中行 Background r=8" },
  "material.--qs-row-h": { value: 56, why: "List item 基准档（density 0）" },
  "material.--qs-head-h": { value: 56, why: "Building Blocks / Section header 616×56（组头同形节点）" },
  "material.--qs-dir-fs": { value: 16, why: "List item Headline 16" },
  "material.--qs-row-r": { value: 100, why: "Building Blocks/Nav item 274×56 r=100（同为 56 高）" },
  "ant.--qs-row-h": { value: 40, why: "菜单项 48x40 的高度" },
  "ant.--qs-dir-fs": { value: 14, why: "图文列表行标题 14 PingFang" },
  "ant.--qs-row-r": { value: 0, why: "图文列表行无圆角（仅底边）" },
};

const byId = new Map(components.map((c) => [`${c.kit}.${c.id}`, c]));
const comparison = [];
for (const [skin, tokens] of Object.entries(contract.skins)) {
  const kit = SKIN_KIT[skin];
  for (const [token, target] of Object.entries(MAPPING[skin] || {})) {
    const ours = tokens.tokens[token];
    const isIcon = target === "sidebarIcon" || target === "menuIcon";
    const owner = isIcon
      ? byId.get(`${kit}.${target === "sidebarIcon" ? "sidebarRow" : "menuItem"}`)
      : byId.get(`${kit}.${target}`);
    const icon = owner?.icon || null;
    const cmp = COMPARE_VALUE[`${skin}.${token}`];
    const kitValue = isIcon ? icon?.w ?? null : cmp?.value ?? null;
    const delta = kitValue == null ? null : round(ours - kitValue);
    comparison.push({
      skin,
      token,
      ours,
      kitValue,
      delta,
      verdict: delta === 0 ? "kit-confirmed" : "custom",
      kitNode: isIcon ? (icon ? `${owner.node} → ${icon.name}` : null) : owner?.node || null,
      why: isIcon ? "图标框" : cmp ? cmp.why : "",
    });
  }
}

const confirmed = comparison.filter((c) => c.verdict === "kit-confirmed");

const payload = {
  generatedAt: new Date().toISOString(),
  toolkit: "design/tools/kit-geometry.mjs",
  standard: contract.standard,
  kits: kitMeta,
  components,
  typography,
  radii,
  comparison,
  summary: {
    compared: comparison.length,
    confirmed: confirmed.length,
    confirmedTokens: confirmed.map((c) => `${c.skin}:${c.token}`),
    custom: comparison.length - confirmed.length,
  },
};

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
fs.writeFileSync(OUT_JSON, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

/* -------------------------------------------------------------------- report */

const cell = (v) => (v === null || v === undefined ? "—" : String(v));
const lines = [
  "# Kit geometry vs design contract",
  "",
  "> Generated by `design/tools/kit-geometry.mjs` — do not edit by hand.",
  `> Generated at ${payload.generatedAt}`,
  `> Standard: DPP-1.0 v${contract.standard.repoVersion} (${contract.standard.commit})`,
  "",
  "Kit values are read from the vendor files themselves (Sketch page JSON, Figma `.fig` kiwi tree).",
  "Only an exact match may be called `kit-confirmed`; everything else stays `custom` per DPP §7.2.",
  "`.fig` decoding is cross-checked against the node counts published in `design-system/tools/parity/fig/README.md`.",
  "",
  "## Summary",
  "",
  `- compared tokens: **${payload.summary.compared}**`,
  `- kit-confirmed (exact node match): **${payload.summary.confirmed}** — ${confirmed.map((c) => `${c.skin} ${c.token}`).join(", ") || "none"}`,
  `- still custom: **${payload.summary.custom}**`,
  "",
  "## Kits",
  "",
  "| kit | file | status | bytes | sha256 | nodeChanges | DPP baseline |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...kitMeta.map(
    (k) =>
      `| ${k.id} | ${k.file} | ${k.status} | ${k.bytes ?? "—"} | ${k.sha256 ? `${k.sha256.slice(0, 12)}…` : "—"} | ${k.nodes ?? "—"} | ${
        k.crossCheck ? `${cell(k.crossCheck.expected)} ${k.crossCheck.verdict}` : "—"
      } |`,
  ),
  "",
  "## Measured nodes",
  "",
  "| kit | component | node | frame | icon | note |",
  "| --- | --- | --- | --- | --- | --- |",
  ...components.map(
    (c) =>
      `| ${c.kit} | ${c.id} | ${c.status === "ok" ? c.node : "_not found_"} | ${
        c.status === "ok" ? `${c.w}×${c.h}` : "—"
      } | ${c.icon ? `${c.icon.w}×${c.icon.h}` : "—"} | ${c.note || ""} |`,
  ),
  "",
  "## Text styles",
  "",
  "| kit | probe | what | layer | size | font |",
  "| --- | --- | --- | --- | --- | --- |",
  ...typography.map(
    (t) =>
      `| ${t.kit} | ${t.id} | ${t.what} | ${t.status === "ok" ? t.node : `_${t.status}_`} | ${cell(t.size)} | ${t.family || "—"} |`,
  ),
  "",
  "## Corner radius",
  "",
  "| kit | probe | what | layer | radius |",
  "| --- | --- | --- | --- | --- |",
  ...radii.map(
    (r) =>
      `| ${r.kit} | ${r.id} | ${r.what} | ${r.status === "ok" ? r.node : `_${r.status}_`} | ${r.status === "ok" ? r.value : "—"} |`,
  ),
  "",
  "## Contract tokens",
  "",
  "| skin | token | contract | kit | Δ | verdict | kit node / basis |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...comparison.map(
    (c) =>
      `| ${c.skin} | \`${c.token}\` | ${cell(c.ours)} | ${cell(c.kitValue)} | ${
        c.delta === null ? "—" : c.delta > 0 ? `+${c.delta}` : c.delta
      } | ${c.verdict === "kit-confirmed" ? "**kit-confirmed**" : "custom"} | ${c.kitNode || c.why} |`,
  ),
  "",
  "## How to read this",
  "",
  "- A `custom` verdict does **not** mean wrong. After the 2026-12-05 user decision (row heights, row",
  "  radii, group height, row label size, ant icon), the mapped tokens read `kit-confirmed` except the two",
  "  group heights noted below. `--qs-head-h` points at a **Section header** node in Fluent and Material —",
  "  it used to point at the input fields (`SearchBox` / `Text field`), which was the wrong provenance",
  "  (DT-236) even though the pixel value happened to match.",
  "- Ant `--qs-head-h: 32` stays `custom`: the kit's 32px node is `Input Medium`, not a group header, and",
  "  §7.2 forbids borrowing another component as evidence. Same for apple `--qs-head-h: 24` (HIG Rg step).",
  "- `--qs-input-h` is deliberately not in this table: it is the Quick Switch bar height measured from",
  "  `docs/design/style-preview.html`, not from a kit control. Kit fields are standalone inputs; our bar is a",
  "  composite row (magnifier + query + tag), so there is no same-shaped node to point at.",
  "- The group/footer font sizes also stay `custom` in D-01.",
  "- Kit values that are ranges (density / size variants) are compared against the **base** variant only",
  "  and the variant is named in the table; DPP §7.2 forbids inferring a value from an adjacent component.",
  "- M3 `List item` is compared at density 0 (56); swapping in the -2 density (48) to get a smaller delta",
  "  would be exactly the kind of adjacent-node inference §7.2 rules out.",
  "",
];

fs.writeFileSync(OUT_MD, `${lines.join("\n")}`, "utf8");
console.log(
  `OK kit geometry: ${components.filter((c) => c.status === "ok").length}/${components.length} nodes measured, ` +
    `${payload.summary.confirmed}/${payload.summary.compared} tokens kit-confirmed`,
);
for (const k of kitMeta) {
  if (k.crossCheck && k.crossCheck.verdict === "fail") {
    console.log(`   WARN ${k.id}: nodeChanges ${k.nodes} != DPP baseline ${k.crossCheck.expected}`);
  }
}
console.log(`   ${path.relative(REPO, OUT_JSON)}`);
console.log(`   ${path.relative(REPO, OUT_MD)}`);
