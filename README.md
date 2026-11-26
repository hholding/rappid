# rappid

Print-ready PDFs from Figma. rappid is a free Figma plugin that turns frames into PDF/X-4 files in CMYK or grayscale, with TrimBox and BleedBox, and converts them on your own computer. It also creates print-size pages with bleed and crop marks and checks image resolution.

- Website: https://rappid-print.vercel.app
- Feedback: https://haas-inc.notion.site/424da536af8f8097bb0af678e5bec7de?pvs=105
- Roadmap: https://haas-inc.notion.site/rappid-roadmap
- License: AGPL-3.0-or-later (see `LICENSE` and `NOTICE`)

## How it works

The plugin runs entirely inside Figma. The main thread (`src/plugin/code.js`) reads the selection, creates pages and exports frames as PDF through the Figma API. The plugin window (`src/plugin/ui/`) converts those PDFs in a Web Worker with MuPDF and Little CMS compiled to WebAssembly (`src/convert/`):

- RGB colors, gradients and images are converted with an ICC profile (16-bit, relative colorimetric with black point compensation), using the sRGB profile Figma embeds as source.
- Text, fine strokes and crop marks can be set to pure black (0/0/0/100): before export the plugin recolors them in a temporary copy with a marker color close to black, which the converter maps to K only.
- PDF/X-4 output intent, XMP metadata, TrimBox/BleedBox from a slice named “Trimbox”, optional downsampling, cropping and scaling.

The manifest declares no network access; nothing leaves the device.

## Build

Requirements: Node.js 22 or later.

```sh
npm install
npm run profiles   # fetches the ICC profiles into profiles/ (not in the repository)
npm run build      # plugin in dist/rappid/
```

`npm run build:dev` builds a development version with an extra menu command **Run self-test**, which creates test pages next to your content, checks them and removes them again. The published version does not contain it.

Import in Figma Desktop: **Plugins → Development → Import plugin from manifest…** → `dist/rappid/manifest.json`.

`npm run profiles` downloads the profiles from their publishers (ECI, ICC Profile Registry, Ghostscript). Some Adobe profiles are read from the Windows color folder if present; they are optional and not bundled. Check the terms of each profile before you distribute a build; see `NOTICE` and the Licenses page.

## Tests

```sh
npm test                # unit and conversion tests (needs npm run profiles)
npm run test:browser    # builds the plugin and clicks through the interface in Chrome (set CHROME if needed)
npm run loadtime        # time until the plugin window is ready
```

Further tests compare against private reference files and are not part of this repository; they are skipped automatically.

## Other commands

| Command | Purpose |
|---|---|
| `npm run site` | Builds the static website from `site-src/` into `site/` (see `site/DEPLOY.md`) |
| `npm run screenshots` | Real screenshots of the interface into `out/shots/` |
| `npm run publishing` | Figma Community listing texts and images into `publishing/` |
| `npm run docs` | Regenerates this README and `NOTICE` from `docs-src/` |
| `npm run check:eci` | Checks whether eci.org allows loading profiles at runtime (CORS) |

The product name, links and company details live in one place: `src/config.js`. Renaming means changing `NAME` there, replacing the word mark in `assets/`, and running `npm run docs`, `npm run build`, `npm run site` and `npm run publishing`.

## Repository layout

| Path | Content |
|---|---|
| `src/convert/` | Conversion: color management, content streams, gradients, images, JPEG encoder, PDF/X-4, page boxes, single PDF / ZIP |
| `src/shared/` | Logic without the Figma API: formats, units, page geometry, size and resolution checks, export state |
| `src/plugin/code.js`, `src/plugin/main/` | Plugin main thread: export with marker copy, create, check, self-test, storage |
| `src/plugin/ui/` | Interface without framework; `i18n.js` holds all texts (English and German) |
| `src/plugin/engine.js` | Conversion engine in the Web Worker |
| `src/config.js` | Name, links, company details |
| `assets/` | Word mark, typeface |
| `site-src/`, `site/` | Website sources and the generated static site |
| `publishing-src/`, `publishing/` | Figma Community listing |
| `scripts/` | Build, profiles, website, screenshots, listing |
| `test/` | Node tests, `test/browser/` interface tests, `test/lib/` helpers and a mock of the Figma API |
| `tools/` | Small helpers to inspect PDFs, JPEGs and memory |
| `cli/convert.mjs` | Command-line conversion with the same engine |

## Disclaimer

rappid is provided without warranty. Always check exported PDFs before printing and ask your print shop for a proof. Figma is a trademark of Figma, Inc.; rappid is not affiliated with Figma, Inc.

© 2026 Haas Holding UG (haftungsbeschränkt)
