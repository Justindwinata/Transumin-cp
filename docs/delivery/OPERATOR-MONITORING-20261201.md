# Analyst → Admin: pemantauan gangguan — 1–2 Desember 2026

## Hasil implementasi dan batas

Milestone ini mengganti alur operasional yang sebelumnya meminta trayek, ruas dan skenario. Analyst memakai `/ops/network`: peta Jabodetabek, Jalankan analisis, antrean temuan, pemeriksaan sumber dan Lanjutkan ke admin. Admin memakai `/ops/admin`: memeriksa temuan Analyst, menerbitkan/menolak/mencabut informasi, serta membuka `/ops/admin/reports` untuk laporan penumpang. `/operator-recovery`, `/ops/scenarios` dan `/ops/experiments` mengarah ke alur baru. Kode/hasil penelitian tetap ada terpisah di `/ops/research/*`; simulasi tidak diganti namanya menjadi kejadian nyata.

Dua profil operator yang ditampilkan adalah Analyst dan Admin. Kode role internal RESEARCHER_OPERATOR dipertahankan sebagai alias Analyst agar sesi, akun lama, kontrak dan kepemilikan penelitian tidak rusak. Akun penumpang bukan profil operator. Tidak ada penghapusan akun atau password bersama. Akun SAMPLE pada bukti browser hanya berlaku pada database scratch pengujian.

Pemindaian memakai sumber yang benar-benar bisa diakses. PetaBencana reports GeoJSON diambil dengan User-Agent dan filter koordinat/waktu. Respons valid kosong disimpan sebagai pemindaian sukses tanpa temuan; tidak dianggap semua jalan aman. Waze alerts/jams memiliki adapter dengan URL HTTPS partner allowlist, batas payload/timeout, serta flag persetujuan penggunaan server-only; belum terhubung karena feed partner tidak tersedia. Google Maps dan feed berita resmi secara eksplisit berstatus akses belum tersedia. Tidak ada scraping endpoint privat, berita buatan, skor keyakinan buatan, atau inferensi kecelakaan dari kemacetan.

Pemindaian otomatis berada di proses review server, default interval 120 detik, bukan timer browser. Advisory lock lintas instance mencegah overlap; manual memiliki cooldown 30 detik. UI refresh 15 detik. Hasil baru perlu pemeriksaan Analyst dan Admin berbeda. Bukti kedaluwarsa, keputusan dengan revision lama, durasi di luar 5–60 menit dan publikasi melewati expiry sumber ditolak. Publikasi tidak otomatis menutup layanan; halte dalam 250 m adalah konteks lokasi, bukan bukti rute tidak dapat dipakai. Masa tayang habis atau pencabutan menghilangkan bulletin dari endpoint/UI penumpang.

Informasi terbit tampil sebagai panel ringkas di aplikasi penumpang sebelum perjalanan. Hanya pesan yang telah disetujui dan belum kedaluwarsa yang dikirim; catatan Analyst, bukti internal, aktor, dan URL token partner tidak dipublikasikan.

## Perubahan teknis

Modul baru `apps/api/src/monitoring/` memakai AuthGuard/RolesGuard dan DatabaseModule yang sudah ada. Migrasi resmi tambahan `202612010001_operator_monitoring` membuat scan, finding PostGIS dan jurnal review append-only di schema report. Down menolak ketika sudah ada temuan; gunakan forward recovery. Grant tambahan terbatas pada proses review terpisah; role API penumpang tidak diberi hak tulis baru. Mesin rute, jaringan riset, perhitungan campuran, histori serta alur pembatasan laporan penumpang tetap berlaku.

UI baru `apps/web/src/app/ops/monitoring-console.tsx` dan `monitoring.css`; bulletin penumpang di `components/operational-bulletins.tsx`. Proxy allowlist menambahkan endpoint monitoring dan memilih service review loopback yang sama dengan admin reports. OpenAPI dan tipe generate diperbarui. Tidak ada library baru. ADR-013 menjelaskan scope, sumber, hak akses, TTL dan batas interpretasi.

## Bukti yang telah dijalankan

Semua log berada di `.release-evidence/operator-monitoring-20261201/`. Pengujian fixture memakai label SIMULASI UJI dan database terisolasi. Pemindaian sumber aktual dipisahkan dari fixture workflow. Tidak ada bukti fiktif yang dihitung sebagai kejadian jalan nyata.

