# Alternatif pribadi dan perjalanan kombinasi — 25 November 2026

Implementasi berada pada checkout aktif `/Users/justindwinata/Downloads/TRANSUM-IN-NEXUS-TAKEOVER`, branch `codex/downloads-local-stability`. Perubahan sebelumnya tetap dipertahankan. Build produksi lokal berjalan di https://127.0.0.1:3302 menggunakan database scratch terisolasi dan OTP nyata. Data layanan tetap historis **2 Oktober 2026**, bukan jadwal atau posisi langsung.

## Perubahan sesuai instruksi Product Owner

**PO-20261125-01:** laporan yang berhasil disimpan langsung memicu pencarian alternatif pribadi. Planner menghindari entitas dan trayek yang dilaporkan untuk permintaan pemilik laporan saja. Laporan tetap belum terverifikasi; pembatasan bersama tetap memerlukan keputusan admin. Kegagalan router tidak disamakan dengan tidak adanya rute. Jika benar tidak ada alternatif transit, pilihan penyedia kendaraan langsung terbuka. Saat penumpang sudah naik kendaraan, sistem meminta konfirmasi turun dan penyelesaian tahap sebelum memakai batas tahap berikutnya.

**PO-20261125-02:** pilihan angkutan umum + kendaraan daring menemukan halte antara dari hasil OTP, mengambil maksimal tiga kandidat tersebar, kemudian menghitung ulang perjalanan angkutan umum menuju masing-masing titik. Waktu jalan lanjutan berasal dari query CAR graf OTP lokal, berlabel ESTIMATED. Perbandingan memakai akhir prefix + buffer pindah 5 menit + asumsi jemput 5 menit + durasi jalan model terhadap waktu tiba transit penuh tercepat yang ditemukan. Pengguna dapat mengganti komponen jemput + jalan dengan estimasi yang diperiksa di penyedia. Jumlah halte tidak dipakai untuk mengarang durasi.

Prefix yang berhasil dihitung dapat diaktifkan. Setelah bagian angkutan umum selesai, pilihan Gojek, Grab, dan MyBluebird terbuka dengan titik jemput/tujuan dan tombol salin. Tombol penyedia membuka situs resmi; tidak memesan atau mengirim lokasi otomatis. Metadata perpindahan disimpan lokal maksimal 12 jam dan terikat ID perjalanan. Tidak ada sinkronisasi lintas perangkat atau pelacakan leg kendaraan daring.

Alternatif pribadi diaktifkan sebagai perjalanan lanjutan baru melalui kontrak aktivasi yang berlaku. Histori, urutan, dan waktu perjalanan lama dipertahankan; penghitung kemajuan dua perjalanan tidak digabung. Alur recovery terverifikasi dan hasil penelitian lama tidak diganti.

## Hasil pengujian yang diamati

| Kasus                                                            | Hasil         | Bukti dan batas                                                                                                                      |
| ---------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Laporan langsung menghasilkan alternatif tanpa admin             | PASS          | OTP/API nyata; trayek laporan tidak ada pada alternatif                                                                              |
| Laporan tetap belum terverifikasi; tidak menutup layanan bersama | PASS          | GET laporan setelah pencarian dan pemeriksaan layanan di konteks terpisah                                                            |
| Pemilik sesi lain mengakses alternatif laporan                   | PASS          | Ditolak 404                                                                                                                          |
| Prefix menuju titik turun alternatif                             | PASS          | Satu prefix independen ditemukan pada skenario browser                                                                               |
| Perkiraan jalan                                                  | PASS          | CAR OTP nyata, durasi positif, hash graf, label ESTIMATED                                                                            |
| Input estimasi manual dan perbandingan                           | PASS          | Input valid diterima, 999 ditolak                                                                                                    |
| Tidak ada transit → pilihan penyedia                             | PASS terbatas | UI memakai respons fixture berlabel SIMULASI UJI; cabang NO_ROUTE diuji unit. Bukan bukti ketiadaan rute nyata pada seluruh jaringan |
| Aktivasi lanjutan dan histori sebelumnya                         | PASS          | Progress dan segmen lama dibandingkan; perjalanan baru pulih setelah refresh                                                         |
| Eksekusi prefix dan perpindahan penyedia                         | PASS          | Prefix nyata selesai, metadata pulih setelah refresh, tombol salin memuat jemput dan tujuan                                          |
| Regresi admin/pembatasan/recovery                                | PASS          | Konteks per peran; alternatif 6A selesai 4/4; pembatasan sintetis dicabut dalam cleanup                                              |
| Planner, empat preferensi, pemilihan peta, jeda/lanjut           | PASS          | Regresi Playwright CLI pada build akhir                                                                                              |
| Lebar 320, 390, 768, 1280, 1440                                  | PASS          | Pemeriksaan overflow browser; navigasi keyboard/reduced-motion pada regresi UI                                                       |
| Unit/data suites                                                 | PASS          | API 159 + 3, web 106 = 268 tes                                                                                                       |
| Lint, typecheck, OpenAPI, tipe generated                         | PASS          | Gate repo dijalankan pada sumber akhir                                                                                               |
| Format file fitur dan diff whitespace                            | PASS          | Pemeriksaan terarah; tidak memformat ulang perubahan lama secara menyeluruh                                                          |
| Build produksi + smoke                                           | PASS          | `pnpm passenger:local` mengeluarkan LOCAL_PASSENGER_READY; OTP/API/proxy nyata                                                       |
| Tarif, driver, trafik langsung, pemesanan otomatis               | NOT VERIFIED  | Tidak ada integrasi kontrak/kredensial penyedia untuk kemampuan ini                                                                  |
| GPS fisik, UAT lapangan, jadwal publik berlaku                   | NOT VERIFIED  | Memerlukan sumber/perangkat dan validasi per peran                                                                                   |

