# Perbaikan keterbacaan, ukuran panel, dan interaksi

Perubahan terpasang pada branch lokal codex/downloads-local-stability di checkout Downloads/TRANSUM-IN-NEXUS-TAKEOVER. Acceptance dilakukan 22 November 2026 melalui Chrome dan Playwright CLI, memakai context terisolasi untuk penumpang, operator, serta admin. Runtime akhir melaporkan LOCAL_PASSENGER_READY dan ISOLATED_SCRATCH_SMOKE PASS.

Audit menemukan panel awal ponsel sekitar 868 piksel pada viewport 390 × 844, tombol mulai terpisah dari pilihan rute, label kecil, dan judul rute terpotong ketika panel digulir. Pengaturan perjalanan kini dapat dibuka pada ponsel, dengan ringkasan preferensi dan waktu. Pengukuran ulang menunjukkan tinggi panel 653 piksel pada viewport yang sama. Tombol mulai berada di header perbandingan bersama ringkasan rute terpilih. Header tetap terlihat saat panel digulir, dan pilihan rute dapat diringkas untuk memberi ruang pada peta.

Diagram tiap tahap memakai posisi dan durasi dari start_at serta end_at API. Pengujian membandingkan persentase setiap ruas diagram dengan respons perjalanan. Garis putus-putus menandai jalan kaki. Jeda antar tahap menggunakan latar diagram. Nama moda dan durasi juga tersedia melalui label aksesibilitas dan tooltip.

Ukuran teks dan kontrol diperbaiki. Progress perjalanan memakai elemen progress dengan jumlah tahap selesai dari API. Transisi 150–240 milidetik diterapkan pada pembukaan pengaturan, kartu pilihan, hasil operator, serta pemeriksaan admin. Prefers-reduced-motion mematikan animasi dan transisi. Fokus navigasi memiliki kontras warna tersendiri. Kamera dan atribusi peta disesuaikan dengan panel perbandingan. Pemeriksaan visual menemukan zoom yang terlalu jauh setelah atribusi dipindahkan. Perhitungan posisi atribusi desktop kemudian diperbaiki dan diuji ulang dengan pemeriksaan penanda awal dan tujuan.

Riset desain menggunakan sumber primer berikut.

- Linear menjelaskan pembobotan visual berdasarkan tugas dan posisi tindakan yang konsisten. Adaptasinya adalah menghubungkan ringkasan pilihan dengan tombol tindakan. https://linear.app/now/behind-the-latest-design-refresh
- Transit menjelaskan perbandingan melalui timebar dan hubungan pilihan rute dengan peta. Adaptasinya adalah diagram durasi dari data perjalanan yang tersedia. https://help.transitapp.com/article/534-trip-planner-for-desktop
- Material menjelaskan gerakan singkat yang dapat diikuti tanpa memperlambat tindakan. Implementasi memakai transisi CSS yang disesuaikan untuk proyek ini. https://m1.material.io/motion/duration-easing.html
- Panduan motion terbaru Material tersedia sebagai referensi ekspresi dan aksesibilitas. https://m3.material.io/styles/motion

| Kasus yang dijalankan | Hasil |
| --- | --- |
| Typecheck web, lint repo, format berkas perubahan, dan diff whitespace | PASS |
| Tes web | PASS, 103 tes |
| Build produksi dan smoke dengan OTP/API | PASS |
| Empat pengurutan dan respons pencarian terbaru | PASS |
| Diagram durasi dibandingkan dengan API | PASS |
| Tombol mulai berada dalam header perbandingan | PASS |
| Ringkas/buka pilihan dan header saat digulir | PASS |
| Atribusi peta berada di atas panel perbandingan | PASS pada pemeriksaan browser desktop |
| Framing peta Gambir ke Pejaten | PASS, pemisahan vertikal penanda awal dan tujuan lebih dari 120 piksel pada viewport uji |
| Ukuran 320, 390, 768, 1280, dan 1440 piksel | PASS pada pemeriksaan overflow horizontal |
| Pengaturan ponsel, tombol pencarian, fokus keyboard, dan reduced motion | PASS |
| Pilih titik peta, aktivasi, jeda/lanjut, dan refresh sesi | PASS |
| Indikator progress perjalanan | PASS |
| NaN, nilai kosong, lintang 91 dan -91, bujur 181 dan -181 | PASS, ditolak sebelum permintaan perencanaan API |
| Operator 3E dan 6H, arah campuran, salin draf, dan akses admin | PASS |
| Pembuatan skenario dan simulasi selesai | PASS |
| Laporan SIMULASI UJI, pencarian/pemeriksaan admin, serta batas bukti dan durasi | PASS |
| Recovery 6H ke 6A, histori, refresh, dan penyelesaian | PASS, 4/4 tahap |
| Penutupan pembatasan sintetis | PASS, diperiksa di finally skrip recovery |

Skrip baru berada di apps/web/scripts/refine-ui.playwright.js dan refine-inputs.playwright.js. Pengujian operator dan recovery menggunakan atlas-operator.playwright.js serta atlas-recovery.playwright.js. Log akhir berada di .release-evidence/refine-release-start.log, refine-release-browser.log, refine-inputs-browser.log, refine-final-operator.log, refine-final-recovery.log, refine-typecheck.log, refine-lint.log, refine-web-tests.log, dan refine-format.log.

Tangkapan sebelum perubahan berada di .release-evidence/refine-before-desktop.png dan refine-before-mobile.png. Tangkapan akhir utama berada di refine-routes-desktop.png, refine-planner-mobile.png, refine-active-desktop.png, refine-active-mobile.png, dan refine-invalid-coordinates.png dalam direktori bukti yang sama.

Berkas aplikasi yang berubah adalah apps/web/src/app/passenger-app.tsx, atlas.css, journey-map.tsx, serta komponen baru apps/web/src/components/journey-timebar.tsx. Cadangan sesi sebelum rebuild tersedia sebagai .release-evidence/refine-before-install.dump dan cadangan iterasi berikutnya.

Pengujian menggunakan demo historis dengan tanggal layanan 2 Oktober 2026. Uji GPS fisik, pembaca layar, audit aksesibilitas menyeluruh, dan sumber jadwal produksi masih membutuhkan pembuktian tersendiri. Pernyataan PASS pada dokumen ini terbatas pada kasus yang benar-benar dijalankan.