| Kasus | Hasil | Bukti |
|---|---|---|
| Lint, tipe, unit, kontrak, OpenAPI, tipe generate, format, build | PASS | source-accepted.log; 166 API + 110 web + 3 data = 279 tes |
| Integrasi seluruh repo | PASS | integration-settled.log; 14 spec, 66 tes |
| Parser titik, freshness, koordinat, sumber kosong/rusak, batas body dan Waze host | PASS | unit-final.log; 4 tes |
| Fresh migration, down kosong/up ulang, penolakan down berisi, PostGIS dan review | PASS | migration-workflow-final.log; 3 tes |
| Revisi, pemeriksa berbeda, publikasi, expiry, revoke, durasi dan transisi | PASS | validation-final.log; 3 tes terarah setelah pengetatan validasi |
| Lint, tipe, format dan secret scan ulang | PASS | lint-final.log, typecheck-final.log, format-check-final.log, security-final.log |
| Endpoint PetaBencana aktual | PASS akses; hasil kosong saat probe | HTTP 200 dan FeatureCollection kosong, bukan bukti tidak ada gangguan |
| Feed Waze aktual | BLOCKED | URL feed/perjanjian partner belum tersedia; bukan PASS realtime Waze |
| Google traffic aktual | BLOCKED | API/billing/terms dan cakupan belum tersedia; bukan feed penyebab insiden seluruh wilayah |
| Berita resmi otomatis | BLOCKED | Belum ada feed berizin yang terdaftar |

Scheduler tanpa interaksi browser sudah diamati melakukan dua pemeriksaan PetaBencana aktual, keduanya terhubung dengan nol laporan dalam filter. Bukti `scheduler-observed.json`; Waze, Google Maps dan berita tetap ACCESS_REQUIRED. Pemeriksaan tersebut juga menemukan penggunaan now() transaksional untuk finished_at; diganti clock_timestamp() agar waktu selesai tidak mendahului penerimaan sumber. Browser final memeriksa urutannya dengan toleransi 10 ms untuk presisi timestamp aplikasi/VM database. Percobaan tanpa toleransi menemukan selisih clock kurang dari 1 ms; tidak ada penambahan waktu kejadian atau expiry buatan.

Tes HTTP tambahan pada `http-role-integration.log` lulus empat kasus integrasi monitoring, termasuk penolakan anonim/penumpang, pemisahan scan Analyst, penolakan tindakan silang peran dan konfigurasi runtime fail-closed. Hasil browser final dan paket ditambahkan setelah selesai.

## Kegagalan yang ditangani

Percobaan awal menemukan runner tes TypeScript ditempatkan pada kelompok Node tanpa loader; runner diperbaiki tanpa menghapus tes. Referensi OpenAPI response yang belum terdaftar dan indentasi awal diperbaiki; kontrak lulus validasi dan tipe generate. Daftar migrasi eksplisit pada tes auth/operator diperbarui untuk migrasi tambahan, bukan mengurangi assertion.

Startup pertama terhalang proses Next orphan di 3307. CWD/PID diverifikasi berasal dari checkout aktif sebelum dihentikan; database dan dataset pengguna tidak dihapus. Regresi admin lama masih mencari label waktu perangkat; skrip diselaraskan ke isian WIB dan konversi timestamp independen timezone perangkat. Log awal yang tersimpan tetap dipertahankan. Pemeriksaan konfigurasi runtime sempat gagal build karena helper belum didefinisikan; helper dilengkapi, lalu build dan tes otorisasi HTTP diulang.

## Cara pakai dan deployment

Gunakan akun operator pribadi di `/ops/login`. Analyst masuk ke Pantau gangguan, memeriksa status sumber, klik Jalankan analisis, membuka temuan pada daftar/peta, memeriksa bukti/lokasi/waktu lalu menulis hasil pemeriksaan dan Lanjutkan ke admin. Admin masuk ke Pusat verifikasi, membuka antrean, memeriksa sumber dan expiry, menulis pesan untuk penumpang dan masa tayang lalu Setujui & terbitkan atau Tolak temuan. Gunakan tab Diterbitkan untuk Cabut informasi ketika bukti dicabut atau kondisi sudah berubah. Laporan penumpang tetap diperiksa pada tautan terpisah dalam pusat admin.

Rilis VPS harus memasang migrasi/grant resmi dengan identitas migrasi yang benar, mengatur ADMIN_REVIEW_API_BASE_URL dan mengaktifkan MONITOR_AUTOSCAN_ENABLED hanya pada proses review yang terus berjalan. Interval dipilih berdasarkan kontrak sumber; jangan mengganti label menjadi realtime tanpa bukti freshness dan cakupan. URL partner adalah secret server, tidak boleh ditaruh di NEXT_PUBLIC, screenshot, log atau arsip. Ikuti VPS-FIRST-DEPLOY.md dan ADR-013.

Pemantauan seluruh kejadian Jabodetabek secara realtime **NO-GO** saat ini: baru PetaBencana yang memiliki koneksi aktual teruji; Waze, Google traffic dan berita resmi belum terhubung. Bounding box bukan batas administratif presisi, data jalan/halte masih memiliki snapshot historis dan belum membuktikan cakupan terkini semua operator. Tidak ada klaim waktu pasti mulai kemacetan, penyebab tanpa bukti, keselamatan jalan, atau perubahan otomatis keadaan layanan dari titik bencana. Target VPS, source rights, UAT, load/admission, jadwal berlaku dan GPS fisik tetap dependensi publik.

## Acceptance akhir yang diamati

