# Handoff finalisasi lokal — 28 November 2026

Pekerjaan dilakukan pada checkout aktif `/Users/justindwinata/Downloads/TRANSUM-IN-NEXUS-TAKEOVER`, branch `codex/downloads-local-stability`, basis commit `7f24b0420a9a38387b5c9c7e344b1dad4ef9967e`. Perubahan belum dikomit; manifest paket menyimpan checksum isi aktual setiap berkas, sehingga HEAD tidak dianggap mewakili seluruh perubahan.

## Putusan rilis

| Target | Putusan | Cakupan |
| --- | --- | --- |
| Demo historis lokal | GO terbatas | Jadwal 2 Oktober 2026, graf/snapshot/fixture yang diuji; bukan kondisi layanan hari ini |
| Operator internal untuk simulasi | GO terbatas | Skenario dan analisis historis/SAMPLE; bukan instruksi operasi lapangan atau kebutuhan armada terverifikasi |
| Deployment VPS | BLOCKED | VPS, domain/DNS, akses deployment, data transfer yang disetujui, build Linux dan acceptance HTTPS target belum tersedia |
| Layanan publik operasional | NO-GO | Data layanan berlaku, sumber operator/freshness, GPS fisik, UAT tiap peran, hak data dan kapasitas/admission belum dibuktikan |

Tidak ada klaim seluruh bug untuk semua keadaan telah hilang. PASS berarti kasus tersebut benar-benar dieksekusi. Fault injection, GPS sintetis, fixture NO_PATH, dan pemesanan manual ke penyedia tetap dibedakan dari bukti lapangan. Estimasi model transport online bukan ETA pengemudi, tarif, ketersediaan kendaraan, booking, atau bukti keamanan titik jemput.

## Perubahan yang diselesaikan

Perhitungan menit transit/jalan/tunggu kini memakai pembagian pembulatan yang jumlahnya konsisten dengan total. Input waktu tidak konsisten tidak diganti angka buatan. Estimasi manual transport online direset ketika hasil pencarian berubah; waktu jalan model, asumsi jemput 5 menit dan buffer pindah 5 menit dibedakan di UI. Tombol petunjuk berjalan manual kembali tersedia tanpa menyelesaikan tahap secara otomatis. Pin peta dapat digeser setelah dipilih, sementara otoritas metode koordinat/GPS tetap terpisah. Pembingkaian ringkasan peta memperbarui ukuran kanvas sesudah keluar dari layar penuh. Riwayat laporan tetap dapat dibuka setelah formulir ditutup. Perbandingan simulasi memakai istilah Indonesia dan menyimpan UUID/provenance di detail.

Alur laporan langsung mencari alternatif pribadi tanpa menunggu admin, sementara laporan belum diverifikasi tidak menutup layanan bersama. Pengujian ulang membuktikan perjalanan gabungan, serah-terima pemesanan manual, riwayat setelah refresh, serta recovery alternatif 6A sampai 4/4 tahap. Fitur Jelaskan perjalanan dan paragraf ranking panjang tetap tidak muncul pada UI.

Kontrak harapan skema diselaraskan dengan 21 migrasi resmi; tidak ada migrasi yang diubah agar tes hijau. Konfigurasi proxy menampung batas recovery/mixed-options tanpa buffering SSE. Provisioning akun offline memakai stdin, identitas database yang tepat, hashing layanan auth, penolakan duplikat dan identitas SAMPLE. Paket sumber mengecualikan secret, cache, dump, dataset, graf, serta binary macOS; verifier memeriksa seluruh entri dan SHA-256 tanpa mengekstrak.

Perbaikan harness mempertahankan assertion domain, identitas, geometri dan database. Selektor diperbarui mengikuti UI berbahasa Indonesia, tombol preferensi, pengaturan yang diringkas, dan detail perjalanan. Uji dua tab menerima pengiriman kedua yang dicegah hanya jika tombol terbukti nonaktif; satu identitas dan satu baris DB tetap diwajibkan. Fixture waktu rate-limit memakai koneksi khusus hanya pada proses runner, memverifikasi nama/OID/pemilik/marker scratch, dua offset eksplisit dan baris milik owner/keys tepat. Hak UPDATE tidak ditambahkan pada runtime API/web.

## Hasil dan bukti

Log privat berada di `.release-evidence/finalization-20261126/`; tanggal pada nama berkas membedakan pengulangan 28 November. Kegagalan awal tetap dipertahankan.

