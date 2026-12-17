# Pilihan perjalanan yang lebih ringkas

Perubahan dipasang pada build produksi lokal https://127.0.0.1:3302 di branch codex/downloads-local-stability. Checkout aktif Downloads/TRANSUM-IN-NEXUS-TAKEOVER. Jadwal tetap historis 2 Oktober 2026.

Panel hasil menyediakan empat gaya perjalanan tanpa membuka Ubah pencarian. Kontrol memakai changePreference dan planJourney yang sudah berlaku, sehingga pencarian ulang tetap melalui API. Hasil lama dan pilihan lama dikosongkan selama permintaan baru, dan respons diperiksa terhadap identitas permintaan terbaru. Kontrol gaya tetap terlihat ketika kartu rute diringkas. Perjalanan aktif tetap tersimpan melalui kontrak yang sama.

Pada desktop lebar, judul, gaya perjalanan, ringkas daftar, dan Mulai Perjalanan berada dalam satu baris. Judul pencarian terlipat dan kartu hasil dipadatkan. Ringkasan pilihan terpilih di header hanya ditampilkan ketika kartu diringkas. Durasi dan badge berada pada satu baris, kemudian waktu serta jumlah pindah/jarak jalan. Deretan moda dapat digeser secara horizontal agar tidak membuat kartu ponsel memanjang.

Bar geometri durasi diganti dengan rincian angka Transit, Jalan, dan Tunggu dalam menit. Transit dan jalan dijumlahkan dari duration_seconds tiap segmen API. Tunggu merupakan selisih durasi perjalanan dengan durasi segmen, dengan batas bawah nol. Nilai yang terlihat dibulatkan per komponen ke menit. Angka ini berasal dari jadwal, bukan posisi atau estimasi kendaraan realtime.

Berkas utama yang diubah adalah apps/web/src/app/passenger-app.tsx dan apps/web/src/app/atlas.css. Komponen apps/web/src/components/journey-breakdown.tsx merender rincian durasi. Acceptance apps/web/scripts/refine-ui.playwright.js diperbarui untuk membuktikan komponen pengganti dan perubahan gaya langsung.

## Verifikasi aktual

| Pemeriksaan                                                    | Hasil           |
| -------------------------------------------------------------- | --------------- |
| Produksi build, smoke OTP/API, LOCAL_PASSENGER_READY           | PASS            |
| Typecheck, lint repo, format berkas, git diff --check          | PASS            |
| Tes web                                                        | PASS, 103 tes   |
| Empat gaya dipilih langsung dari hasil desktop                 | PASS            |
| ID hasil yang terlihat sesuai respons API untuk gaya terbaru   | PASS            |
| Formulir tetap terlipat setelah gaya berubah                   | PASS            |
| Gaya tetap terlihat saat daftar rute diringkas                 | PASS            |
| Transit/jalan/tunggu sesuai nilai API, bar lama tidak dirender | PASS            |
| Kartu awal desktop tidak lebih tinggi dari 210px               | PASS            |
| Semua kartu desktop terlihat utuh dalam panel hasil            | PASS            |
| Gaya Tercepat dipilih langsung lewat keyboard di ponsel        | PASS            |
| Overflow hasil pada 320, 390, 768, 1280, 1440px                | Tidak ditemukan |
| Pilih rute, mulai, jeda/lanjut, peta, refresh perjalanan       | PASS            |
| Hasil lama hilang setelah titik awal diedit                    | PASS            |
| JavaScript pageerror desktop selama acceptance                 | Tidak ditemukan |

Chrome dijalankan melalui Playwright CLI dengan context desktop 1440 × 960 dan ponsel 390 × 844 yang terisolasi. Script juga menguji reduced motion, fokus keyboard, titik peta, dan framing peta. Ini merupakan kelulusan UI lokal. Uji GPS fisik dan rilis publik tidak termasuk dalam verifikasi ini.

Log .release-evidence/compact-routes-final-browser.log memuat Result acceptance. Build/smoke terdapat di compact-routes-final-runtime.log. Gate lain tercatat di compact-routes-typecheck.log, compact-routes-lint.log, compact-routes-tests.log, compact-routes-format.log, dan compact-routes-diff.log. Screenshot akhir compact-routes-routes-desktop.png dan compact-routes-routes-mobile.png berada pada direktori yang sama.

Reproduksi dengan pnpm passenger:local, tunggu LOCAL_PASSENGER_READY, lalu playwright-cli -s=compact-report open --browser=chrome dan playwright-cli -s=compact-report run-code --filename apps/web/scripts/refine-ui.playwright.js. Periksa Result serta blok Error pada keluaran CLI. Sesi lokal sebelum restart disimpan sebagai dump dan daftar arsipnya diperiksa sebelum runtime diganti.