## Reproduksi

Gunakan Node 22.23.2 dan pnpm 11.25.0. Jalankan Docker/data/OTP sesuai panduan repo, lalu `pnpm passenger:local`; tunggu LOCAL_PASSENGER_READY. Runtime membuat scratch miliknya dan memakai sumber produk secara read-only. Jangan menjalankan reset database produk.

Buka aplikasi dengan konteks penumpang baru. Gunakan tanggal layanan 2 Oktober 2026, cari Gambir → Pejaten pukul 08.00 WIB, pilih perjalanan dan aktifkan. Laporkan masalah pada bagian transit dengan keterangan **SIMULASI UJI**. Alternatif pribadi muncul tanpa login admin. Periksa bahwa trayek terdampak dihindari, lalu mulai perjalanan lanjutan; refresh untuk memeriksa pemulihan sesi.

Pada hasil pencarian, buka **Angkutan umum + kendaraan daring** dan cari kombinasi. Periksa titik turun, perjalanan angkutan umum, perkiraan jalan dan dasar perbandingan. Mulai prefix yang tersedia, selesaikan tahapnya melalui konfirmasi normal, lalu salin jemput/tujuan dan buka penyedia. Angka model tidak membuktikan penghematan aktual atau keselamatan ruas.

Acceptance otomatis: `playwright-cli -s=assistant run-code --filename apps/web/scripts/assistant-features.playwright.js`, dilanjutkan `compact-disruptions.playwright.js` dan `refine-ui.playwright.js` pada sesi CLI yang sama. Script membuat konteks terisolasi sendiri. Baca hasil `### Result`, bukan hanya exit code CLI.

## Bukti lokal

Log akhir berada dalam `.release-evidence/assistant-final-contract-browser.log`, `assistant-final-admin-regression.log`, `assistant-final-ui-regression.log`, `assistant-final-contract-runtime.log`, `assistant-final-tests.log`, `assistant-final-lint.log`, `assistant-final-typecheck.log`, `assistant-final-openapi.log`, dan `assistant-final-types-contract.log` pada checkout aktif. Direktori evidence diabaikan Git karena memuat data lokal. Log kegagalan diagnosis sebelumnya tetap disimpan.

Tangkapan: [alternatif pribadi ponsel](../../.release-evidence/assistant-personal-mobile.png), [desktop](../../.release-evidence/assistant-personal-desktop.png), [kombinasi](../../.release-evidence/assistant-hybrid-mobile.png), [perpindahan setelah prefix](../../.release-evidence/assistant-hybrid-handoff-mobile.png), dan [tanpa transit — fixture](../../.release-evidence/assistant-no-transit-fixture.png).

## Berkas dan keputusan rilis

Perubahan utama: layanan/controller personal-alternatives dan mixed-options pada `apps/api/src/passenger-reporting`; port/adapter OTP dan controller road-transfer pada `apps/api/src/journey`; filter error canonical; OpenAPI dan generated shared types; proxy/klien penumpang; `passenger-app.tsx`; komponen hybrid-options/external-handoff; helper dan tes; CSS proporsi; script acceptance. Rincian dampak/rollback dan pemisahan otoritas ada pada [ADR-011](../adr/ADR-011-PERSONAL-ALTERNATIVES-MIXED-TRANSFERS.md). Tidak ada migrasi database atau dependensi UI baru.

**Demo historis: GO** untuk alur yang diuji di atas. **Operator internal: GO terbatas untuk evaluasi lokal historis**, bukan keputusan dispatch langsung. **Publik: NO-GO** sampai tersedia jadwal layanan berlaku, sumber operator/freshness dan penanganan sumber terputus yang tervalidasi, uji GPS fisik, UAT penumpang/admin/operator, serta keputusan privacy/persistensi dan kontrak penyedia bila booking/ETA otomatis diinginkan. Model belum menguji keterlintasan ruas bencana atau akses titik jemput. Pencarian tiga kandidat bukan optimasi global.
