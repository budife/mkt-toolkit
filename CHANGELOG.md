# Changelog

All notable user-visible changes are recorded here. The newest entry must match the first item in `maker-data.js` under `changes`.

## v2.8.40 — 30 Dec 2026

- Bandingkan File: setelah Compare selesai, upload Old/New dan bar opsi otomatis dirapatkan jadi bar compact satu baris dengan `[Old] nama` vs `[New] nama`, tombol "Ubah File ▾"/"Expand", "Compare Ulang", dan "Clear". Panel RESULT naik ke atas dan mendapat ruang vertikal lebih luas.
- Tambahan tombol "Fullscreen" (⛶) di panel RESULT. Mode fullscreen memakai `position: fixed; inset: 0; z-index: 9999; height: 100vh; width: 100vw; border-radius: 0; background: #FFFFFF`; header/tabs/ringkasan tetap flex-shrink 0 dan area perbandingan flex 1/min-height 0/overflow auto. Keluar dengan tombol Exit Fullscreen atau Esc.
- Divalidasi di headless Chrome: upload 2 file text, Compare -> controls hidden true, compact hidden false, fullscreen enabled; fullscreen position fixed/inset 0/z-index 9999, Esc keluar dan label kembali Fullscreen, expand controls -> controls hidden false/compact hidden true/aria-expanded true. `node --check` lulus. SW v68.

## v2.8.39 — 30 Dec 2026

- Perbaikan Bandingkan File: kotak visual PDF kini dipaint langsung setelah kolom lama/baru ditempatkan, bukan lewat `requestAnimationFrame`, sehingga kotak tetap muncul dan tidak tertunda. PDF dirender dengan `intent:'print'`; text layer PDF opsional dan skalanya disinkronkan dengan canvas.
- Kotak beda difilter per cluster (minimal 16 px beda, maks 200 kotak per halaman); PDF 1 vs 2 halaman menampilkan missing page dengan benar. Tombol Compact/Full Width kini juga menyesuaikan class card dan label.
- Divalidasi di headless Chrome: simple vs simple2 44 kotak/2 halaman, identik 0 kotak, 2 vs 2 16 kotak, 1 vs 2 30 kotak + 1 missing, Text Diff 13 baris. `node --check` dan static smoke lulus. SW v67.

## v2.8.38 — 30 Dec 2026

- Bandingkan File kini punya tampilan visual asli untuk PDF, DOCX, dan gambar, bukan jatuh ke Text Diff. PDF dirender 2 halaman dengan dua kolom lama/baru dan kotak perbedaan; DOCX dipecah per blok dengan hanya baris lama di kolom lama dan baris baru di kolom baru; gambar memakai side-by-side, overlay difference, dan slider drag. Ringkasan sekarang tampil di atas hasil dengan chip baris + meta format, tombol Compact/Full Width, dan tab Visual Compare aktif.
- Perbaikan akar PDF: `File.arrayBuffer()` mengembalikan Promise, sehingga `new Uint8Array(...)` menghasilkan array kosong dan pdf.js melaporkan file 0 byte. Buffer kini diselesaikan sebelum dicetak dan divalidasi `byteLength`; DOCX juga memakai alur buffer yang sama. Tambahan `requestAnimationFrame` pada overlay PDF agar ukuran overlay tidak dihitung sebelum DOM ditempatkan.
- Text Diff tetap ada: garis PDF dikelompokkan berdasarkan jarak X sebelum digabung, sehingga kalimat tidak terpecah. Saat visual gagal, fallback Text Diff dengan pesan error jelas.
- Divalidasi di headless Chrome: PDF 2 halaman 4 canvas non-blank, DOCX 10 pane/16 token, gambar 3 mode, teks 2/2/3; summary dan status benar. `node tests/static-smoke.test.js` lulus 11 halaman, 7 view, 60 asset cache. SW v66 dengan `libs/mammoth.min.js` di grup diff.

## v2.8.37 — 29 Dec 2026

- Footer global ditulis ulang dan dipakai seragam di 9 halaman (home, 7 tool, /maker): "MKT Toolkit" 700/14px + "Your Daily Routine" 13px + "© 2026 · Crafted by budd" 12px; ikon Instagram/LinkedIn/Github di kotak 34×34 radius 8, #F7F6F2, border #E4E1D8, warna #5A6055, hover #F1F5EA/#5C7A29, transition all .2s. Inner max-width 1120, padding 20px 36px (20px 16px di <=640), flex space-between/align center/gap 16; mobile <=640 column center gap 12. Link "← All Tools" dihapus dari semua footer.
- Penulisan brand diganti "MKT Toolkit" (huruf kapital semua + satu spasi) di <title>, meta description/OG, header/navbar, footer, README, CHANGELOG, maker-data, dan metadata PWA; dihapus varian casing lama.
- Divalidasi di browser 9 halaman x 1440/390: footer identik, 3 ikon 34×34, 0 "All Tools", brand casing benar, CSS hover/responsive sesuai. SW v64.

## v2.8.36 — 29 Dec 2026

- Viewport lock sub-tool halaman desktop >900px: `html`/`body`/`#app-view`/`.app-shell` jadi flex column `height:100vh; overflow:hidden`; header/footer `flex-shrink:0`; `.tool-card.main-card` flex 1 min-height 0 max-width 1120 overflow hidden; `.tool-head` fixed dan `.tool-body`/layout flex 1 min-height 0 overflow hidden; panel form/preview memakai `overflow-y:auto` internal (QR, PDF controls/preview, Diff output, Screenshot/Assembler kolom, FX sidebar, Convert panes). QR 901–1079 satu kolom 2 baris dengan preview stretch+scroll; `.pane` Convert min-height 341; `.diff-results` min-height 80. Fallback <=900 tetap scroll halaman normal. Divalidasi 7 route x 1440/1280/1024/901: docH = viewport, header/card/footer utuh, 0 scroll halaman; internal scrollers `scrollHeight > clientHeight`; diff 200 baris tetap terkunci. Fallback 900/390 tetap scroll normal. SW v63.

