# UI dengan kanvas peta dan alur operator bertahap

Perombakan terpasang pada build lokal branch codex/downloads-local-stability, checkout Downloads/TRANSUM-IN-NEXUS-TAKEOVER. Verifikasi akhir dilakukan 20 November 2026 dengan Chrome melalui Playwright CLI dan runtime pnpm passenger:local. Penumpang, admin, serta operator memakai browser context terisolasi.

Pada desktop, navigasi penumpang berada di sisi kiri. Peta mengisi ruang kerja. Titik awal dan tujuan diisi berdampingan pada form mengambang di bagian atas. Sesudah pencarian berhasil, form diringkas menjadi ringkasan asal dan tujuan, dan pilihan rute muncul berdampingan di bagian bawah. Ubah pencarian membuka kembali kontrol. Pemilihan rute memperbarui peta, dan Mulai Perjalanan mengaktifkan perjalanan yang dipilih. Tata letak ponsel menggunakan peta bagian atas, panel pencarian bawah yang dapat diringkas, serta tindakan pencarian di atas navigasi.

Kamera peta memperhitungkan panel pencarian, pilihan rute, panel perjalanan aktif, dan posisi atribusi. Status pemuatan peta terlihat saat peta sedang disiapkan. Identitas visual memakai biru gelap, putih, dan hijau limau. Warna peringatan, status simulasi, serta keterangan historis tetap memakai label yang dapat dibaca.

Analisis gangguan dan banjir menggunakan tahapan pilih trayek, tandai ruas, lalu lihat dampak. Pemilihan trayek membuka tahap ruas, analisis berhasil membuka hasil, dan fokus berpindah ke judul hasil. Operator dapat kembali ke tahapan sebelumnya. UUID dan parameter tambahan tersedia melalui detail. Admin menggunakan kotak masuk dengan pencarian berdasarkan deskripsi, kategori, entitas, atau kode laporan. Daftar dan area pemeriksaan berdampingan pada desktop dan tersusun vertikal pada ponsel.

Referensi yang dibaca adalah panduan resmi Transit Desktop Trip Planner dan Transit GO. Prinsip yang diadaptasi meliputi pemilihan rute yang langsung terhubung dengan peta, pengungkapan detail setelah pemilihan, dan panduan perjalanan bertahap. Komposisi kanvas peta, form atas, serta kartu perbandingan bawah merupakan keputusan desain untuk proyek ini.

- https://help.transitapp.com/article/534-trip-planner-for-desktop
- https://help.transitapp.com/article/549-how-to-use-go

| Pemeriksaan yang dijalankan | Hasil yang diamati |
| --- | --- |
| Typecheck web, lint repo, format berkas perubahan, dan diff whitespace | PASS |
| Tes web | PASS, 103 tes |
| Build produksi dan smoke runtime | PASS, LOCAL_PASSENGER_READY |
| Kanvas peta desktop dan kartu rute berdampingan | PASS |
| Empat pengurutan dengan respons API dan hasil pencarian baru | PASS |
| Form otomatis diringkas, dibuka kembali, dan hasil lama dibersihkan setelah perubahan asal | PASS |
| Memilih rute, aktivasi, jeda, lanjut, dan tampilan peta | PASS |
| Ponsel, fokus keyboard terlihat, reduced motion, dan tombol pencarian terjangkau | PASS |
| Lebar 320, 390, 768, 1280, dan 1440 piksel | PASS pada pemeriksaan overflow horizontal |
| Pemilihan titik peta dan pemulihan sesi setelah refresh | PASS |
| Pemilihan satu arah, kasus 3E, dan kasus 6H | PASS |
| Pemisahan tahap setup dan hasil, serta fokus ke hasil operator | PASS |
| Kontras teks navigasi operator yang aktif | PASS, minimal 4.5 pada kontrol yang diperiksa |
| Draf petugas dan salin ke clipboard | PASS |
| Membuat skenario dan menjalankan simulasi sampai COMPLETED | PASS |
| Mencari laporan, memilih pemeriksaan, menutup pemeriksaan, dan pencarian tanpa hasil | PASS |
| Laporan SIMULASI UJI, batas bukti, batas durasi, serta daftar admin | PASS |
| Recovery 6H ke 6A, histori tahap, refresh, dan penyelesaian | PASS, 4/4 tahap |
| Penutupan pembatasan sintetis | PASS, dicek dalam finally skrip recovery |

Skrip acceptance berada di apps/web/scripts/atlas-ui.playwright.js, atlas-operator.playwright.js, dan atlas-recovery.playwright.js. Bukti akhir berada di .release-evidence/atlas-release-start.log, atlas-release-ui.log, atlas-release-operator.log, atlas-release-recovery.log, atlas-typecheck.log, atlas-lint.log, atlas-web-tests.log, dan atlas-format.log.

Tangkapan utama berada di .release-evidence/atlas-routes-desktop.png, atlas-active-desktop.png, atlas-planner-mobile.png, atlas-active-mobile.png, atlas-operator-select-route.png, atlas-operator-impact-3e.png, atlas-operator-mobile-6h.png, atlas-admin-inbox.png, dan atlas-admin-review.png.

Untuk reproduksi, jalankan Docker Desktop, docker compose up -d --wait postgres, pnpm otp:start, lalu pnpm passenger:local. Tunggu LOCAL_PASSENGER_READY sebelum membuka halaman. Buka sesi Playwright CLI dengan --browser=chrome lalu jalankan masing-masing skrip menggunakan run-code --filename. Demo menggunakan tanggal layanan 2 Oktober 2026. Cadangan sesi lokal dibuat sebelum rebuild dalam .release-evidence/pre-atlas-session.dump dan cadangan iterasi berikutnya.

Pemeriksaan visual pada iterasi awal menemukan teks merek dan navigasi operator kurang kontras, serta ruang kamera yang perlu menyesuaikan overlay baru. Perbaikannya telah masuk ke build akhir. Pemeriksaan kontras menyeluruh, pembaca layar, dan GPS perangkat fisik masih memerlukan pengujian tersendiri. Bukti di atas mencakup demo historis lokal. Dependensi jadwal yang berlaku, sumber operator, GPS fisik, serta UAT per peran masih diperlukan untuk rilis publik.
