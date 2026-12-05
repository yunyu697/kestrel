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

- `design/render-audit/kit-geometry.json` — kits (bytes + sha256), 12 measured nodes, 9 token comparisons
- `design/render-audit/KIT-VS-CONTRACT.md` — the same, as a table

Rules encoded in the script:

- `.sketch` → unzip, read `pages/*.json`, walk `layers`
- `.fig` → unzip `canvas.fig`, split `fig-kiwi` v101 blocks, inflate the schema (raw deflate),
  zstd-decompress the node data, decode with `kiwi-schema`
- a token is marked `kit-confirmed` **only** when the measured value equals the contract value exactly;
  a size/density family is compared against the named variant, never inferred from a neighbour (DPP §7.2)

Kit files are machine-local and large; only the measurements are committed.