| Kasus | Hasil | Log |
| --- | --- | --- |
| Gate kode terakhir: lint, typecheck, 271 unit/data test, OpenAPI/types, format dan build produksi | PASS | source-gate-20261128.log |
| Integrasi API, 13 spec/62 test | PASS | integration-final.log, 26 November |
| 21 migrasi, rollback/reapply, least privilege, backup/restore dan restart HTTPS lokal | PASS | deployment-rehearsal-retest.log; bukan VPS target |
| Koordinat invalid/kosong, otoritas pin, autocomplete/stale query, 400/422/500 dan retry | PASS | negative-copy-retest.log, bagian NEG |
| Sesi kedaluwarsa/obsolete, ponsel dan desktop | PASS | negative-copy-retest.log, SESSION_STABILITY |
| Empat preferensi, 30 pencarian, peta/detail/tukar titik, hasil lama tidak menimpa yang baru | PASS | expanded-search-retest.log, ROUTING_CORE; 390×900, 1280×900, 1280×600 |
| Mikrotrans, MRT Jakarta, LRT Jakarta, LRT Jabodebek, KRL sampai selesai/refresh dan akses lintas pemilik ditolak | PASS | modes-restored-context-retest.log, bagian MODES |
| Laporan sebelum commit, respons hilang, commit tertunda, dua tab, replay tanpa duplikasi | PASS | two-tab-retest-20261128.log, TIMEOUT; delapan kasus ponsel/desktop |
| Kuota laporan, Retry-After, window kedaluwarsa, replay, konflik 409, pemilik/sesi 403 | PASS | rate-limit-fixture-20261128.log, REPORTING_RATE_LIMIT |
| OTP tersedia/503/hang/pulih, hasil lama dibatalkan, active journey tetap utuh | PASS | otp-preference-20261128.log; hang 30.082 dan 30.056 detik pada dua lebar |
| GPS izin ditolak, lokasi tidak dipersist, navigasi manual/jeda/lanjut/refresh | PASS | gps-and-remaining.log dan broad-browser-navigation-fix.log; GPS sintetis, bukan perangkat fisik |
| Recovery setelah tahap selesai, accept idempotent, urutan dan riwayat tetap utuh | PASS | resume-broad.log, CP3 |
| Alternatif pribadi tanpa admin, model CAR aktual, prefix transit, handoff dan riwayat | PASS | assistant-features-complete.log; NO_TRANSIT UI diuji dengan fixture berlabel |
| Laporan/admin, batas durasi/umur bukti, recovery 6A selesai 4/4, pencabutan pembatasan sintetis | PASS | compact-disruptions-retry.log |
| 3E/6H, arah campuran ditolak, handoff dan skenario | PASS | workbench-complete.log |
| Snapshot salah ditolak, dua simulasi dan perbandingan | PASS | operator-final.log |
| UI, keyboard, reduced motion, durasi tampilan vs API, reset estimasi, lebar 320–1440 | PASS | refine-ui-complete.log dan hybrid-ui-complete.log; tidak ada pageerror pada kasus yang dipantau |
| Paket sumber/verifier dan health fixtures | PASS | release-tests-20261128.log |
| 11 kontrak data dan ketersediaan ukuran berkas | PASS | data-contracts-20261128.log; ukuran bukan checksum isi |
| Checksum graf aktif dan indeks tempat | PASS | checksums-20261128.log |
| Checksum tiga sumber OSM | BLOCKED | checksums-20261128.log; iCloud dataless |
| Linux parser Caddy/systemd | PASS | linux-native-config.log; executable SAMPLE, bukan aplikasi Linux yang berjalan |
| Secret scan akhir | PASS | security-final-20261128.log; 609 berkas sumber, 40 berkas client, tanpa temuan |
| Paket transfer sumber | PASS | package-verify-20261128.log; 533 berkas, allowlist dan setiap SHA-256 diperiksa |
| Runtime bersih dan tangkapan terakhir | PASS | ready-runtime-20261128.log, final-ui-settled-20261128.log; pencarian aktual, entry gabungan/gaya tersedia, overflow ponsel 0, pageerror 0 |

Bukti tangkapan browser nyata ada pada `.release-evidence/hybrid-entry-desktop.png`, `compact-routes-routes-desktop.png`, `compact-routes-routes-mobile.png`, `compact-alert-desktop.png`, `redesign-simulation-comparison.png` dan `finalization-20261126/map-framing-mobile.png`. Daftar perubahan teknis dan catatan pengulangan lebih lengkap tersimpan dalam `docs/delivery/FINALIZATION-20261126.md`.