Penyelesaian diamati pada 2 Desember 2026 WIB. `runtime-accepted.log` serta `admin-reports.json` pada folder exact-runtime-8f3fa8f8-e392-4edb-ba52-3ba87f5c24bd mencatat PASS laporan penumpang pada 390 dan 1280 piksel: login/peran/CSRF, validasi, idempotency, pembatasan memengaruhi penumpang lain hanya setelah keputusan admin, alert tertarget, bukti privat tidak bocor, pencabutan memulihkan rute, dan expiry alami lima menit mengembalikan 6H serta menyimpan histori. Browser dilepas setelah fase UI; expiry HTTP memakai client independen dengan salinan cookie supaya tidak bergantung pada tab yang menganggur. Tidak ada fast-forward jam. Backup/restore pada data scratch berisi juga PASS, dengan perbedaan format teks constraint PostgreSQL yang dicatat terpisah dari kesetaraan struktur.

`browser-accepted.log` dan `browser-live-updates.log` memakai Playwright CLI dengan context Analyst, Admin, penumpang dan anonim yang terpisah. Semua alur berikut PASS: pemindaian PetaBencana aktual, Waze/Google/berita ditandai ACCESS_REQUIRED, akses anonim ditolak, scan Admin ditolak, temuan belum disetujui tidak publik, Analyst meneruskan, Admin berbeda menerbitkan, notifikasi penumpang muncul otomatis pada halaman terbuka, pencabutan menghilangkan notifikasi tanpa refresh, kontrol zoom memiliki label/ikon dan dapat diklik, tombol analisis bekerja dengan keyboard, serta layout 390/768/1440 tanpa overflow horizontal. Tinggi workspace desktop sesuai viewport. `pageErrors=[]` pada alur ini, bukan klaim seluruh kondisi produksi bebas bug.

PetaBencana aktual mengembalikan nol laporan pada filter saat pengujian. Positif workflow memakai dua fixture berlabel SIMULASI UJI dalam database milik harness; tidak ada kejadian bencana fiktif yang dianggap bukti aktual. Semua fixture terbit dicabut setelah pengujian. `final-runtime-state.json` mencatat status, jurnal, dua reviewer dan tidak adanya bulletin/pembatasan sintetis aktif. Scheduler server terbukti memindai berkala tanpa klik browser. Riwayat pengujian admin sebelumnya disimpan privat di admin-accepted-history.dump sebelum cleanup scratch yang terverifikasi; dump dikecualikan dari paket sumber.

Screenshot aktual: analyst-desktop.png, analyst-mobile.png, admin-desktop.png, admin-history-map.png dan passenger-bulletin.png. Screenshot awal admin-desktop menangkap pemuatan tile; admin-history-map menunjukkan peta yang telah termuat. Kontras identitas header, ikon zoom yang sempat terpengaruh style button, dan tinggi workspace diperbaiki, dibangun ulang dan diuji ulang sebelum acceptance akhir.

Reproduksi dari scratch baru: Node 22.23.2/pnpm 11.25.0, jalankan DB/OTP sesuai runbook lalu `pnpm passenger:local` dan tunggu LOCAL_PASSENGER_READY. Jalankan `node scripts/acceptance/seed-monitoring-browser-fixture.mjs <runtime-log>` hanya untuk fixture pengujian: script memeriksa nama container, marker database dan readiness. Kemudian buka CLI `playwright-cli -s=opsmonitoring open about:blank --browser chrome --idle-timeout=0` dan `playwright-cli -s=opsmonitoring run-code --filename apps/web/scripts/operator-monitoring.playwright.js`. Fixture tidak di-reset atau dihapus untuk membuat tes hijau; gunakan scratch baru untuk pengulangan. Regresi admin dengan expiry alami: `pnpm data:cp2:isolated-browser --suite=SMOKE,ADMIN_REPORTS --production-web --exact-runtime-grants --serve-local`.

## Putusan

GO untuk workflow internal lokal yang diuji: pemeriksaan berjenjang dan bulletin sumber PetaBencana dengan status/cakupan yang eksplisit. NO-GO untuk klaim pemantauan realtime menyeluruh atau operasi publik: feed Waze, Google traffic, feed berita berizin, cakupan administratif presisi, UAT dan kapasitas belum dibuktikan. Deployment VPS belum dilakukan; target/domain/akses dan gate data dari runbook tetap diperlukan. Tidak ada provider key Waze/Google traffic/berita yang terkonfigurasi pada lingkungan lokal saat pemeriksaan nama konfigurasi.

Paket handoff terbaru berada di `.release-evidence/operator-monitoring-20261201/transfer/transum-in-source.tar.gz` dengan SOURCE-MANIFEST.json dan SHA256SUMS. Verifier memeriksa allowlist dan setiap hash isi; ini paket sumber tanpa .env, cache, dataset, dump atau binary macOS. Paket harus diverifikasi ulang setelah transfer dan tidak menggantikan migrasi, data, hak sumber atau acceptance Linux target.

Aplikasi lokal ditinggalkan di https://127.0.0.1:3302, dengan proses review terpisah, PostgreSQL dan OTP. Buka /ops/login, masuk sebagai Analyst untuk Jalankan analisis atau Admin untuk Pusat verifikasi dan Laporan penumpang.
