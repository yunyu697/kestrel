# design/tools

Dev-only helpers. Nothing here runs in the app build or in CI.

## kit-geometry.mjs

Measures real node geometry inside the four vendor kits so the design contract can
distinguish "value taken from the design sheet" from "value equal to an official kit node".

```powershell
# once, on a machine that has the kits (D:\DesignKits by default)
npm i --no-save --no-package-lock kiwi-schema@0.5.0   # .fig schema decoder
node design/tools/kit-geometry.mjs
# or: KIT_DIR=D:/DesignKits node design/tools/kit-geometry.mjs
```

Outputs (both committed, they are the evidence):

- `design/render-audit/kit-geometry.json` — kits (bytes + sha256), 12 measured nodes,
  8 text styles, 4 corner radii, 17 token comparisons
- `design/render-audit/KIT-VS-CONTRACT.md` — the same, as a table

Rules encoded in the script:

- `.sketch` → unzip, read `pages/*.json`, walk `layers`; text size from
  `attributedString.attributes[].MSAttributedStringFontAttribute.attributes.size`,
  radius from `fixedRadius` / `points[].cornerRadius`
- `.fig` → unzip `canvas.fig`, split `fig-kiwi` v101 blocks, inflate the schema (raw deflate),
  zstd-decompress the node data, decode with `kiwi-schema`; text size from `fontSize`,
  radius from `cornerRadius`
- a token is marked `kit-confirmed` **only** when the measured value equals the contract value exactly;
  a size/density family is compared against the named variant, never inferred from a neighbour (DPP §7.2)

Kit files are machine-local and large; only the measurements are committed.

## contract-tables.cjs

Regenerates the token and element tables inside `design/DESIGN-CONTRACT.md` from
`design/design-contract.json` + `design/render-audit/design-baseline.json`, so the
document cannot drift from the contract when a token or the design sheet changes.

```powershell
node e2e/design-audit.mjs --baseline   # refresh the design-side numbers first
node design/tools/contract-tables.cjs  # rewrite the tables in place
```

