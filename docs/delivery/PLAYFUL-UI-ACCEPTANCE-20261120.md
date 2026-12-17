# Perombakan UI TRANSUM-IN NEXUS

Perubahan terpasang pada branch lokal codex/downloads-local-stability di checkout Downloads/TRANSUM-IN-NEXUS-TAKEOVER. Pengujian akhir berlangsung 20 November 2026 dengan build produksi lokal, mesin OTP, API, serta basis data uji terisolasi melalui pnpm passenger:local.

Identitas visual memakai krem, jingga, hijau gelap, dan hijau muda. Planner menggunakan tombol ikon untuk empat gaya perjalanan, kartu rute dengan penanda pilihan, serta tombol pencarian tetap terjangkau di atas navigasi ponsel. Halaman perjalanan aktif, laporan, recovery, login, admin, analisis gangguan, serta simulasi memakai token visual yang sama. Tombol kata sandi dapat menampilkan dan menyembunyikan input. Fokus keyboard dan preferensi pengurangan gerakan ditangani.

Perubahan kode utama berada di apps/web/src/app/playful.css, layout.tsx, passenger-app.tsx, ops/auth-ui.tsx, ops/ops-dashboard.tsx, dan ops/disruption-workbench.tsx. Skrip acceptance baru berada di apps/web/scripts/playful-ui.playwright.js. Selector kata sandi pada acceptance sebelumnya dibuat exact agar membedakan input dari tombol tampilkan kata sandi.

| Kasus yang dijalankan | Hasil yang diamati |
| --- | --- |
| Typecheck web | PASS |
| Lint repo | PASS |
| Tes web | PASS, 103 tes |
| Produksi lokal | PASS, ISOLATED_SCRATCH_SMOKE dan LOCAL_PASSENGER_READY |
| Empat tombol pengurutan dan penggantian hasil lama | PASS |
| Memilih rute, mulai perjalanan, jeda, lanjut, dan membuka peta | PASS |
| Tata letak pada lebar 320, 390, 768, 1280, dan 1440 piksel | PASS, tanpa overflow horizontal pada pemeriksaan browser |
| Tombol pencarian ponsel, fokus keyboard, konteks reduced motion | PASS |
| Pilihan titik peta dan aktivasi perjalanan di ponsel | PASS |
| Akun operator dan admin dalam context terpisah | PASS |
| Tampilkan dan sembunyikan kata sandi | PASS |
| Kajian 3E satu arah dan penolakan pilihan arah campuran | PASS, Perlu verifikasi operator |
| Kajian 6H pada ponsel | PASS, Data belum cukup |
| Draf petugas dan clipboard | PASS |
| Pemilihan ruas, pembuatan skenario, dan run selesai | PASS |
| Laporan SIMULASI UJI dan daftar admin | PASS |
| Recovery 6H ke 6A dan penyelesaian | PASS, 4/4 tahap |
| Penutupan pembatasan uji | PASS, diverifikasi oleh finally pada skrip recovery |

Acceptance UI memakai Playwright CLI dengan Chrome nyata. Penumpang, admin, serta operator menggunakan browser context terisolasi. Titik peta diuji dengan klik kontrol. Pengujian GPS fisik, pembaca layar, dan pengukuran kontras otomatis menyeluruh belum dilakukan pada tahap UI ini.

Bukti lokal tersimpan dalam .release-evidence/playful-finish-start.log, playful-finish-ui-browser.log, playful-finish-operator-browser.log, playful-finish-recovery-browser.log, playful-finish-typecheck.log, playful-finish-lint.log, playful-finish-tests.log, dan playful-finish-format.log. Tangkapan utama tersimpan sebagai playful-routes-desktop.png, playful-active-desktop.png, playful-planner-mobile.png, playful-active-mobile.png, playful-login.png, playful-admin.png, disruption-impact-3e.png, dan disruption-mobile-6h.png.

Untuk reproduksi, nyalakan Docker Desktop, jalankan docker compose up -d --wait postgres, pnpm otp:start, lalu pnpm passenger:local. Tunggu LOCAL_PASSENGER_READY. Buka https://127.0.0.1:3302/ dan gunakan Muat contoh perjalanan. Jalankan playful-ui.playwright.js, disruption-workbench.playwright.js, serta finishing-passenger.playwright.js melalui perintah run-code --filename pada sesi Playwright CLI yang dibuka dengan --browser=chrome.

Pada awal pengerjaan 19 November, dua startup smoke melewati batas 30 detik pada pencarian pertama. Setelah pemanasan mesin rute, startup berikutnya berhasil. Pada 20 November, smoke startup berhasil. Satu uji halaman dimulai ketika runtime sedang restart internal dan menghasilkan ERR_HTTP_RESPONSE_CODE_FAILURE. Percobaan tersebut disimpan sebagai playful-finish-ui-startup-pending.log. Uji ulang setelah LOCAL_PASSENGER_READY lulus.

Build yang tersedia merupakan demo historis dengan tanggal layanan 2 Oktober 2026. Pembuktian ini mencakup alur lokal yang disebutkan pada tabel. Rilis publik masih memerlukan sumber jadwal yang berlaku, bukti data operator, uji GPS fisik, dan UAT setiap peran. Status rilis publik tetap NO-GO sampai dependensi tersebut dipenuhi.