## v2.8.35 — 29 Dec 2026

- Footer/card spacing: hapus fixed height dan `overflow: hidden` pada `#app-view`, `.app-shell` tool, `.app-body`, `.app-body-scroll`, dan `.tool-card`; `body` jadi flex column `min-height: 100vh`; `#app-view` `flex: 1 0 auto` + `padding-bottom: 48px`; `footer` `flex-shrink: 0` + `margin-top: auto` dan tetap `static` (bukan fixed/absolute). `.tool-card` margin bawah 0 dan `overflow: visible` agar border bawah, radius, dan shadow utuh; halaman scroll natural, bukan scroll internal.
- Home dan `/maker` ikut: `.home`/`.apps-wrap` tidak lagi `height: 100%`/collapse, `.maker-page`/`.maker-page-main`/`.maker-change-scroll` memanjang; footer selalu setelah card dengan gap 48px.
- Divalidasi 9 halaman x 1440/390/320: gap card-footer 48px, footer static, card `overflow: visible`, 0 horizontal scroll. QR/PDF/Screenshot visual dicek: border bawah/radius/shadow utuh, gap 48–49px. SW v62.

## v2.8.34 — 29 Dec 2026

- Responsive layout global: kartu kerja pakai padding 20px 16px dan margin 16px 12px di <=640px; dashboard grid 3 kolom desktop -> 2 kolom <=900px -> 1 kolom <=640px; header dan search berstack di mobile; footer vertical, rata tengah, gap 12px, padding 20px 16px.
- Semua halaman tool: layout dua kolom input/preview menumpuk <=900px (FX <=860px); /qr vCard grid satu kolom <=640px; tombol download QR tinggi minimum 44px; Bandingkan File tumpuk <=900px.
- Divalidasi di browser 9 route x 900/860/640/390/320: 0 page horizontal overflow (root/body), grid/footer/header sesuai, diff dua kolom tampil lalu menumpuk, tombol QR 44px. SW v61.

## v2.8.33 — 29 Dec 2026

- QR: hapus tab "Mail" dan "Wi-Fi"; tab kini hanya URL, vCard, dan Decode QR.
- QR: auto-generate QR saat input URL/vCard berubah (debounce 250ms), termasuk setelah paste vCard bundle; tombol "Generate QR Code" dipindah ke atas panel preview, tepat di bawah label PREVIEW, dan tetap tersedia sebagai tombol manual.
- QR: nama file download URL memakai domain/path tanpa protokol http(s) dan tanpa www (mis. `qr-budife.github.io-mkt-toolkit-qr.png`) dan vCard tanpa nama memakai `qr-vcard.png`.
- QR: default vCard Company "PT Bank HSBC Indonesia" dan Website "https://www.hsbc.co.id/".
- QR: label 12px warna #5A6055 dengan margin-bottom 4px di atas semua field vCard, sehingga tetap terlihat saat kolom terisi penuh.

Divalidasi di browser: 3 tab, label/default vCard, auto-generate saat input dan paste bundle, tombol Generate di atas preview, dan nama file URL.

## v2.8.32 — 29 Dec 2026

