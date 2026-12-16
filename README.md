# MkT Toolkit Toolkit

MkT Toolkit is a browser-based collection of small utilities for reporting, communication, and everyday workflow. It uses vanilla HTML, CSS, and JavaScript with no build step, server, or npm installation.

## Run

Open `index.html` directly in Chrome or Edge, or use VS Code Live Server on port `5501`. - Each tool also has its own URL (`/convert/`, `/qr/`, …) served from a static copy of the shell with `<base href="../">` and `window.MKT_ROUTE`, so links land directly on the app instead of hashing. `file://` keeps hash routing.
- The home page can bundle selected tools and their local dependencies into one standalone `.html` file; open that file directly afterward. Most tools work from `file://`; Website Screenshot needs its configured Google Apps Script or Cloudflare Worker fetcher for remote pages.

## Tools

| Tool | Entry | Purpose |
| --- | --- | --- |
| FX Rate Daily Currency Report | `/currency/` (`#/currency`, `apps/style.css` + `apps/script.js`) | Convert a Counter Rate Excel workbook into horizontal or vertical PNG presentation output. |
| QR Code Generator | `/qr/` (`#/qr`, `apps/qr.css` + `apps/qr.js`) | Generate URL, text, vCard, mail, Wi-Fi, phone, and other QR codes with PNG, SVG, and PDF export. |
| Convert Text | `/convert/` (`#/convert`, `apps/converttext.css` + `apps/converttext.js`) | Convert text case and clean repeated spaces with separate input and output panes. |
| Website Screenshot | `/screenshot/` (`#/screenshot`, `apps/screenshot.css` + `apps/js/`) | Fetch and capture remote HTML as PNG, JPG, or PDF with progress reporting. |
| Template Assembler | `/assembler/` (`#/assembler`, `apps/assembler.css` + `apps/js/assembler.js`) | Combine a layout image with selectable header and footer templates. |
| PDF Merge | `/pdf/` (`#/pdf`, `apps/pdf-merge.css` + `apps/pdf-merge.js`) | Merge and optimize multiple PDFs locally without rasterizing their pages. |
| Bandingkan File | `/diff/` (`#/diff`, `apps/diff.css` + `apps/diff.js`) | Compare two files (Word, Excel, PDF, CSV, text) and show line-by-line changes with word-level highlights. |

## Project Notes

- The service worker precaches static app pages, styles, scripts, bundled libraries, and images for offline use. Bump the `CACHE` version in `sw.js` when changing cache policy or removing cached files.
- Vendor libraries are bundled in `libs/` for offline-first operation. Known versions: html2canvas `1.4.1`, SheetJS xlsx `0.18.5`, qrcode-generator (Kazuhiko Arase, header carries no version). `html-to-image.min.js` and `pdf-lib.min.js` are minified builds with the version header stripped — verify against upstream before replacing.
- Daily Currency exports must remain `1920x1080` horizontal or `1080x1920` vertical.
- The Screenshot tool still needs an external fetcher to bypass remote-site CORS restrictions.
- Maker profile and recent changes live in `maker-data.js` and render on `the-maker.html`.

## Documentation

- `AGENTS.md` contains contributor and AI-agent rules.
- `MEMORY.md` contains durable project context and working preferences.
- `CHANGELOG.md` records user-visible changes and must stay aligned with `maker-data.js`.
