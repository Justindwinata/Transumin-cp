# Akses kombinasi perjalanan dan proporsi UI — 25 November 2026

Instruksi Product Owner pada dua tangkapan layar diterapkan pada checkout aktif `/Users/justindwinata/Downloads/TRANSUM-IN-NEXUS-TAKEOVER`, branch `codex/downloads-local-stability`. Scope PO-UI-20261125-01 adalah akses kombinasi dari header hasil; PO-UI-20261125-02 adalah proporsi desktop menyerupai referensi zoom 90%, tanpa mengubah zoom browser.

Tombol **Transum + online** berada di samping judul pilihan perjalanan. Tombol memiliki `aria-controls`, status expanded, fokus keyboard, dan tanda aktif. Tombol membuka panel kombinasi serta merapikan formulir pencarian agar kedua panel tidak menumpuk. Kartu transit disembunyikan selama panel kombinasi terbuka, beserta tombol mulai transit yang tidak relevan; tombol yang sama mengembalikan tampilan transit. Judul berubah menjadi Kombinasi perjalanan agar jumlah alternatif transit tidak dikira sebagai jumlah kombinasi. Pencarian baru mereset panel ini.

Panel kombinasi tetap memakai API dan perhitungan sebelumnya. Masukan estimasi manual, dasar perbandingan, dan penyedia dibuka sesuai kebutuhan. Input estimasi dibatasi lebar 180 piksel. Kartu tunggal menggunakan dua bagian pada desktop; ponsel tetap satu kolom. Label ESTIMATED, batas model, dan sumber graf tetap dapat dibaca di detail.

Ukuran rail desktop turun dari 104 menjadi 94 piksel; navigasi dari 76 menjadi 68 piksel; judul planner 24 piksel; kontrol inti 46 piksel; durasi kartu 21 piksel. Tidak memakai CSS zoom atau transform skala. Area sentuh utama tetap minimal 44 piksel; ukuran input ponsel tetap 16 piksel. Perubahan mengacu pada File 13, File 08, dan craft skill design-taste-frontend, tanpa dependensi baru, perubahan API, migrasi, atau perubahan metode penelitian.

## Bukti

Hasil akhir **PASS** untuk tombol di header, buka-tutup melalui keyboard, input ringkas, kembali ke transit, discovery melalui API nyata, dan overflow pada 320/390/768/1280/1440 piksel. Panel pencarian desktop terukur 435,89 piksel pada viewport 1440 × 900. Tidak ada page error pada acceptance UI. Regresi fitur juga **PASS** untuk alternatif langsung tanpa admin, pengecualian trayek laporan, kepemilikan sesi, laporan tetap belum terverifikasi, estimasi CAR nyata, satu prefix independen, aktivasi lanjutan/histori, refresh, penyelesaian prefix, dan handoff/salin lokasi. Kasus tanpa transit tetap **fixture UI**, bukan klaim hasil jaringan nyata.

Lint, typecheck web, format terarah, diff whitespace, 106 tes web, serta build produksi dan smoke runtime lulus. Tidak ada perubahan backend pada revisi UI ini. Sistem tetap menyala pada build yang diuji.

Acceptance memakai Playwright CLI dengan konteks penumpang terisolasi dan build produksi lokal. Script `apps/web/scripts/hybrid-discovery-ui.playwright.js` memeriksa posisi tombol terhadap judul, buka dengan Enter, state expanded, input ringkas, kartu transit tidak bertumpuk, kembali ke transit, pencarian aktual melalui API, overflow 320/390/768/1280/1440, dan ukuran panel pencarian. Script `assistant-features.playwright.js` juga disesuaikan dengan akses baru untuk memeriksa regresi alternatif pribadi, estimasi jalan, aktivasi prefix, refresh, penyelesaian prefix, salin lokasi, dan handoff penyedia.

Log final: `.release-evidence/hybrid-ui-final-browser.log`, `.release-evidence/hybrid-ui-final-feature-regression.log`, `.release-evidence/hybrid-ui-final-runtime.log`, `.release-evidence/hybrid-ui-final-lint.log`, `.release-evidence/hybrid-ui-final-typecheck.log`, `.release-evidence/hybrid-ui-final-tests.log`, dan `.release-evidence/hybrid-ui-final-format.log`.

Tangkapan: [tombol desktop](../../.release-evidence/hybrid-entry-desktop.png), [panel kombinasi desktop](../../.release-evidence/hybrid-panel-desktop.png), [ponsel](../../.release-evidence/hybrid-panel-mobile.png), [proporsi pencarian](../../.release-evidence/hybrid-search-proportions-desktop.png). Direktori bukti bersifat lokal dan diabaikan Git.

Berkas produk yang diubah adalah `apps/web/src/app/passenger-app.tsx`, `apps/web/src/components/hybrid-options.tsx`, dan `apps/web/src/app/atlas.css`; dua script acceptance di atas serta dokumen ini menyertai perubahan. Perubahan terdahulu pada working tree dipertahankan.

Runtime tetap mode historis 2 Oktober 2026 pada scratch terisolasi; backup scratch sebelum restart disimpan dan daftar isinya diverifikasi dengan pg_restore versi container. Rilis publik tetap NO-GO sesuai dependensi data aktual dan uji lapangan pada ADR-011. Tombol penyedia tetap handoff manual, bukan booking otomatis atau ETA driver langsung.
