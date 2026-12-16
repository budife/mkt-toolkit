# AGENTS.md — MkT Toolkit Toolkit

> Panduan untuk AI agent / contributor yang bekerja di repo ini.

## 1. Project Overview

MkT Toolkit adalah **Excel Report Studio & Toolkit** — kumpulan utilitas kecil berbasis browser tanpa build step, tanpa server, dan tanpa instalasi npm.

- Buka `index.html` langsung di browser desktop modern.
- Semua logic jalan client-side. Lib di-bundle offline di `libs/`.
- Live Server (VS Code) pakai port `5501` — lihat `.vscode/settings.json:1`.

Branding: MkT Toolkit, warna utama `--red: #db0011`, `--ink: #17212b`, font `Univers 45 Light` fallback `Arial`. Logo di `assets/mkt-logo.png`.

## 2. Struktur Proyek

```
mkt-toolkit/
├── index.html          # SPA shell: satu header + footer, isi dirender router
├── app.js              # Hash router (#/qr, #/convert, ...) + pemuat CSS/script per app
├── registry.js         # window.MKT_APPS — sumber data tunggal tiap app
├── views.js            # window.MKT_VIEWS — markup tiap view (home, maker, 6 app)
├── theme.css           # Design system + aturan shell (header/body/footer)
├── home.css            # Grid kartu di home
├── maker.js            # Home grid builder dari MKT_APPS + hook mount
├── maker-data.js       # Shared maker profile and recent changes data
├── the-maker/index.html # Redirect lama → index.html#/maker
├── offline-export.js / offline-ui.js / offline-ui.css  # Export HTML satu file
├── sw.js / manifest.json                              # Service worker + PWA
├── assets/             # mkt-logo.png dkk
├── libs/               # Vendor offline (jangan hapus)
│   ├── xlsx.full.min.js       # Daily Currency
│   ├── qrcode-generator.js    # QR Code
│   ├── html-to-image.min.js   # Screenshot / Assembler
│   └── pdf-lib.min.js         # Screenshot PDF export
└── apps/               # Aset tiap app: *.css + *.js (markup ada di views.js)
    ├── style.css / script.js                        # Daily Currency (.tmp-ppt/ cache lokal)
    ├── qr.css / qr.js
    ├── converttext.css / converttext.js
    ├── screenshot.css / js/                          # pakai Cloudflare Worker untuk proxy
    ├── assembler.css / js/assembler.js
    ├── pdf-merge.css / pdf-merge.js / pdf-drop.js
    └── maker-page.js
```

> `README.md` harus selalu list semua tools. Jika tambah/hapus tool, update `README.md`, kartu grid di `maker.js` (`cardOrder`), dan tabel `AGENTS.md` §4 bersamaan.

## 3. Tech Stack & Constraints

- **Vanilla HTML/CSS/JS only.** Jangan menambahkan `package.json`, `npm install`, bundler (vite/webpack), atau framework.
- **Offline-first:** semua dependency harus tetap di `libs/`. Jangan ganti dengan CDN kecuali ada fallback offline.
- **No server required:** semua tool harus tetap bisa dibuka via `file://` atau Live Server. Pengecualian: `screenshot` butuh Worker untuk bypass CORS — jangan dihapus tanpa pengganti.
- **Export size:** Daily Currency PNG harus `1920x1080` (horizontal) / `1080x1920` (vertical). Jangan ubah tanpa konfirmasi.
- **Browser target:** Chrome/Edge desktop modern.

## 4. Daftar Tools

| Tool | Entry | Deskripsi |
|------|-------|-----------|
| FX Rate Daily Currency Report | `/currency/` → `#/currency` — `apps/style.css` + `apps/script.js` | Convert workbook Counter Rate (Excel) jadi PNG presentasi |
| QR Code Generator | `/qr/` → `#/qr` — `apps/qr.css` + `apps/qr.js` | URL/text/WA/phone/email/WiFi → QR downloadable |
| Convert Text | `/convert/` → `#/convert` — `apps/converttext.css` + `apps/converttext.js` | Upper/lower/title/sentence case |
| Website Screenshot | `/screenshot/` → `#/screenshot` — `apps/screenshot.css` + `apps/js/` | Capture URL jadi PNG/JPG/PDF via Worker + html2canvas |
| Template Assembler | `/assembler/` → `#/assembler` — `apps/assembler.css` + `apps/js/assembler.js` | Gabung header + layout image + footer jadi email HTML/Image |
| PDF Merge | `/pdf/` → `#/pdf` — `apps/pdf-merge.css` + `apps/pdf-merge.js` | Merge + optimasi banyak PDF tanpa rasterisasi |
| Bandingkan File | `/diff/` → `#/diff` — `apps/diff.css` + `apps/diff.js` | Banding 2 file (Word, Excel, PDF, CSV, teks) → diff baris + highlight kata |

