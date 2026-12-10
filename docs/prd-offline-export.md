# PRD — Single-HTML Tool Export (pilih tool → unduh 1 file HTML)

Status: draft, belum disetujui
Tanggal: 10 Des 2026
Target rilis: v2.3.0

## 1. Masalah

Tool saat ini dibuka dari GitHub Pages. User ingin memilih sebagian tool dan mengunduh satu file HTML mandiri, untuk disimpan di PC dan digunakan dari disk lokal. PC tetap punya internet.

Service worker (`sw.js`) bukan solusi untuk ini: cache terikat ke origin dan browser. Fitur ini menghasilkan file yang bisa dipindah dan dibuka langsung.

## 2. Tujuan

Di `index.html`, user mencentang tool lalu mengunduh tepat satu `.html`. File mandiri itu memuat tool terpilih sebagai bagian halaman, berjalan dari `file://`, dan tidak membutuhkan GitHub Pages. Tool yang bergantung pada jaringan tetap dapat memakai internet.

## 3. Non-goal

- Tidak ada ZIP atau file pendamping.
- Tidak ada installer, server lokal, PWA, Electron, bundler, atau dependency npm.
- Tidak mengganti `sw.js` atau perilaku offline via origin.
- Tidak ada database → ERD tidak relevan.
- Tidak ada jaminan auto-update; file adalah snapshot versi saat diekspor.

## 4. Alur User

1. Buka index melalui GitHub Pages atau Live Server.
2. Klik `Offline`/`Download local HTML`; aktifkan mode pemilihan.
3. Centang satu atau lebih tool; lihat jumlah pilihan dan estimasi ukuran.
4. Klik `Download HTML`; browser mengunduh `mkt-toolkit-local-YYYYMMDD.html`.
5. Buka file hasil unduhan dengan double-click. File menampilkan menu hanya untuk tool terpilih.
6. Pilih tool dari menu. Tool tampil di area konten; menu bisa dipakai untuk pindah tool.

## 5. Wireframe

Index, mode pilih:

```
MkT Toolkit — Your Daily Routine                [ Download local HTML ]

[x] FX Rate Daily Currency Report          ~1.0 MB
[x] QR Code Generator                      ~180 KB
[ ] Website Screenshot      internet needed
[x] Convert Text                           ~12 KB

3 tools selected · ~1.2 MB              [ Cancel ] [ Download HTML ]
```

File hasil, dibuka lokal:

```
┌ MkT Toolkit · Local ───────────────────────┐
│ FX Rate Daily  |  QR Code  |  Convert Text │
├────────────────────────────────────────────┤
│                                            │
│            Selected tool content           │
│                                            │
└────────────────────────────────────────────┘
```

## 6. Arsitektur yang Diusulkan

### 6.1 Satu HTML mandiri

Hasil berupa satu HTML lengkap: shell (menu, layout, CSS, routing), serta HTML/CSS/JS/library setiap tool terpilih yang di-embed di dalamnya. Tidak boleh ada file lokal pendamping.

Rekomendasi implementasi: satu `iframe` `srcdoc` per tool yang sedang dibuka, untuk mengisolasi DOM dan global JS antar-tool. HTML, CSS, JS, dan library tool disuntik ke `srcdoc`; tidak ada `src` atau `href` relatif yang tertinggal. Semua tool tersedia di payload file, hanya satu iframe aktif pada satu waktu.

Bentuk final harus diuji dari `file://` di Chrome dan Edge. Jangan klaim kompatibel sebelum uji export/download, canvas, file input, clipboard, PDF, XLSX dan tool jaringan.

### 6.2 Ekspor dari index

- Saat tombol ekspor ditekan, fetch asset yang diperlukan dari origin index saat ini (GitHub Pages/Live Server).
- Bila index dibuka via `file://`, ekspor tidak dapat mengambil source files. Tampilkan pesan jelas agar index dibuka melalui GitHub Pages atau Live Server.
- Hasil snapshot: tidak perlu koneksi GitHub Pages setelah file tersimpan. Internet tetap tersedia untuk tool yang memerlukannya.
- Ukuran ditampilkan sebelum ekspor; deduplikasi library yang dipakai lebih dari satu tool.

### 6.3 Manifest dependensi

