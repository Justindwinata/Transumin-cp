# Penyelesaian Transum + ojol — 1 Desember 2026

## Cakupan dan implementasi

Instruksi Product Owner: pilihan kombinasi hanya pada Tercepat, durasi total terlihat, pemilihan tercepat dari kandidat yang benar-benar dihitung, dan UI ringkas. ADR-012 mendokumentasikan keputusan. Mesin transit, skema database, penelitian dan histori tidak diganti. Checkout aktif tetap `codex/downloads-local-stability`, basis HEAD `7f24b0420a9a38387b5c9c7e344b1dad4ef9967e`; perubahan lama pengguna dipertahankan.

Backend mixed-options sekarang menemukan halte aktual pada hasil FASTEST, merutekan ulang prefix, memilih kedatangan prefix paling awal, menghitung CAR pada graf yang sama, lalu mengurutkan total dalam detik sebelum pembulatan UI. Total mencakup tunggu awal sejak waktu pencarian, transit, asumsi perpindahan 5 menit, asumsi jemput 5 menit dan model perjalanan darat. Data hilang, angka tidak valid dan graf berbeda tidak dijadikan nol. Maksimal 32 titik, dua pekerja dan batas memulai pekerjaan 45 detik; tiga kandidat terbaik dikembalikan. Jika cakupan sebagian, detail menyatakannya. Ini bukan jaminan optimum global jaringan, ETA motor langsung, ketersediaan kendaraan, tarif, atau bukti keamanan lokasi jemput.

UI menampilkan Transum + ojol hanya pada Tercepat, termasuk pencarian alternatif pribadi. Perubahan gaya menutup dan membatalkan hasil kombinasi lama. Kartu berisi total, waktu tiba WIB, pembanding transit penuh, dua tahap dengan ikon/nama layanan, halte turun dan tujuan akhir. Asumsi, cakupan dan sumber dipindah ke detail tertutup. Estimasi manual jemput + perjalanan dapat mengganti model dan mengurutkan ulang kartu; input invalid menonaktifkan aktivasi. Tombol aktivasi memiliki status Memulai… dan dinonaktifkan selama request. Fallback penyedia ketika transit tidak ada tetap jalur terpisah.

Perubahan utama: `apps/api/src/passenger-reporting/mixed-options.service.ts`, tesnya, `apps/web/src/components/hybrid-options.tsx`, helper dan tes `apps/web/src/lib/hybrid-options.*`, `passenger-app.tsx`, `atlas.css`, kontrak OpenAPI dan tipe hasil generate, dua skrip acceptance browser, serta ADR-012. Field API baru opsional; tidak ada migrasi atau dependensi baru.

## Bukti pengujian

Seluruh log berada di `.release-evidence/mixed-fastest-20261201/`. PASS hanya untuk hasil yang dieksekusi. Fixture unit berlabel SIMULASI; browser menggunakan OTP/API nyata dengan jadwal historis 2 Oktober 2026 dan database terisolasi.

| Kasus | Hasil | Bukti |
|---|---|---|
| Lint, tipe, unit, kontrak metadata, OpenAPI, tipe generate, format dan build | PASS | source-gate-final.log; 162 API + 110 web + 3 data = 275 tes |
| Integrasi PostgreSQL/PostGIS | PASS | integration-final.log; 13 spec, 62 tes |
| Titik tercepat di luar kuartil lama, tunggu awal, prefix dengan kedatangan lebih awal, batas 32, graf tidak cocok, anchor laporan milik sendiri | PASS | backend-final.log; 5 tes, juga tercakup gate sumber |
| Perhitungan detik, data model hilang, input manual invalid | PASS | timing-final.log; 3 tes |
| Keamanan secret dan batas paket sumber | PASS | security-final.log |
| Pengujian tooling rilis dan health probes | PASS | release-final.log |
| Kontrak data dan ukuran berkas | PASS | data-final.log; ukuran bukan checksum |
| Checksum graf aktif dan indeks tempat | PASS | checksums-final.log |
| Checksum tiga sumber OSM | BLOCKED | checksums-final.log; placeholder iCloud belum memiliki isi lokal |
| Browser utama empat gaya, request FASTEST dan hasil lama dibuang | PASS | browser-settled-final.log |
| Total API/UI detik tepat, urutan, estimasi manual dan input invalid | PASS | browser-settled-final.log; 17/17 titik, tiga kandidat, completeSearch=true |
| Keyboard Enter, lebar 320/390/768/1280/1440 tanpa overflow horizontal | PASS | browser-settled-final.log; desktop.png dan mobile.png |
| Aktivasi pending dinonaktifkan, refresh, prefix selesai, handoff dan clipboard | PASS | browser-settled-final.log; satu leg prefix pada fixture, handoff.png |
| Laporan otomatis tanpa admin, isolasi pengguna, alternatif pribadi, histori awal dan refresh | PASS | private-settled-final.log; NO_TRANSIT hanya fixture UI, bukan hasil router nyata |
| Error JavaScript halaman pada alur browser utama | PASS | pageErrors=[]; bukan jaminan semua kondisi produksi bebas bug |

Screenshot desktop memperlihatkan tiga kartu terisi dengan total 34/45/46 menit untuk fixture tersebut; angka berasal dari hasil model pada run ini, bukan angka tetap untuk pengguna lain. Status model dan pemeriksaan ETA penyedia terlihat di utama; asumsi tetap tersedia di detail.

## Reproduksi lokal dan batas rilis