- Tab baru "Reverse QR" (decode QR) di /qr, ditambah setelah tab URL/vCard/Mail/Wi-Fi. Kolom kiri berubah dari input teks + tombol Generate menjadi dropzone gambar (drag & drop, klik "Choose Image", paste Ctrl/Cmd+V) untuk PNG/JPG/JPEG/WebP; preview 96px beserta tombol Clear/Remove dan tombol pilih ulang. Panel opsi generator (Error correction, Export size, Module shape, Module color) + tombol Generate + preview+download tersembunyi; kolom kanan menjadi panel Result: badge tipe (URL, vCard, Wi-Fi, Mail, Plain Text), ringkasan field (Nama/Telepon/Email/Perusahaan untuk vCard; SSID/Password/Security untuk Wi-Fi; Email/Subject/Body untuk Mail), kotak read-only raw teks (#F4F3EE, dashed #D5D2C8), tombol "Copy Text", tombol "Open Link ↗" hanya untuk URL, dan "Edit in Generator →" yang mengirim ke tab URL/vCard/Wi-Fi lalu generate. Decoding 100% client-side: jsQR 1.4.0 di-vendor di libs/jsqr.min.js (bukan CDN), dirender ke hidden canvas dan di-decode otomatis saat upload/paste; fallback BarcodeDetector kalau jsQR return kosong, dan resize maksimal 2000px sisi. Error rapi: "No QR code found in this image. Try a clearer or cropped image." atau "Unsupported file type...". Perpindahan tab reset state decode; JSQR dimuat lewat registry.js dan masuk cache SW v58. Perbaikan verifikasi: potong awalan `WIFI:` sebelum split field (sebelumnya field Security kosong), otomatis pindah ke tab Decode saat upload/drop/paste, dan ladder resize 90/75/50/25% agar QR 1000px tetap ter-decode. Divalidasi di browser: tab URL tetap generate, balik ke URL opsi generator kembali muncul, 0 horizontal overflow 1440×900 dan 390×844.

## v2.8.31 — 29 Dec 2026

- Footer di semua halaman dibuat konsisten dan tidak lagi tipis, mepet tepi, atau terpotong: satu markup `.page-footer > .footer-inner` dipakai di home, 7 tool, dan /maker — baris "MKT Toolkit · Your Daily Routine", "© 2026 · Crafted by budd", link "← All Tools", dan 3 tombol sosial 34×34 radius 8. `.footer-inner` max-width 1120px, margin 0 auto, padding 20px 36px (20px 20px <=640px), flex space-between/center/wrap gap 16px; `.page-footer` latar #FFFFFF, border-top 1px #E4E1D8, margin-top 48px. Tombol sosial #F7F6F2/#E4E1D8/#5A6055, hover #F1F5EA/#5C7A29, transisi .2s; <=640px menumpuk vertikal dan rata tengah. CSS footer lama di home.css (11px, padding 12-14px, ikon 28px, tooltip creator) dan theme.css dihapus supaya tidak menimpa. Divalidasi di browser 1440×900 dan 390×844 di 9 halaman: footer di dasar viewport, isi 1120px tersesat di tengah, 0 horizontal overflow, ikon 34px utuh. SW naik ke v56.

## v2.8.30 — 29 Dec 2026

- Perbaikan halaman Template Assembler: kartu kerja disamakan dengan standar /QR — padding 32px 36px, max-width 1120px, margin 32px auto, box-sizing border-box — sehingga judul, subjudul, kotak upload, dan panel preview tidak menempel tepi kartu dan kartu tetap di tengah horizontal. Deretan tombol Download dirapikan: baris 1 = tombol Download Image (primary, memakai sisa lebar) + label Format + dropdown PNG/JPG sejajar (grid `minmax(0,1fr) auto`); baris 2 = Download Header dan Download Footer dua kolom sama besar dengan gap 8px dan tinggi/padding sama (36px). Jarak bawah tombol 16px + padding kartu 32px sebelum tepi bawah kartu. Di <=480px tombol Download Image menumpuk penuh di atas dropdown Format (dropdown lebar penuh), sedangkan Download Header/Footer tetap dua kolom 50%-50%. Divalidasi di browser 1280, 1440, 1024, dan 390px: baris, ukuran, dan kolom sesuai; 0 horizontal overflow; tidak ada konten yang menempel tepi. Garis di bawah judul tetap 1px #EFECE6 seperti /qr (garis hijau memang sudah dihapus di v2.8.29 untuk semua halaman). SW naik ke v54.

## v2.8.29 — 29 Dec 2026

- Treatment halaman /QR dipakai sebagai standar untuk semua sub-tool (Bandingkan File, Convert Text, FX Rate Daily Currency, PDF Merge, Template Assembler): satu kartu putih #FFFFFF di tengah, max-width 1120px, margin 32px auto, padding 32px 36px, border 1px solid #E4E1D8, radius 16px, shadow 0 8px 24px rgba(0,0,0,0.04), tanpa elemen yang menempel ke tepi kartu. Header jadi h1 + lead dengan border-bottom 1px solid #EFECE6 dan margin-bottom 24px; outline/garis hijau pada judul dihapus. Bandingkan File isinya dikemas di kartu dan status rata dengan elemen atas; Convert Text padding kartu dibuka; FX Rate sidebar + preview dikemas di kartu center dan outline hijau kotak input kosong dihapus; PDF Merge padding atas agar PREPARE DOCUMENTS tidak menempel tepi dan jarak aman di bawah tombol Download Merged PDF; Template Assembler tombol Download (Image/Header/Footer) + dropdown Format sejajar grid 3 kolom. Logika JS tidak diubah. Divalidasi di browser: kelima halaman 1 kartu, 0 horizontal overflow, h1 benar. SW di naikkan ke v53.

## v2.8.28 — 29 Dec 2026

- Cache service worker naik ke v52 (dari v51). Asset statik seperti `theme.css` dan `apps/diff.css` masih tersimpan lama di cache SW v51 sehingga beberapa tab membuka CSS lama; Bandingkan File tampil tanpa dua kolom dan halaman tool tidak ikut fill viewport. SW v52 mem-precache ulang shell dan grup tool dengan `fetch(..., cache: 'reload')` sebelum menyimpan, jadi isi cache tidak lagi turun dari HTTP cache lama. Reload satu kali setelah update, lalu ulangi; offline tetap berjalan lewat cache.

## v2.8.27 — 29 Dec 2026

- Perbaikan lanjutan layout tool: selector scroll internal diganti dari `:has(.app-body-scroll)` menjadi `#app-view > .app-shell:not(.home)`, jadi semua halaman tool ikut flex fill `#app-view`, termasuk Bandingkan File dan FX Rate Daily Currency yang sebelumnya tidak punya `.app-body-scroll`. Dua halaman itu sebelumnya kolaps (panel hasil Bandingkan File hanya 20px, konten tersembunyi); kini view main flex column penuh, `.app-body`/`.diff-layout`/`.app-body-scroll` bounded, scroll internal. Home tetap normal page scroll. Ditambah CSS dua kolom (Lama/Baru) untuk renderer Bandingkan File yang sebelumnya tampil inline tanpa kolom/padding/warna: `.diff-row`, `.diff-change`, `.diff-side`, `.diff-cols-head` jadi flex, `.diff-num` 34px, `.diff-cell` 13px pre-wrap, tinta untuk sisi lama/baru, state `is-empty` dipertahankan. Divalidasi di browser 1280×900 & 390×844: 9 route, 0 JS error; hasil diff dua kolom tampil. SW naik ke v51.


## v2.8.26 — 28 Dec 2026

- Perbaikan scroll halaman tool (QR, Convert, Assembler, PDF Merge, Screenshot): sebelumnya konten melebihi viewport terkunci di atas dan tidak bisa di-scroll karena struktur ganda main.app-shell (app view & view main) dengan #app-view overflow hidden; #app-view > .app-shell (view main) tidak di-enforcing tinggi sehingga .app-body-scroll tidak bisa bounded. Kini view main dijadikan flex column yang mengisi #app-view (simulasi stacked flex), .app-body-scroll jadi area scroll internal dengan flex: 1 1 0; min-height: 0; overflow-y: auto, dan .tool-card dibuat flex: 0 0 auto agar konten tidak terpotong oleh container scroll. Scroll internal viewport-first dan tidak ada scroll halaman penuh. Home view tidak terdampak karena tidak punya .app-body-scroll. SW naik ke v50.


## v2.8.25 — 28 Dec 2026

- Perbaikan tab vCard di halaman QR (/qr): styling form kini global di dalam `#input-area`, jadi semua tab (URL, vCard, Mail, Wi-Fi) konsisten — input/textarea (text/email/tel/url/password) pakai lebar penuh, border-box, padding 10px 12px, latar #FAF9F6, border #DCD9D0, radius 8px, font 14px, warna #1F241D, fokus ring olive #5C7A29; label di atas input (block, 13px, 500, #5A6055). Area paste vCard di susun vertikal (label > textarea min-height 90px > tombol "Apply to fields" secondary #F7F6F2/#DCD9D0 + teks "or press Ctrl+Enter"). Grid field vCard pakai CSS Grid 2 kolom (gap 12px, 1 kolom di mobile) dan Website span penuh (`grid-column: 1 / -1`). Mail dan Wi-Fi ikut konsisten, tanpa kontrol default browser. SW naik ke v49.

## v2.8.24 — 28 Dec 2026

- Perbaikan styling halaman QR (/qr): kartu kerja kini punya padding 32px di seluruh sisi sehingga judul, tab, dan kedua kolom tidak menempel di tepi; textarea URL lebar penuh (min-height 110px, padding 12px 14px, latar #FAF9F6, border #DCD9D0, radius 10px) dengan focus ring hijau olive #5C7A29; tombol Generate QR Code jadi primary full-width (#5C7A29, teks putih, font-weight 600, radius 10px, tanpa border default browser, hover #4B6420); opsi Error correction/Export size/Module shape/Module color dirapikan dengan gap konsisten, select ber-padding nyaman dan border #DCD9D0, dan Module color dipadatkan (56×36) bukan balok penuh; panel preview memakai align-self start agar tidak melar ke form, padding 24px, dan tombol PNG/SVG/PDF jadi satu baris pill proporsional dengan border halus dan gap rapi. SW naik ke v48.

## v2.8.22 — 28 Dec 2026

- Perbaikan layout halaman tool (QR, Convert, Screenshot, Assembler, PDF Merge): `.tool-body` memakai `flex: 1 1 0` (basis 0) sehingga konten form/preview kolaps ke 0 atau terpotong di balik header/footer saat tinggi parent tidak pasti. Sekarang basis auto dan anak layout flex diberi `min-height: auto`, sehingga seluruh form input dan preview QR muncul lagi. Validasi di browser: form + generate QR + preview tampil di semua tool; Currency/Diff (struktur `main.app-shell`) tidak terdampak. SW naik ke v46.

## v2.8.23 — 28 Dec 2026

- Perbaikan panel preview QR: gambar hasil (ukuran ekspor, mis. 1000px) ditampilkan penuh di panel preview (378px) yang tadinya terpotong karena CSS membatasi `.preview-inner` padahal gambar disimpan di `#qr-output` (`.qr-output`). Sekarang `.qr-output` diskalakan (`max-width/height: 100%`, flex center) sehingga kode QR penuh tampil tanpa terpotong. SW naik ke v47.

## v2.8.21 — 28 Dec 2026

- Perbaikan self-heal halaman tool: pengecekan kosong hanya menunggu ada kontrol
  (termasuk tombol/select statis), sehingga kalau script tool (mis. apps/qr.js) stale
  dan tidak menginputkan form, halaman tampil tanpa fungsi tanpa reload.
  Sekarang self-heal membutuhkan kontrol input isi (text/file/number/date, textarea,
  canvas — eksklusi color/range/checkbox/radio); kalau tidak ada, halaman reload
  (maaf cache) lalu tampilkan pesan + tombol Muat ulang. SW naik ke v45.

## v2.8.20 — 28 Dec 2026

- Perbaikan ikon GitHub di footer halaman: path SVG ikon memakai varian angka ganda (`... 0 0-6.627 ...`) yang membuat Chrome melaporkan error `<path> attribute d: Expected number`. Dipulihkan ke path kanonik (`... 0-6.627 ...`) di semua halaman (home, 7 tool, maker).

## v2.8.19 — 28 Dec 2026

- Perbaikan halaman tool yang tampak kosong di bawah header (mis. QR): kalau tampilan tool muncul tapi tanpa kontrol sama sekali — biasanya karena script tool tersimpan lama di cache service worker — router sekarang self-heal: memuat ulang sekali otomatis, dan kalau masih kosong menampilkan tombol "Muat ulang". Service worker naik ke v43 sehingga cache lama terhapus dan file tool diambil ulang.

## v2.8.18 — 28 Dec 2026

- Offline export (standalone HTML satu file) dihapus dari seluruh toolkit: UI pemilihan tool, tombol download, build bundle, dan service-worker precachenya. Hapus `offline-export.js`, `offline-ui.js`, `offline-ui.css`, test terkait, dan PRD draft. Halaman tool kembali ke state normal; SW naik ke v42.

## v2.8.16 — 28 Dec 2026

- Perbaikan CI "Syntax check": tampilan FX Rate Daily Currency dan Bandingkan File sempat tertinggal pada markup baru (v2.9.0) yang tidak cocok dengan `apps/script.js`/`apps/diff.js` dan test statis — tombol Generate/Download dan kontrol orientasi hilang, sedangkan File Diff kehilangan input `diff-old`/`diff-new`. Keduanya dikembalikan ke markup lama yang sesuai dengan script dan test, ditambah kontrak token `--matcha`/`--matcha-dark` di `apps/style.css` dan gaya `.diff-row` di `apps/diff.css`. Test statis juga di-perbaiki regex whitespace agar tidak gagal pada formatting CSS.

## v2.8.15 — 28 Dec 2026

- QR Code Generator: generate yang gagal (mis. isi terlalu panjang, "code length overflow") dulu mematikan tombol download tapi tetap menampilkan QR lama sehingga bisa mengunduh code yang sudah tidak valid. Sekarang preview dibersihkan, tombol download terkunci, pesan error diubah jadi "Could not generate this QR code. Try shorter content.", dan penyebab aslinya (mis. "code length overflow") dicatat ke console lewat console.error. Selain itu, berpindah tipe konten (URL/Phone/Mail/Wi-Fi/vCard) dulu meminta konfirmasi modal window.confirm yang menghalangi otomasi; konfirmasi itu dihapus — pindah tipe langsung mereset preview dan tidak lagi menggantung.

## v2.8.14 — 17 Dec 2026

- Home terpusat: header, grid kartu, dan footer sekarang berpasangan dan rata di tengah layar di 1440, 768, dan 390px, dengan konten maksimum 1120px dan padding 24px di setiap sisi. Tombol panah "lihat lebih lanjut" per kartu menempel di tepi kanan isi kartu (bukan 23px di dalam padding). Scroll pindah dari bungkus grid ke `#app-view` supaya baris kanan grid dan header tidak menyimpang 8px karena scrollbar, dan tooltip creator dikuasai supaya tidak memicu horizontal overflow di 390px.

## v2.8.13 — 16 Dec 2026

- Layout File Diff (Bandingkan File) diperbaiki: di lebar ≤640px pane lama/baru kini benar-benar menumpuk satu per kolom (489px per pane), gap dirapatkan, gutter nomor baris menyusut, dan header kolom "Lama"/"Baru" ikut menumpuk. Di >640px tetap dua kolom berdampingan. Tidak ada lagi tumpang tindih atau horizontal overflow dari 1920 sampai 390px, untuk teks, Excel, dan PDF.

## v2.8.12 — 16 Dec 2026

- File Diff diganti nama jadi **Bandingkan File** — supaya jelas buat yang bukan paham istilah diff. Nama di kartu home, judul halaman, dan deskripsi kini bahasa Indonesia ("Bandingkan versi lama dan baru file yang sama..."). Link `/diff/` tetap agar bookmark tidak rusak.

## v2.8.11 — 16 Dec 2026

- File Diff: tampilan perbandingan dirombak jadi **daftar perubahan manusiawi kiri-kanan** — bukan lagi format `git diff` atau stacked. Hasil ditampilkan sebagai pasangan berdampingan: kiri lama (lat ar merah muda, kata yang dihapus dicoret), kanan baru (latar hijau muda, kata tambah di-highlight), nomor baris di gutter masing-masing, ringkasan chip di atas. Kolom "Lama" / "Baru" di header.
- Layout: upload dua slot berdampingan (Old → New) dengan panah, opsi + tombol dalam satu baris (checkbox kiri, Compare/Clear kanan), hasil penuh lebar, tanpa sidebar sempit. Mobile <640px: otomatis jadi stacked (lama di atas, baru di bawah).
- Excel: judul sheet "Sheet · Data" ditampilkan sebagai bagian, nomor baris R-n ditampilkan di gutter bukan di teks. PDF: judul "Halaman N dari M" sebagai bagian.

## v2.8.10 — 16 Dec 2026

- File Diff: tampilan perbandingan dirombak jadi **daftar perubahan manusiawi** — bukan lagi format `git diff`. Hasil ditampilkan sebagai kartu: baris lama di atas (merah muda, kata dihapus dicoret), baris baru di bawah (hijau muda, kata tambah di-highlight), ringkasan chip di atas, nomor baris di gutter.
- Layout: upload jadi dua slot berdampingan (lama → baru), hasil perbedaan penuh lebar, tanpa sidebar. Header ringkas, opsi dalam satu baris, status jadi baris tipis.
- Excel: judul sheet "Sheet · Data" ditampilkan sebagai bagian, nomor baris R-n ditampilkan di gutter bukan di teks. PDF: judul "Halaman N dari M" sebagai bagian.

## v2.8.9 — 16 Dec 2026

- Tool baru **File Diff** (`/diff/`): unggah file lama dan file baru, lalu lihat bedanya baris per baris dengan highlight kata di dalam baris yang berubah.
- Mendukung Word (`.docx`), Excel (`.xlsx`, `.xls`), CSV, TSV, PDF, dan teks biasa. Isi file diekstrak lokal di browser; tidak ada file yang diunggah ke server.

## v2.8.8 — 16 Dec 2026

- Lebih cepat dibuka: cache offline sekarang per tool (sebelumnya satu grup berisi semua tool), jadi membuka halaman QR tidak lagi mengunduh aset Screenshot/PDF/Currency. Pustaka pdf-lib (525KB) di QR dan Screenshot sekarang diunduh hanya saat ekspor PDF diklik, bukan di setiap kunjungan.
- Tombol "Download Merged PDF" di PDF Merge sekarang berwarna hijau sebagai aksi utama (sebelumnya abu-abu seperti tombol sekunder). Styling mati yang tidak dipakai lagi dibersihkan.

## v2.8.7 — 16 Dec 2026

- Kartu kerja yang sama sekarang dipakai di semua tool. QR Code, Website Screenshot, Template Assembler, PDF Merge, dan FX Rate Daily Currency memakai latar beige hangat dengan panel putih ber-border, radius 16px, dan shadow halus — bukan lagi isi polos menempel di latar.
- Tiap tool merapikan isinya sendiri: QR memakai satu card form dan satu card preview dengan garis pemisah tipis, Screenshot/Assembler membagi card jadi kolom kontrol (garis kanan) plus panel preview, PDF Merge menaruh judul di atas garis pemisah dengan dua kolom di bawahnya, dan Daily Currency memakai sidebar putih terpisah dari workspace.
- Input, select, dan tombol dirapikan mengikuti gaya Convert Text (field krem, focus ring olive, tombol netral dengan aksi utama hijau). Mobile: satu kolom, dropzone PDF menumpuk vertikal, label judul preview tidak lagi bertabrakan.

## v2.8.6 — 16 Dec 2026

- Convert Text sekarang punya kartu kerja sendiri: latar halaman beige hangat, satu card putih dengan border, radius 16px, dan shadow halus, plus garis pemisah di bawah subjudul. Area input (border solid, focus ring olive) dan output (dashed, read-only) dibedakan jelas; tombol case pakai gaya netral dengan active state hijau olive, dan Copy jadi tombol utama hijau saat output tersedia.
- Layout tetap responsif: tiga kolom di desktop, satu kolom dengan tombol case 2-up di mobile.

## v2.8.5 — 16 Dec 2026

- Clean URLs: every tool now lives at its own page (`/mkt-toolkit/<tool>`), so e.g. `budife.github.io/mkt-toolkit/convert` opens the Convert Text tool directly instead of 404ing. The home cards and in-app links navigate to those pages, and the old hash form (`#/convert`) is redirected there too. The home page keeps `#/`; `file://` links unchanged.
- Router normalizes `#/mkt-toolkit/<tool>` (with or without a slash) to the tool key, so pasted links like `budife.github.io/mkt-toolkit/#/convert` resolve correctly.

## v2.8.4 — 15 Dec 2026

- Daily Currency: slide table restored to its original HSBC look. The matcha rebrand had recolored the template itself (header row `--red` -> `--matcha` green, zebra `#fbe3d6` -> green, footer `#1d2225` -> `--ink`). Now the slide keeps HSBC red across the green UI:
  - table header `#db0011`, odd rows `#fbe3d6`, footer text `#1d2225`.
  - vertical slide footer typography restored (`p` 16px/1.2, `strong` 70px/18px).

## v2.8.3 — 15 Dec 2026

- Daily Currency: HSBC logo now resolves on GitHub Pages (root-relative `assets/...` instead of `../assets/...`).
- English disclaimer in footer is italic again (`.reference-footer .english { font-style: italic }`) instead of inheriting green accent color.
- No template content changes — only path fix and typography restoration.

## v2.8.2 — 15 Dec 2026

- Daily Currency: fix workbook parse crash ("Cannot read properties of undefined (reading 'currencyMeta')"). Scripts injected by the router were `async`, so `parser.js`/`renderer.js` could run before `utils.js` and read a missing `window.EpsilonUtils`.
- Script loading is now sequential (`async=false` plus a registry order), and both files resolve the helpers lazily inside their functions with a clear error if they are still missing.
- Uploaded workbook now renders the preview and download buttons normally; the failure path shows "The currency helpers are unavailable" instead of a TypeError.

## v2.8.1 — 15 Dec 2026

- Convert Text: three-column layout (`input | case controls | output`) capped at 1200px, both textareas fixed at 320px and edge-aligned; copy/download now compact 32px buttons with monochrome SVG icons in the output header.
- Input header keeps live character/word/line stats and a small SVG Clear button that only appears when text is present; the old bottom Clear bar is gone.
- Clicking a case mode highlights it (matcha tint) so the active transform is visible; Trim Spaces moved under a divider as a whitespace utility.
- Copy button flips to "Copied!" with a soft green tint for 1.5s; Copy/Download disable while output is empty.
- Below 768px the view stacks to one column, case controls become a 2-column grid between input and output, and textareas shrink to 240px.
## v2.8.0 — 15 Dec 2026

- Single-page app: `index.html` is now one shell (`#app-view` + global footer) and a hash router (`app.js`) swaps views in place — `#/qr`, `#/convert`, `#/screenshot`, `#/assembler`, `#/pdf`, `#/currency`, `#/maker`. Per-view CSS and scripts load on demand; no page reloads, no build step.
- One source of truth: `registry.js` (`MKT_APPS`) holds each app's title, icon, description, CSS and scripts; `views.js` holds the markup. The home grid, router and offline export all read the same data.
- Standalone offline export now builds every embedded document from `views.js` + `registry.js` instead of reading per-page HTML files.
- The six `apps/*.html` pages and `the-maker.html` are gone; their markup lives in `views.js`. `the-maker/index.html` redirects to `index.html#/maker`. Service worker shell bumped to v26 and covers the router files.

## v2.7.0 — 15 Dec 2026

- Rebrand navigation: the six pages moved from `tools/` to `apps/` and are now called apps, not tools — home cards, offline export, service worker groups, maker page copy, and diagnostics all updated. PDF Tools renamed PDF Merge (`apps/pdf-merge.html`). Public URLs stay on GitHub Pages (`/apps/*`); cache bumped to v21.
- Remove dark mode entirely: light matcha palette only. Footer moved to the bottom of every tool page and home (`.page-footer`), header is brand-only.

## v2.5.0 — 14 Dec 2026

- Matcha UI: warm cream background, matcha green accents, clean cards across home and all tool pages (QR Code, Convert Text, Website Screenshot, Template Assembler, PDF Tools, The Maker). Focus rings, dropdowns, and dark mode unified; smoke test updated to matcha tokens.

## v2.4.0 — 14 Dec 2026

- Removed Color Studio, Design QA, Image Studio, Presentation Board, Screenshot Reference Board, Social Size Guide, and Typography Helper from the home grid, offline export, and service worker. Remaining tools: FX Rate Daily Currency Report, QR Code Generator, Convert Text, Website Screenshot, Template Assembler, and PDF Tools.

## v2.3.1 — 10 Dec 2026

- The standalone export now gives every embedded tool the full browser viewport, so an exported copy renders the same as the online page; tool switching moved into a small floating button, and the chosen light/dark theme now carries across all tools in the file.

## v2.3.0 — 10 Dec 2026

- Home can export selected tools as one standalone HTML file. Tool HTML, CSS, JavaScript, libraries, and assets are embedded; Website Screenshot still needs internet access.

## v2.2.3 — 30 Nov 2026

- Currency Report sidebar adds a live Horizontal/Vertical orientation toggle, selected-orientation PNG export, and one-click dual PNG export.

## v2.2.2 — 30 Nov 2026

- Currency Report output now wraps the full English disclaimer in its existing `.english` italic style, in horizontal and vertical layouts.


- Nama produk di title tab semua halaman sekarang `mkt-toolkit` (lowercase, ikut nama repo); test smoke ikut menjaga format ini.

## v2.2.0 — 30 Nov 2026

- Every tool now works offline: the service worker precaches all tool pages, shared styles/scripts, and bundled libraries, and refreshes them in the background. The home grid layout moved from an injected script block into `home-layout.css`, dark mode covers the footer and cards again, and a `node tests/static-smoke.test.js` check guards page links, the 13 tool cards, service worker coverage, and changelog consistency in CI.

## v2.1.15 — 21 Oct 2026

- Renamed the toolkit from Epsilon to MKT Toolkit across the UI, docs, and repository; the GitHub repo is now `budife/mkt-toolkit`.

## v2.1.14 — 29 Sep 2026

- QR vCard: a new "Apply to fields" button (or Ctrl+Enter) fills the contact fields from what you paste. Real vCards get sturdier parsing — Outlook quoted-printable names, correct address slots (street/city/state/zip/country), any line ending, first contact of a multi-contact bundle — and rough plain-text cards (name, job, company, address with ZIP split into its own field, phone/email/website lines) are detected line by line too. Website links are normalized to `https://www.…` (an explicit `http://` is kept), and a clear notice tells you when nothing can be detected.

## v2.1.13 — 29 Sep 2026

- Image Studio can now compress PDFs: drop a PDF and it re-encodes the embedded photos/scans at the chosen Quality or target KB/MB limit while keeping text and vectors untouched. Each PDF gets its own output card with original vs compressed size, page count, and a clear note when the file has no recompressible images.

## v2.1.12 — 29 Sep 2026

- Image Studio: each result now shows the exact original vs compressed size with the reduction percentage, and a new "Max file size" option automatically tunes JPG/WebP quality until every image fits a KB/MB limit.

## v2.1.11 — 25 Sep 2026

- Social Size Guide: clicking a width or height number now copies only the number (e.g. `1080`) without the ` px` unit; the Copy size button still copies `1080 × 1920 px`.

## v2.1.10 — 25 Sep 2026

- Removed the workflow labels (Create/Prepare/Check/Existing) from the home tool cards and re-sorted the grid alphabetically A–Z by tool name.

## v2.1.9 — 25 Sep 2026

- Home tool grid now always fits in one page: rows stretch to the viewport, card content is vertically centered with the link pinned to the bottom, cards compact on short screens, and only narrow viewports keep an internal scroll area.

## v2.1.8 — 25 Sep 2026

- Added the "meet the maker" entry link to every tool page header, and removed the stale unused maker modal in favour of the dedicated `the-maker.html` page. Image Studio is back in the home tool grid, and the `Tools` heading above the home grid is gone.

## v2.1.7 — 13 Sep 2026

- Improved QR payload compatibility across Apple and Android scanners for Phone, SMS, Mail, Wi-Fi, WhatsApp, and vCard formats.

## v2.1.6 — 13 Sep 2026

- Refined the unified home tool grid with clearer card hierarchy, rounded surfaces, icon blocks, spacing, shadows, and a softer hover accent.

## v2.1.5 — 13 Sep 2026

- Ordered home tool cards by workflow: Create, Prepare, Check, then Existing.

## v2.1.4 — 13 Sep 2026

- Reworked home footer social links into compact rounded-square buttons with softer hover states.

## v2.1.3 — 13 Sep 2026

- Polished the home footer with a clean divider, clearer maker link, compact social buttons, and responsive alignment.

## v2.1.2 — 13 Sep 2026

- Pinned the home footer to the bottom of the viewport while keeping tool content as the internal scroll area.

## v2.1.1 — 13 Sep 2026

- Changed the unified home tool grid to four desktop columns.
- Tightened card, typography, spacing, header, and footer sizing for a more compact layout.

## v2.1.0 — 13 Sep 2026

- Unified all MKT Toolkit tools into one home grid without category tabs.
- Added workflow labels and stronger hover states to make cards easier to scan and discover.

## v2.0.0 — 13 Sep 2026

- Replaced Image Studio in the Prepare navigation with PDF Tools.
- Added local PDF merge, file queue removal, output rename, and structure optimization without rasterizing pages.

## v1.9.13 — 13 Sep 2026

- Added an inline × button to remove individual images from Presentation Board before export.

## v1.9.8 — 13 Sep 2026

- Completed Social Size Guide planning with safe areas, usage filters, notes, favorites, copy formats, and guide exports.
- Fixed guide PDF export to wait for generated PDF bytes before download.

## v1.9.7 — 13 Sep 2026

- Made downloaded Social Size Guide templates transparent PNG overlays while keeping guide lines, labels, and Story danger zones visible.

## v1.9.6 — 13 Sep 2026

- Replaced `Use in Image Studio` with `Download template` on Social Size Guide cards.
- Added safe margin guides and visible Story danger zones to generated PNG templates.

## v1.9.5 — 13 Sep 2026

- Removed Presentation from Social Size Guide to keep the guide focused on social and messaging platforms.

## v1.9.4 — 13 Sep 2026

- Removed Pinterest, Email, and Print categories from Social Size Guide to keep the guide focused on social and messaging workflows.

## v1.9.3 — 13 Sep 2026

- Added TikTok, X/Twitter, Pinterest, Email, Print, and additional platform size presets to Social Size Guide.
- Added alias-aware search and visible max-height metadata for relevant formats.

## v1.9.2 — 13 Sep 2026

- Made the width and height values on each Social Size Guide card separately clickable for copying.

## v1.9.1 — 13 Sep 2026

- Made the pixel dimensions on every Social Size Guide card directly clickable for copying.

## v1.9.0 — 13 Sep 2026

- Reworked Social Canvas into Social Size Guide under the Prepare category.
- Added platform filters, search, copy size, Use in Image Studio integration, custom calculator, and WhatsApp WA Blast sizes with visible max-height information.

## v1.8.7 — 13 Sep 2026

- Reworked home category tabs into more prominent numbered navigation cards with category names, while keeping the layout compact and responsive.

## v1.8.6 — 13 Sep 2026

- Fixed Shades & tints HEX labels by positioning them inside each swatch so they are not clipped.

## v1.8.5 — 13 Sep 2026

- Increased the Shades & tints area height so swatches and HEX labels are fully visible.

## v1.8.4 — 13 Sep 2026

- Fixed Color Picker panel overflow so `Shades & tints` stays visible or scrolls inside the panel instead of being clipped.

## v1.8.3 — 13 Sep 2026

- Improved palette clustering so small but distinct colors, such as red text, remain represented.
- Displayed usage below 0.1% as `<0.1%` instead of hiding it as `0%`.

## v1.8.2 — 13 Sep 2026

- Widened Image Palette grouping so visually similar colors merge into a more compact result.

## v1.8.1 — 13 Sep 2026

- Widened Image Palette color grouping again so visually similar colors merge into a more compact result.

## v1.8.0 — 13 Sep 2026

- Merged nearby colors in Image Palette extraction using wider RGB grouping while keeping average original pixel colors as representatives.

## v1.7.9 — 13 Sep 2026

- Hid colors with a rounded `0%` usage from the extracted image palette.

## v1.7.8 — 13 Sep 2026

- Removed the 10-color limit from Image Palette extraction.
- Added finer color grouping and an internal scroll area so all detected color groups can be reviewed with percentages.

## v1.7.7 — 13 Sep 2026

- Improved Image Palette precision by sampling more pixels and using average colors from the original pixels in each color group.
- Added approximate percentage usage for each extracted color.

## v1.7.6 — 13 Sep 2026

- Made extracted palette cards more compact so up to 10 colors fit more comfortably in the panel.

## v1.7.5 — 13 Sep 2026

- Increased Image Palette extraction from 6 to up to 10 dominant colors.
- Fixed extracted color swatches so their color blocks are visible.

## v1.7.4 — 13 Sep 2026

- Made palette image copying generic by writing the visible palette screenshot as `image/png` to the clipboard.
- Kept PNG download as a fallback when browser clipboard access is unavailable.

## v1.7.3 — 13 Sep 2026

- Changed `Copy as image` to capture the visible `Your palette` element directly as a PNG screenshot for Photoshop pasting.

## v1.7.2 — 13 Sep 2026

- Improved `Copy as image` clipboard payload with PNG, HTML image, and plain-text formats for better Photoshop compatibility.

## v1.7.1 — 13 Sep 2026

- Added Image Palette extraction to Color Studio.
- Added local dominant color analysis with HEX/RGB/HSL values and add-all-to-palette support.

## v1.7.0 — 13 Sep 2026

- Added Screenshot Reference Board MVP under the Check category.
- Added multi-image reference collection, source URL and note metadata, grid controls, and local PNG/PDF export.

## v1.6.0 — 13 Sep 2026

- Added Typography Helper MVP under the Prepare category.
- Added type scale, live hierarchy preview, line-height, letter-spacing, PX/PT/MM converter, and CSS copy.

## v1.5.0 — 13 Sep 2026

- Added Presentation Board MVP under the Create category.
- Added multi-image grid layouts, title, subtitle, captions, background, spacing controls, and local PNG/PDF export.

## v1.4.0 — 13 Sep 2026

- Added Social Canvas MVP under the Create category.
- Added social presets, image fit, zoom, positioning, background, text overlay, and local PNG/JPG export.

## v1.3.0 — 13 Sep 2026

- Added Design QA MVP under the Check category.
- Added batch checks for dimensions, aspect ratio, format, file size, filename, PASS/WARNING/FAIL status, and CSV export.

## v1.2.0 — 13 Sep 2026

- Added Color Studio MVP under the Check category.
- Added local color picker, HEX/RGB/HSL values, manual palette, and shades/tints generator.

## v1.1.0 — 13 Sep 2026

- Added Image Studio MVP under the Prepare category.
- Added local image resize, PNG/JPG/WebP conversion, quality control, preview, and filename prefix/suffix export.

## v1.0.9 — 12 Sep 2026

- Made The Maker fit the viewport with scrolling limited to the Recent changes list.
- Added `View more changes` pagination in batches of 10 items.

## v1.0.8 — 12 Sep 2026

- Applied viewport-first layout behavior to The Maker page and documented the rule for future pages: only inner content areas may scroll when needed.

## v1.0.7 — 12 Sep 2026

- Changed maker identity links across the toolkit to open `/the-maker` directly instead of opening the maker modal.

## v1.0.6 — 12 Sep 2026

- Added `the-maker.html` and `/the-maker/` with maker profile, social links, GitHub link, and recent changes.
- Added `maker-data.js` as the shared source for maker profile and recent changes.
- Added project documentation: `README.md`, `MEMORY.md`, and this changelog.
- Added a rule in `AGENTS.md` to keep future commits and maker recent changes synchronized.

## v1.0.5 — 12 Sep 2026

- Screenshot progress now shows individual stages, per-stage duration, total time, and expandable completed logs.
- Added Google Apps Script connection status and a `Test Connection` control for the GAS fetcher.

## v1.0.4 — 19 Aug 2026

- Upgraded Website Screenshot with adjacent Download action, automatic file naming, two-column layout, and HSBC email-blast crop fixes.

## v1.0.3 — 19 Aug 2026

- Added Template Assembler with header, layout, footer, preview, and PNG/JPG download.

## v1.0.2 — 19 Aug 2026

- Renamed EGA to FX Rate Daily Currency Report and unified maker presentation across pages.

## v1.0.1 — 18 Aug 2026

- Added QR Code Generator, Website Screenshot, and Convert Text tools.

## v1.0.0 — 14 Aug 2026

- Initial MKT Toolkit release with FX rate reporting from Counter Rate workbooks.