Satu GET lokal pernah mengalami ECONNRESET pada compact-disruptions-complete.log. Pengulangan utuh tanpa perubahan aplikasi lulus pada compact-disruptions-retry.log. Akar putus koneksi itu belum terbukti; tetap pantau pada staging dan jangan mengklaim tidak pernah ada error transport.

## Batas data dan restore

Tiga sumber OSM yang masih dataless: `data/raw/osm/2026-09-30/source/java-260929.osm.pbf`, `data/raw/osm/2026-09-30/phase2a/jabodetabek-spatial-strict.osm.pbf`, dan `data/processed/osm/2026-09-30/jabodetabek-spatial-strict.opl`. Pulihkan isi asli dari iCloud/arsip lalu periksa checksum manifest; jangan mengganti dengan unduhan terbaru dan menulis ulang checksum penelitian. Graf aktif dan indeks tempat sudah cocok, sehingga demo runtime dapat berjalan, tetapi ini tidak membuktikan rebuild graf dari nol.

Constraint banjir memang dibuat NOT VALID oleh migrasi resmi. Audit baca salinan runtime menemukan nol pelanggaran; rehearsal database bersih membuktikan VALIDATE berhasil dan write invalid ditolak. Pada restore data historis, hash/jumlah baris, struktur constraint/index dan status validasi cocok, tetapi tiga ekspresi CHECK dideparse dengan tanda kurung berbeda. Log mempertahankan NOT_IDENTICAL untuk teks definisi tanpa mengklaim pembuktian ekuivalensi. Database produk tidak diubah; audit/validasi staging tetap wajib sebelum cutover.

Container gagal milik harness dihentikan setelah pencocokan label; volume dan output tetap disimpan. Disk Docker ditambah dari 32 menjadi 36 GiB tanpa menghapus data. Jangan menurunkan batas itu sebagai rollback karena pengecilan dapat menghapus disk Docker. Dump milik runtime yang selesai disimpan privat sebelum penghentian dan tidak masuk paket sumber.

## Reproduksi dan VPS

Gunakan Node 22.23.2, pnpm 11.25.0 dan lockfile. Jalankan dependency database serta OTP yang memakai graf terverifikasi, lalu `pnpm passenger:local`. Tunggu LOCAL_PASSENGER_READY sebelum membuka https://127.0.0.1:3302. Demo Muat contoh perjalanan memakai Gambir → Pejaten, 2 Oktober 2026 pukul 08.00 WIB, snapshot `43fb9a29-0c89-5c72-8826-e3dc2adcfb1f`. Jangan menjalankan db:reset pada database produk. Browser suite dijalankan melalui cp2-isolated-browser.cli.ts dengan --production-web --exact-runtime-grants; skrip CLI UI membuat context penumpang/admin/operator terpisah.

Rekomendasi awal VPS: Ubuntu 24.04 LTS x86_64, 4 vCPU, RAM 16 GB, NVMe minimal 100 GB, lokasi Jakarta/Singapura. Ini alokasi awal untuk OTP, PostgreSQL, API dan web, bukan hasil uji kapasitas. Mulai sebagai demo historis dengan akses terbatas. Panduan bertahap ada di `infra/deployment/VPS-FIRST-DEPLOY.md`, termasuk source/data terpisah, akun, env privat, loopback, HTTPS, firewall, backup, restore dan rollback.

Sebelum remote deploy diperlukan VPS/domain/akses, data/graf/manifest yang hak transfernya jelas, Linux build, kontrol akses demo, TLS valid, health/SSE serta acceptance di target. Sebelum publik operasional diperlukan pula sumber layanan berlaku dan terverifikasi, freshness/penanganan sumber putus, GPS fisik, UAT per peran, dan kapasitas/admission. Tidak ada pembelian atau deployment remote yang diklaim telah dilakukan.

Artefak transfer akhir: `.release-evidence/finalization-20261126/transfer-20261128/transum-in-source.tar.gz`, `SOURCE-MANIFEST.json`, dan `SHA256SUMS`. Status paket adalah SOURCE_ONLY_NOT_DEPLOYABLE_WITHOUT_APPROVED_DATA_AND_SECRETS. Verifikasi ulang setelah transfer, bukan menyalin node_modules/build macOS. Screenshot terakhir: `.release-evidence/finalization-20261126/final-ui-desktop-settled-20261128.png` dan `final-ui-mobile-settled-20261128.png`. Runtime saat handoff teramati LOCAL_PASSENGER_READY pada https://127.0.0.1:3302, memakai database terisolasi; layanan ini memerlukan komputer dan proses lokal tetap hidup.