Gunakan Node 22.23.2 dan pnpm 11.25.0. Jalankan layanan data dan OTP sesuai runbook, kemudian `pnpm passenger:local`; tunggu LOCAL_PASSENGER_READY sebelum membuka browser. Harness menyalin database ke scratch miliknya dan melakukan pemeriksaan role, smoke serta backup/restore; jangan menggantinya dengan reset database produk.

Pada https://127.0.0.1:3302 pilih Muat contoh perjalanan (Gambir → Pejaten, 2 Oktober 2026 08.00 WIB), lalu Tercepat dan Transum + ojol. Bandingkan total, buka estimasi manual bila memiliki ETA penyedia, pilih Mulai kombinasi, refresh, selesaikan prefix dengan tindakan perjalanan, lalu gunakan lanjutan penyedia dan salin lokasi. Ganti Seimbang/Sedikit jalan/Sedikit pindah untuk membuktikan kombinasi tidak ditampilkan.

CLI browser nyata: `playwright-cli -s=mixedfastest open about:blank --browser chrome`, kemudian `playwright-cli -s=mixedfastest run-code --filename apps/web/scripts/hybrid-discovery-ui.playwright.js`. Regresi pribadi: file `apps/web/scripts/assistant-features.playwright.js` pada sesi browser yang sama dengan context terisolasi.

Demo historis lokal menggunakan graf aktif dapat diverifikasi; ini tidak membuktikan layanan publik atau rebuild data dari nol. Tiga sumber OSM dataless: `data/raw/osm/2026-09-30/source/java-260929.osm.pbf`, `data/raw/osm/2026-09-30/phase2a/jabodetabek-spatial-strict.osm.pbf`, `data/processed/osm/2026-09-30/jabodetabek-spatial-strict.opl`. Pulihkan isi aslinya, cocokkan checksum manifest, dan verifikasi lisensi transfer; jangan menulis ulang checksum penelitian.

VPS belum diprovisikan dan belum menerima deployment. Ikuti `infra/deployment/VPS-FIRST-DEPLOY.md`: rekomendasi awal Ubuntu 24.04 x86_64, 4 vCPU/16 GB RAM, NVMe minimal 100 GB, lokasi Jakarta/Singapura. Target/domain/akses belum tersedia. Lakukan build Linux, transfer data yang disetujui, migrasi resmi, health check dan acceptance di target. Paket sumber bukan paket data atau secret dan tidak membuktikan deployment target.

Publik operasional NO-GO sampai jadwal berlaku, data operator/freshness dan sumber terputus, GPS fisik, UAT per peran, hak data serta kapasitas/admission dibuktikan. Batas pekerjaan per request bukan bukti kapasitas publik. Analisis operator dan penelitian tetap mengikuti batas rilis sebelumnya; milestone ini tidak mengklaim ulang seluruh UAT operator.

## Catatan kegagalan dan pemulihan

Disk host sempat hampir penuh dan Docker tidak merespons. Cache Next yang dapat dibangun ulang dibersihkan, Docker Desktop dipulihkan, sumber PostgreSQL diperiksa sehat dan gate diulang. Tidak ada dataset, database produk, histori atau bukti gagal yang dihapus. Sisakan ruang disk sebelum build/migrasi VPS. Log gagal awal tetap disimpan terpisah.

Browser awal menemukan payload CAR membawa field nama/id halte yang ditolak GraphQL; adapter kini menerima hanya lintang/bujur dan tes regresi memeriksa kuncinya. Pengujian terlalu awal saat harness mengganti API menghasilkan 502; ulangi hanya setelah LOCAL_PASSENGER_READY. Locator tes aktivasi dibuat berdasarkan ID kandidat yang stabil karena label tombol berubah saat pending.

## Hasil akhir dan artefak

Demo historis lokal untuk cakupan perubahan ini: GO, berdasarkan gate sumber, 62 tes integrasi, smoke runtime, browser utama dan regresi laporan pribadi. Operator internal: perubahan ini tidak mengubah mesin operator; penggunaan terbatas tetap mengikuti bukti milestone sebelumnya, bukan persetujuan operasi lapangan baru. Deployment VPS remote: NO-GO sebelum target/data/akses dan acceptance Linux tersedia. Publik operasional: NO-GO sesuai dependensi di atas.

Paket terbaru: `.release-evidence/mixed-fastest-20261201/transfer/transum-in-source.tar.gz`, `SOURCE-MANIFEST.json`, `SHA256SUMS`. Verifier memeriksa 535 berkas, allowlist dan setiap SHA-256; hasil ada di `package-verification-final.log`. Paket hanya sumber, tanpa secret, dataset, dump, cache, node_modules atau binary macOS. Verifikasi lagi setelah transfer. `package-final.log` dan SHA256SUMS mencatat hash arsip aktual; isi laporan ini masuk paket final.

Gate format skrip browser dan `git diff --check` lulus setelah perbaikan locator diagnostik. Percobaan regresi yang browser-nya tertutup tetap tercatat di private-final.log; private-settled-final.log adalah pengulangan yang selesai. Tidak ada klaim bahwa semua rute jaringan atau kondisi perangkat produksi telah diuji.

Runtime lokal ditinggalkan pada https://127.0.0.1:3302 dengan database scratch milik harness, PostgreSQL dan OTP aktif. Komputer harus tetap hidup. Pilih Tercepat, klik Transum + ojol dan buka detail hanya saat membutuhkan asumsi perhitungan atau tautan penyedia.