Buat `offline-manifest.js` sebagai daftar tool, label, kebutuhan jaringan, serta file yang diperlukan. Isi harus memetakan HTML, CSS, JS, vendor library dan runtime asset tiap tool. Contoh runtime dep yang HTML tidak tunjukkan: `tools/js/screenshot.js` memuat `../libs/html2canvas.min.js` secara dinamis.

Perluas `tests/static-smoke.test.js` untuk memastikan:
1. seluruh path manifest ada;
2. referensi lokal dari HTML tercakup dalam manifest;
3. runtime dependency yang diketahui tercantum;
4. tidak ada tool/card tanpa entry manifest atau sebaliknya.

### 6.4 Penanganan asset saat embedding

- CSS eksternal di-inline menjadi `<style>`.
- JS eksternal di-inline dalam urutan yang sama seperti halaman sumber.
- Library vendor inline juga, deduplikasi shared payload.
- Gambar/aset biner wajib ditangani eksplisit sebagai data URL atau asset inline lain; tidak boleh ada path lokal yang bergantung pada repo.
- Referensi link kembali ke index/profile maker dihapus atau diarahkan ke menu shell.
- Registrasi service worker dinonaktifkan di hasil lokal.
- Bila ada referensi yang tak bisa di-resolve, ekspor gagal dengan nama file yang belum tertangani; jangan hasilkan HTML parsial.

Aset template milik Assembler (`assets/header.jpg`, `footer.jpg`, variasinya) perlu masuk hanya bila tool itu terpilih. Keputusan ini menjaga perilaku tool tetap setara; jangan diam-diam menghilangkan template bawaan.

### 6.5 Navigasi dan pilihan

- Home grid tetap punya 13 kartu dan perilaku normal saat mode pilih mati.
- Pilihan tidak boleh mengganggu aksi klik biasa untuk membuka tool dari index.
- Shell lokal menampilkan hanya tool terpilih; pindah tool tidak reload keseluruhan file.
- Tool butuh internet ditandai, tapi dapat dipilih.
- Tidak ada pilihan tersimpan jika tidak perlu; bila pilihan disimpan di `localStorage`, sediakan reset yang jelas.

## 7. Kriteria Terima

1. Ekspor menghasilkan tepat satu file `.html` tanpa folder/file pendamping.
2. File dibuka dari `file://` di Chrome dan Edge; menu menampilkan tool terpilih saja.
3. Tool terpilih berjalan end-to-end tanpa server lokal dan tanpa request ke GitHub Pages.
4. Fitur file input, download hasil, canvas, PDF, XLSX, clipboard bekerja sesuai tool aslinya; tool jaringan dapat mengakses layanan eksternal yang memang menjadi dependency-nya.
5. Template Assembler yang dipilih tetap membawa aset template bawaan.
6. Tidak ada resource path relatif yang menunjuk ke direktori repo.
7. Ukuran hasil sesuai aset terpilih dengan library bersama hanya sekali.
8. `node tests/static-smoke.test.js`, `node --check` untuk JS baru, `git diff --check` lulus; verifikasi browser nyata selesai.

## 8. Risiko dan validasi awal

Risiko terbesar ada pada pembatasan browser untuk `file://`, iframe `srcdoc`, unduhan hasil, clipboard, canvas tainting, `localStorage`, file input dan resource dinamis.

Sebelum full build, lakukan spike minimal dengan tool representatif:
- Convert Text: clipboard/copy.
- QR Code: canvas/SVG + download.
- Image Studio atau Currency Report: file input, canvas, blob download.
- PDF Tools: `pdf-lib` + file input/output.
- Website Screenshot: remote fetch/proxy dan dynamic `html2canvas`.

Jika ada ketidakcocokan, ubah arsitektur sebelum menulis fitur lengkap; pertimbangkan fallback standalone single-page tanpa iframe atau revisi batas dukungan. Jangan kembali ke ZIP tanpa persetujuan user.

## 9. Dampak Dokumen & Rilis

- `CHANGELOG.md` dan entri pertama `maker-data.js` diperbarui bersamaan.
- `README.md` menjelaskan pembuatan dan batasan file HTML lokal.
- `AGENTS.md` menambahkan file ekspor/manifest dan verifikasi.
- Jangan ubah `MEMORY.md` kecuali konvensi proyek permanen berubah.