Home grid dibangun `maker.js` dari `window.MKT_APPS` (`registry.js`), diurutkan A-Z. Kartu, route, dan offline export membaca data yang sama. Tiap tambah app wajib: entri `registry.js`, markup di `views.js`, baris tabel §4, dan baris di `README.md`.


> URL short-link: `/<tool>/` (e.g. `/mkt-toolkit/convert/`) adalah halaman nyata yang memuat shell SPA (`index.html`) dengan `<base href="../">` + `window.MKT_ROUTE`. Jangan dihapus; tanpa itu GitHub Pages mengembalikan 404 untuk path tanpa hash. Di http(s) kartu/link hash diarahkan ke `/<tool>/`; di `file://` hash tetap dipakai. Router juga menormalisasi `#/mkt-toolkit/<tool>` dan menggugah `/<tool>/` → `#/<tool>` saat halaman dibuka via shell.

## 5. Konvensi Code

- **JS:** vanilla, `var`/`function` style existing (jangan refactor massal ke ES module jika file lain masih IIFE). Jaga `maker.js` (home grid builder) tetap global.
- **CSS:** pakai custom properties di `:root` (`home.css:1`). Satu tool = satu `*.css` + `footer.css`. Jangan duplikasi style maker.
- **HTML:** tiap tool page wajib include `footer.css` + entry maker (`creator-link` → `../the-maker.html`, lihat `theme.css`) + `../maker.js` di akhir body. Modal maker sudah dihapus; halaman maker ada di `the-maker.html`.
- **Bahasa:** UI mix EN/ID, tapi code comment pakai EN. Changelog/recent changes di `the-maker.html` (data dari `maker-data.js`) pakai ID.
- **Aset:** jangan commit file besar/binary ke git. `.tmp-ppt/` adalah cache lokal.

## 6. Cara Menjalankan & Test

```powershell
# Paling sederhana — buka langsung
start index.html

# Atau via VS Code Live Server (port 5501)
# Right-click index.html -> Open with Live Server
```

Tidak ada unit test / build. Verifikasi manual:
1. Buka `index.html` → cek 6 kartu muncul (semua dari `MKT_APPS` di `registry.js`).
2. Klik tiap kartu / buka `#/qr`, `#/convert`, `#/screenshot`, `#/assembler`, `#/pdf`, `#/currency` → cek upload/preview/download jalan + link `budd` di header ada.
3. Klik `budd` (atau `#/maker`) → tab Profile/Updates switch.

## 7. Changelog And Recent Changes

- Every user-visible change that will be committed must add or update the newest entry in `CHANGELOG.md`.
- The newest `CHANGELOG.md` entry must match the first item in `maker-data.js` under `changes`.
- Keep the version, date, title, and description synchronized between both files.
- Do not wait for a separate request to update recent changes; include it in the same change set and commit.
- `MEMORY.md` stores durable project context and should only change when project conventions or stable preferences change.

## 8. Guideline untuk Agent

- **Baca dulu file yang akan diubah** (`Read` sebelum `Edit`).
- **Edit minimal:** prefer `Edit` file existing daripada `Write` baru. Jangan bikin `*.md` baru kecuali diminta.
- **Cek dampak ke `index.html` + `README.md`** tiap ubah/tambah app.
- **Jangan ubah `libs/`** tanpa alasan kuat + verifikasi offline tetap jalan.
- **Screenshot Worker:** jika ubah view screenshot (`views.js`) / `apps/js/*`, pastikan `sandbox="allow-same-origin"` dan lifecycle `srcdoc` tetap benar (lihat git log `127ff7f`, `615d2a2`).
- **Verifikasi via browser** setelah perubahan (bukan cuma `git diff`).
- **Layout viewport-first:** halaman harus menyesuaikan tinggi viewport; jangan membuat seluruh body/page scroll. Jika konten terlalu panjang, batasi overflow ke area konten internal yang relevan.

## 9. Yang Tidak Boleh Dilakukan

- Menambah build step / `node_modules` di repo root.
- Menghapus/mengganti lib offline dengan CDN-only.
- Mengubah ukuran export Daily Currency tanpa persetujuan.
- Commit secret / API key Worker ke repo.
- Membuat file dokumentasi baru yang duplikat (`AGENT.md` vs `AGENTS.md` — pakai `AGENTS.md` ini saja).

## 10. Git

- Branch utama `main`. Commit message singkat, pakai prefix `Tool:` mis. `Screenshot: fix image proxy`.
- Selalu `git status` + `git diff` sebelum commit. Jangan `force-push`.

---
*Last updated: 2026-12-15 — SPA: satu shell + hash router (`app.js`), markup di `views.js`, metadata di `registry.js`, aset di `apps/`; halaman `tools/*.html` dihapus.*
