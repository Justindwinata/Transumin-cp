# Finalisasi lokal dan persiapan VPS — 26 November 2026

Checkout aktif: Downloads/TRANSUM-IN-NEXUS-TAKEOVER, branch codex/downloads-local-stability, basis 7f24b0420a9a38387b5c9c7e344b1dad4ef9967e. Perubahan lokal belum merupakan commit rilis. SOURCE-MANIFEST pada paket mencatat isi aktual per berkas; HEAD saja tidak mewakili paket.

## Batas verifikasi

Semua PASS di bawah merujuk hasil yang dieksekusi, bukan jaminan bebas bug. Transit memakai 2 Oktober 2026, snapshot dan fixture yang dicatat harness. GPS sintetis, fault injection, SAMPLE accounts, dan controlled review tidak membuktikan kondisi lapangan. Database produk menjadi sumber baca; pengujian mutasi memakai database terisolasi dengan role runtime terbatas.

## Perbaikan finalisasi

- Pembagian menit transit/jalan/tunggu memakai largest remainder agar total tampilan konsisten. Input waktu yang tidak konsisten tidak dibuat seolah valid.
- Estimasi manual transport online direset ketika hasil perjalanan atau laporan berubah. UI membedakan waktu jalan model, asumsi penjemputan 5 menit, dan buffer pindah 5 menit dari ETA penyedia. Tidak ada klaim tarif, kendaraan tersedia, booking, lalu lintas langsung, atau keselamatan titik jemput.
- Tombol Petunjuk berikutnya kembali tersedia, memakai manuver OTP. Jeda menonaktifkan kemajuan petunjuk; petunjuk manual tidak menyelesaikan tahap perjalanan.
- Ringkasan peta memperbarui ukuran kanvas sebelum fitBounds setelah keluar dari layar penuh. Pemeriksaan posisi memperhitungkan keterangan peta di atas maupun di bawah.
- Pin tetap dapat digeser setelah titik peta dipilih; titik koordinat/lokasi perangkat tidak memperoleh otoritas drag melalui mode lain.
- Riwayat laporan tetap dapat diakses setelah formulir otomatis ditutup seusai pengiriman.
- Perbandingan operator memakai istilah Indonesia dan menyimpan UUID/provenance dalam detail.
- Harapan skema uji dan rehearsal diselaraskan dengan 21 migrasi resmi, tanpa mengubah migrasi agar pengujian hijau.
- Timeout header proxy 130 detik menampung batas recovery/mixed-options 120 detik. Streaming tetap tanpa buffering.
- Provisioning akun deployment melalui stdin, verifikasi identitas database, hashing layanan auth yang ada, penolakan duplikat dan identitas SAMPLE. Tidak ada pendaftaran publik atau password melalui argumen shell.
- Paket sumber allowlist mengecualikan secret, cache, dump, dataset, graf dan binary macOS; verifier memeriksa entri serta setiap SHA-256 tanpa mengekstrak.

## Bukti yang sudah selesai

Direktori bukti privat: `.release-evidence/finalization-20261126/`. Kegagalan awal dan hasil uji ulang dipertahankan.

| Kasus | Hasil | Bukti dan batas |
| --- | --- | --- |
| Lint, typecheck, unit, metadata, OpenAPI/types, format, build produksi | PASS | source-gate-complete.log; metadata bukan checksum isi dataset |
| Integrasi API 13 spec, 62 test | PASS | integration-final.log |
| Rehearsal 21 migrasi, rollback/reapply, least privilege, backup/restore, outage dan restart HTTPS lokal | PASS | deployment-rehearsal-retest.log; bukan VPS target |
| Paket sumber dan verifier, health fixture | PASS | release-check-complete.log |
| Secret scan kode dan client build | PASS | security-complete.log |
| Navigasi berjalan, jeda/lanjut, refresh, sesi kedaluwarsa | PASS | broad-browser-navigation-fix.log; GPS sintetis, bukan GPS fisik |
| Recovery setelah tahap selesai, accept idempotent, urutan/riwayat setelah refresh | PASS | resume-broad.log; controlled review berlabel |
| Izin GPS ditolak dan tidak ada persist lokasi perangkat | PASS | gps-and-remaining.log |
| Alternatif langsung setelah laporan tanpa verifikasi admin | PASS | assistant-features-complete.log; pembatasan tetap privat pada request |
| Laporan/admin/recovery 6A sampai 4/4, pembersihan pembatasan | PASS | compact-disruptions-retry.log |
| Analisis 3E, 6H, penolakan arah campuran, handoff | PASS | workbench-complete.log; kebutuhan armada belum dihitung bila bukti tidak cukup |
| Skenario, snapshot salah ditolak, dua run dan perbandingan | PASS | operator-final.log |
| SHA graf aktif dan indeks tempat | PASS | input-checksums-complete.log |
| SHA tiga sumber OSM | BLOCKED | placeholder iCloud dataless; manifest tidak ditulis ulang |
| Native parser Caddy/systemd Linux | PASS | linux-native-config.log; executable SAMPLE, bukan menjalankan aplikasi Linux |
| Deploy VPS, domain, TLS publik dan kapasitas | BLOCKED | target/akses/domain belum tersedia |
| GPS fisik, UAT per peran, data layanan berlaku | BLOCKED | belum ada bukti lapangan/sumber |

UI terbaru: hybrid-ui-complete.log membuktikan tombol, keyboard, reset estimasi dan lebar 320–1440; refine-ui-complete.log membuktikan empat preferensi, durasi sesuai API, aktivasi/jeda/lanjut, mobile/pin/reduced-motion. ROUTING_CORE pada expanded-search-retest.log lulus 30 pencarian pada 390×900, 1280×900, dan 1280×600; perubahan preferensi cepat, hasil lama, peta/detail/tukar titik, serta perjalanan aktif tidak berubah turut diperiksa. Kelima moda (Mikrotrans, MRT Jakarta, LRT Jakarta, LRT Jabodebek, KRL) lulus pada modes-restored-context-retest.log; TIMEOUT delapan kasus ponsel/desktop lulus pada two-tab-retest-20261128.log. REPORTING_RATE_LIMIT lulus pada rate-limit-fixture-20261128.log, termasuk 429/Retry-After, kedaluwarsa window, replay, konflik 409, lintas pemilik 403 dan sesi kedaluwarsa 403. OTP lulus pada otp-preference-20261128.log: 503, timeout 30.082/30.056 detik, recovery AVAILABLE, pembatalan respons lama dan perjalanan aktif tetap utuh pada ponsel/desktop. Seluruh PASS dibatasi kasus dan fixture yang tercatat; bukan jaminan bebas bug untuk semua kondisi lapangan.

Constraint disruption_event_hazard_evidence_check memang dibuat NOT VALID oleh migrasi resmi agar data lama diaudit terpisah. Pada salinan runtime, audit baca menemukan 0 baris yang melanggar (hazard-legacy-audit.log), sedangkan rehearsal database bersih membuktikan VALIDATE berhasil dan write tidak valid ditolak. Database produk tidak diubah. Validasi constraint pada staging target tetap perlu direkam sebelum deployment.

## Reproduksi dan handoff

Gunakan Node 22.23.2, pnpm 11.25.0 dan dependency lock. `pnpm passenger:local` membangun runtime terisolasi dan menjalankan smoke; tunggu LOCAL_PASSENGER_READY sebelum membuka https://127.0.0.1:3302. Jangan memakai db:reset atau memigrasikan database produk untuk mengulang demo. Untuk browser suite gunakan cp2-isolated-browser.cli.ts dengan --production-web --exact-runtime-grants. Skrip CLI UI ada di apps/web/scripts/*playwright.js dan membuat context per peran. Simpan backup database milik harness sebelum menghentikan runtime yang berisi hasil uji.

Panduan target ada pada infra/deployment/VPS-FIRST-DEPLOY.md. Rekomendasi awal Ubuntu 24.04 x86_64, 4 vCPU, RAM 16 GB, NVMe minimal 100 GB, Jakarta/Singapura. Ini anggaran awal, bukan klaim kapasitas. Paket source perlu build Linux serta transfer data yang disetujui secara terpisah.

Putusan: demo lokal dibatasi hasil acceptance yang tercatat; operator internal hanya historis/SAMPLE, bukan dasar instruksi operasional lapangan. Deployment remote NO-GO sampai target dan data transfer siap. Publik operasional NO-GO sampai jadwal berlaku, sumber/freshness, handling sumber putus, hak data, GPS fisik, UAT dan kapasitas/admission dibuktikan.

Catatan transport pengujian: compact-disruptions-complete.log merekam satu ECONNRESET saat GET lokal. Pengulangan utuh tanpa perubahan aplikasi lulus pada compact-disruptions-retry.log; ini tidak membuktikan akar putus koneksi telah ditemukan. Tetap pantau pada staging target.

Tangkapan browser utama (privat, bukan gambar buatan): `.release-evidence/hybrid-entry-desktop.png`, `hybrid-search-desktop.png`, `compact-routes-routes-desktop.png`, `compact-routes-routes-mobile.png`, `compact-alert-desktop.png`, `redesign-simulation-comparison.png`, dan `finalization-20261126/map-framing-mobile.png`. Database hasil UI disalin melalui pg_dump ke ui-complete-runtime.dump sebelum runtime uji dihentikan; dump tidak masuk paket sumber.

Batas restore database berisi data: jumlah/hash baris, struktur constraint/index serta status validasi cocok, tetapi tiga ekspresi CHECK dideparse dengan tanda kurung berbeda pada target Postgres. Log mencatat NOT_IDENTICAL untuk teks definisi dan tidak mengklaim pembuktian ekuivalensi ekspresi. Ini terpisah dari rehearsal database bersih yang lulus. Audit migrasi/restore target wajib dibaca sebelum cutover.

Kapasitas pengujian lokal: gate menolak scratch saat disk Docker 32 GiB tersisa 841 MiB. Container gagal yang marker-nya cocok dihentikan dan seluruh volume dipertahankan. Alokasi disk Docker Desktop dinaikkan menjadi 36 GiB (tidak diperkecil), menghasilkan 4,6 GiB tersedia; source PostgreSQL dinyalakan kembali. Tidak ada volume, image pengguna, atau data riset yang dihapus. Backup konfigurasi privat dan catatan alokasi berada di direktori evidence dan dikecualikan dari paket sumber.

Lanjutan 28 November 2026: skrip dua tab menerima pengiriman kedua yang dicegah sinkronisasi sebagai hasil aman hanya bila tombol terbukti nonaktif. Jika dua POST terkirim, key dan payload tetap harus sama. Kedua jalur tetap mewajibkan satu baris DB dan identitas yang sama pada kedua tab. Permintaan tertahan dibatalkan pada cleanup agar kegagalan assertion tidak menggantung harness. Tidak ada pengujian identitas/baris DB yang dihapus.

Fixture rate-limit memakai CP2_FIXTURE_DATABASE_URL hanya pada proses runner suite tersebut. URL tidak diteruskan ke API/web. Sebelum update created_at, fixture memverifikasi endpoint loopback, nama/OID/pemilik/marker database, membatasi dua offset waktu eksplisit (585 dan 602 detik), membatasi owner serta idempotency keys, dan mewajibkan jumlah baris tepat. Runtime tetap tanpa hak UPDATE laporan.
